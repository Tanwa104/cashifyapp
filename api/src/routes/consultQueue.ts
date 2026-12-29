import { Router } from 'express';
import { z } from 'zod';
import { LeadStatus, PickupStatus, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { isVadodaraPincode } from '../config/vadodara';
import { recordAuditLog } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';
import { claimLeadLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { emitLeadStatusChanged } from '../realtime/socket';
import {
  ClaimConflictError,
  LeadNotFoundError,
  claimLeadAtomically,
} from '../services/consultQueue';

const router = Router();

router.use(requireAuth, requireRole(UserRole.consultant, UserRole.admin));

const schedulePickupSchema = z.object({
  scheduledAt: z.string().datetime(),
  slotLabel: z.string().trim().min(3).max(60),
  addressLine: z.string().trim().min(5).max(250),
  area: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, '6-digit Vadodara pincode required'),
  agentId: z.string().uuid().optional(),
  notes: z.string().trim().max(500).optional(),
});

const reasonSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

/**
 * GET /api/v1/consult-queue
 * Lists leads waiting for consultant, callback_pending, or currently in_consult with the caller.
 */
router.get('/', async (req, res, next) => {
  try {
    const isAdmin = req.user!.role === UserRole.admin;
    const leads = await prisma.lead.findMany({
      where: isAdmin
        ? {
            status: {
              in: [
                LeadStatus.waiting_for_consultant,
                LeadStatus.callback_pending,
                LeadStatus.in_consult,
              ],
            },
          }
        : {
            OR: [
              {
                status: {
                  in: [LeadStatus.waiting_for_consultant, LeadStatus.callback_pending],
                },
              },
              {
                status: LeadStatus.in_consult,
                assignment: { consultantId: req.user!.id },
              },
            ],
          },
      orderBy: { createdAt: 'asc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        assignment: {
          include: {
            consultant: { select: { id: true, name: true } },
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
 * POST /api/v1/consult-queue/:leadId/claim
 * Atomic claim protected by DB row lock (`FOR UPDATE`).
 */
router.post('/:leadId/claim', claimLeadLimiter, async (req, res, next) => {
  try {
    const result = await claimLeadAtomically({
      leadId: req.params.leadId,
      consultantId: req.user!.id,
      consultantName: req.user!.name,
      ipAddress: req.ip,
    });

    res.json({
      lead: result.lead,
      assignment: result.assignment,
    });
  } catch (err) {
    if (err instanceof LeadNotFoundError) {
      res.status(404).json({ error: err.message });
      return;
    }
    if (err instanceof ClaimConflictError) {
      res.status(409).json({ error: err.message });
      return;
    }
    next(err);
  }
});

/**
 * POST /api/v1/consult-queue/:leadId/schedule-pickup
 * Validates Vadodara pincode allowlist and schedules home pickup.
 */
router.post(
  '/:leadId/schedule-pickup',
  validateBody(schedulePickupSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof schedulePickupSchema>;
      if (!isVadodaraPincode(body.pincode)) {
        res.status(400).json({
          error: 'Pickup address must be within Vadodara serviceable pincodes.',
        });
        return;
      }

      const lead = await prisma.lead.findUnique({
        where: { id: req.params.leadId },
        include: { assignment: true, customer: true },
      });

      if (!lead) {
        res.status(404).json({ error: 'Lead not found' });
        return;
      }

      if (
        req.user!.role !== UserRole.admin &&
        lead.assignment?.consultantId !== req.user!.id
      ) {
        res.status(403).json({ error: 'Forbidden: claim this lead before scheduling pickup' });
        return;
      }

      // Auto-pick an on-duty agent if not explicitly provided
      let assignedAgentId = body.agentId ?? null;
      if (!assignedAgentId) {
        const agent = await prisma.user.findFirst({
          where: { role: UserRole.agent, isActive: true },
          orderBy: { lastAssignedAt: 'asc' },
          select: { id: true },
        });
        assignedAgentId = agent?.id ?? null;
      }

      const [pickup, updatedLead] = await prisma.$transaction([
        prisma.pickup.upsert({
          where: { leadId: lead.id },
          update: {
            agentId: assignedAgentId,
            scheduledAt: new Date(body.scheduledAt),
            slotLabel: body.slotLabel,
            addressLine: body.addressLine,
            area: body.area,
            pincode: body.pincode,
            status: PickupStatus.scheduled,
          },
          create: {
            leadId: lead.id,
            agentId: assignedAgentId,
            scheduledAt: new Date(body.scheduledAt),
            slotLabel: body.slotLabel,
            addressLine: body.addressLine,
            area: body.area,
            pincode: body.pincode,
            status: PickupStatus.scheduled,
          },
        }),
        prisma.lead.update({
          where: { id: lead.id },
          data: {
            status: LeadStatus.pickup_scheduled,
            addressLine: body.addressLine,
            area: body.area,
            pincode: body.pincode,
            notes: body.notes ?? lead.notes,
          },
        }),
      ]);

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'lead.pickup_scheduled',
        entityType: 'lead',
        entityId: lead.id,
        metadata: { pickupId: pickup.id, pincode: body.pincode, agentId: assignedAgentId },
        ipAddress: req.ip,
      });

      emitLeadStatusChanged({
        leadId: lead.id,
        trackingCode: lead.trackingCode,
        status: LeadStatus.pickup_scheduled,
        customerUserId: lead.customer.userId,
      });

      res.json({ lead: updatedLead, pickup });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/:leadId/not-interested',
  validateBody(reasonSchema),
  async (req, res, next) => {
    try {
      const lead = await prisma.lead.findUnique({
        where: { id: req.params.leadId },
        include: { assignment: true, customer: true },
      });
      if (!lead) {
        res.status(404).json({ error: 'Lead not found' });
        return;
      }
      if (
        req.user!.role !== UserRole.admin &&
        lead.assignment?.consultantId !== req.user!.id
      ) {
        res.status(403).json({ error: 'Forbidden: lead is not assigned to you' });
        return;
      }

      const updated = await prisma.lead.update({
        where: { id: lead.id },
        data: {
          status: LeadStatus.not_interested,
          notes: (req.body as z.infer<typeof reasonSchema>).notes ?? lead.notes,
        },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'lead.not_interested',
        entityType: 'lead',
        entityId: lead.id,
        ipAddress: req.ip,
      });

      emitLeadStatusChanged({
        leadId: lead.id,
        trackingCode: lead.trackingCode,
        status: LeadStatus.not_interested,
        customerUserId: lead.customer.userId,
      });

      res.json({ lead: updated });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/:leadId/callback',
  validateBody(reasonSchema),
  async (req, res, next) => {
    try {
      const lead = await prisma.lead.findUnique({
        where: { id: req.params.leadId },
        include: { assignment: true, customer: true },
      });
      if (!lead) {
        res.status(404).json({ error: 'Lead not found' });
        return;
      }
      if (
        req.user!.role !== UserRole.admin &&
        lead.assignment?.consultantId !== req.user!.id
      ) {
        res.status(403).json({ error: 'Forbidden: lead is not assigned to you' });
        return;
      }

      const updated = await prisma.lead.update({
        where: { id: lead.id },
        data: {
          status: LeadStatus.callback_pending,
          notes: (req.body as z.infer<typeof reasonSchema>).notes ?? lead.notes,
        },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'lead.callback_pending',
        entityType: 'lead',
        entityId: lead.id,
        ipAddress: req.ip,
      });

      res.json({ lead: updated });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
