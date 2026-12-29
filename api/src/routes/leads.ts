import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { LeadStatus, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import {
  estimateBuybackPriceInr,
  getVadodaraAreas,
  isVadodaraPincode,
} from '../config/vadodara';
import { recordAuditLog } from '../lib/audit';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth';
import { createLeadLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { emitLeadNew } from '../realtime/socket';
import { routeNewLeadRoundRobin } from '../services/consultQueue';

const router = Router();

const createLeadSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .regex(/^\+91[6-9]\d{9}$/, 'Valid Indian phone (+91XXXXXXXXXX) required'),
  brand: z.string().trim().min(2).max(40),
  model: z.string().trim().min(1).max(80),
  storageGb: z.coerce.number().int().min(16).max(2048),
  ramGb: z.coerce.number().int().min(2).max(32).optional(),
  conditionGrade: z.enum(['like_new', 'good', 'fair', 'damaged']),
  issues: z.array(z.string().trim().max(60)).max(12).default([]),
  pincode: z.string().trim().regex(/^\d{6}$/, '6-digit pincode required'),
  area: z.string().trim().min(2).max(80),
  addressLine: z.string().trim().max(250).optional(),
  notes: z.string().trim().max(500).optional(),
});

function generateTrackingCode(): string {
  const num = crypto.randomInt(100000, 999999);
  return `BRD-${num}`;
}

/**
 * POST /api/v1/leads
 * Public or customer-authenticated endpoint to create a Vadodara buyback lead.
 */
router.post(
  '/',
  optionalAuth,
  createLeadLimiter,
  validateBody(createLeadSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof createLeadSchema>;

      if (!isVadodaraPincode(body.pincode)) {
        res.status(400).json({
          error: 'Service is currently available only in Vadodara, Gujarat.',
        });
        return;
      }

      const allowedAreas = getVadodaraAreas(body.pincode);
      // Allow any listed area for that pincode, or a custom area string if it's in Vadodara
      const normalizedArea =
        allowedAreas.find((a) => a.toLowerCase() === body.area.toLowerCase()) ?? body.area;

      const quotedPriceInr = estimateBuybackPriceInr({
        brand: body.brand,
        storageGb: body.storageGb,
        conditionGrade: body.conditionGrade,
        issues: body.issues,
      });

      // Upsert customer user by phone
      let customer = await prisma.customer.findUnique({
        where: { phone: body.phone },
      });

      if (!customer) {
        const user = await prisma.user.upsert({
          where: { phone: body.phone },
          update: { name: body.customerName },
          create: {
            phone: body.phone,
            name: body.customerName,
            role: UserRole.customer,
          },
        });

        customer = await prisma.customer.create({
          data: {
            userId: user.id,
            phone: body.phone,
            name: body.customerName,
            area: normalizedArea,
            pincode: body.pincode,
          },
        });
      }

      const lead = await prisma.lead.create({
        data: {
          trackingCode: generateTrackingCode(),
          customerId: customer.id,
          brand: body.brand,
          model: body.model,
          storageGb: body.storageGb,
          ramGb: body.ramGb,
          conditionGrade: body.conditionGrade,
          issues: body.issues,
          quotedPriceInr,
          pincode: body.pincode,
          area: normalizedArea,
          addressLine: body.addressLine,
          notes: body.notes,
          status: LeadStatus.waiting_for_consultant,
        },
      });

      const routing = await routeNewLeadRoundRobin(lead.id);

      const freshLead = await prisma.lead.findUnique({
        where: { id: lead.id },
        select: {
          id: true,
          trackingCode: true,
          brand: true,
          model: true,
          storageGb: true,
          conditionGrade: true,
          quotedPriceInr: true,
          pincode: true,
          area: true,
          status: true,
          createdAt: true,
        },
      });

      emitLeadNew({
        leadId: lead.id,
        trackingCode: lead.trackingCode,
        brand: lead.brand,
        model: lead.model,
        area: lead.area,
        pincode: lead.pincode,
        quotedPriceInr: lead.quotedPriceInr,
        status: freshLead?.status ?? lead.status,
      });

      await recordAuditLog({
        actorId: req.user?.id ?? customer.userId,
        actorRole: req.user?.role ?? UserRole.customer,
        action: 'lead.created',
        entityType: 'lead',
        entityId: lead.id,
        metadata: { pincode: lead.pincode, routingMode: routing.mode },
        ipAddress: req.ip,
      });

      res.status(201).json({
        lead: freshLead,
        routingMode: routing.mode,
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/v1/leads/my
 * Customer's own leads (IDOR-safe: derived strictly from req.user.customerId).
 */
router.get('/my', requireAuth, requireRole(UserRole.customer), async (req, res, next) => {
  try {
    if (!req.user!.customerId) {
      res.json({ leads: [] });
      return;
    }

    const leads = await prisma.lead.findMany({
      where: { customerId: req.user!.customerId },
      orderBy: { createdAt: 'desc' },
      include: {
        pickup: {
          select: {
            id: true,
            scheduledAt: true,
            slotLabel: true,
            status: true,
          },
        },
      },
    });

    res.json({ leads });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/leads/track/:trackingCode?phoneLast4=3210
 * Public minimal status lookup requiring both tracking code and phone last 4 digits.
 */
router.get('/track/:trackingCode', async (req, res, next) => {
  try {
    const { trackingCode } = req.params;
    const phoneLast4 = typeof req.query.phoneLast4 === 'string' ? req.query.phoneLast4.trim() : '';

    if (!/^\d{4}$/.test(phoneLast4)) {
      res.status(400).json({ error: 'phoneLast4 (4 digits) query parameter is required' });
      return;
    }

    const lead = await prisma.lead.findUnique({
      where: { trackingCode: trackingCode.toUpperCase() },
      include: {
        customer: { select: { phone: true } },
        pickup: { select: { scheduledAt: true, slotLabel: true, status: true } },
      },
    });

    if (!lead || !lead.customer.phone.endsWith(phoneLast4)) {
      res.status(404).json({ error: 'Lead not found' });
      return;
    }

    res.json({
      lead: {
        trackingCode: lead.trackingCode,
        brand: lead.brand,
        model: lead.model,
        storageGb: lead.storageGb,
        quotedPriceInr: lead.quotedPriceInr,
        finalOfferInr: lead.finalOfferInr,
        area: lead.area,
        pincode: lead.pincode,
        status: lead.status,
        pickup: lead.pickup,
        updatedAt: lead.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/leads/:id
 * IDOR-protected lead detail.
 */
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const lead = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: {
        customer: { select: { id: true, name: true, phone: true, area: true, pincode: true } },
        assignment: {
          include: {
            consultant: { select: { id: true, name: true, email: true } },
          },
        },
        pickup: {
          include: {
            agent: { select: { id: true, name: true } },
            inspection: true,
          },
        },
        payout: true,
      },
    });

    if (!lead) {
      res.status(404).json({ error: 'Lead not found' });
      return;
    }

    const { role, id: userId, customerId } = req.user!;

    if (role === UserRole.customer) {
      if (lead.customerId !== customerId) {
        res.status(403).json({ error: 'Forbidden: you do not own this lead' });
        return;
      }
    } else if (role === UserRole.consultant) {
      const isQueueVisible =
        lead.status === LeadStatus.waiting_for_consultant ||
        lead.status === LeadStatus.callback_pending;
      const isAssignedToMe = lead.assignment?.consultantId === userId;
      if (!isQueueVisible && !isAssignedToMe) {
        res.status(403).json({ error: 'Forbidden: lead is not assigned to you' });
        return;
      }
    } else if (role === UserRole.agent) {
      if (lead.pickup?.agentId !== userId) {
        res.status(403).json({ error: 'Forbidden: pickup is not assigned to you' });
        return;
      }
    }

    res.json({ lead });
  } catch (err) {
    next(err);
  }
});

export default router;
