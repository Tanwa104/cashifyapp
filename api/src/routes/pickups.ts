import { Router } from 'express';
import { z } from 'zod';
import { LeadStatus, PayoutMethod, PickupStatus, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { recordAuditLog } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { emitLeadStatusChanged } from '../realtime/socket';

const router = Router();

router.use(requireAuth, requireRole(UserRole.agent, UserRole.admin));

const completePickupSchema = z.object({
  amountInr: z.coerce.number().int().min(500).max(200000),
  method: z.nativeEnum(PayoutMethod),
  reference: z.string().trim().max(120).optional(),
});

router.get('/my', async (req, res, next) => {
  try {
    const where =
      req.user!.role === UserRole.admin ? {} : { agentId: req.user!.id };

    const pickups = await prisma.pickup.findMany({
      where,
      orderBy: { scheduledAt: 'asc' },
      include: {
        lead: {
          select: {
            id: true,
            trackingCode: true,
            brand: true,
            model: true,
            storageGb: true,
            conditionGrade: true,
            quotedPriceInr: true,
            finalOfferInr: true,
            status: true,
            customer: { select: { name: true, phone: true } },
          },
        },
        inspection: true,
      },
    });

    res.json({ pickups });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const pickup = await prisma.pickup.findUnique({
      where: { id: req.params.id },
      include: {
        lead: {
          include: {
            customer: { select: { name: true, phone: true } },
            payout: true,
          },
        },
        inspection: true,
        agent: { select: { id: true, name: true } },
      },
    });

    if (!pickup) {
      res.status(404).json({ error: 'Pickup not found' });
      return;
    }

    if (req.user!.role !== UserRole.admin && pickup.agentId !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden: pickup is not assigned to you' });
      return;
    }

    res.json({ pickup });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/complete',
  validateBody(completePickupSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof completePickupSchema>;
      const pickup = await prisma.pickup.findUnique({
        where: { id: req.params.id },
        include: { lead: { include: { customer: true } }, inspection: true },
      });

      if (!pickup) {
        res.status(404).json({ error: 'Pickup not found' });
        return;
      }

      if (req.user!.role !== UserRole.admin && pickup.agentId !== req.user!.id) {
        res.status(403).json({ error: 'Forbidden: pickup is not assigned to you' });
        return;
      }

      if (!pickup.inspection) {
        res.status(400).json({ error: 'Complete device inspection before payout' });
        return;
      }

      const [updatedPickup, payout, updatedLead] = await prisma.$transaction([
        prisma.pickup.update({
          where: { id: pickup.id },
          data: { status: PickupStatus.collected, completedAt: new Date() },
        }),
        prisma.payout.upsert({
          where: { leadId: pickup.leadId },
          update: {
            amountInr: body.amountInr,
            method: body.method,
            reference: body.reference,
            processedById: req.user!.id,
          },
          create: {
            leadId: pickup.leadId,
            processedById: req.user!.id,
            amountInr: body.amountInr,
            method: body.method,
            reference: body.reference,
          },
        }),
        prisma.lead.update({
          where: { id: pickup.leadId },
          data: {
            status: LeadStatus.paid,
            finalOfferInr: body.amountInr,
          },
        }),
      ]);

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'pickup.payout_completed',
        entityType: 'lead',
        entityId: pickup.leadId,
        metadata: {
          pickupId: pickup.id,
          amountInr: body.amountInr,
          method: body.method,
        },
        ipAddress: req.ip,
      });

      emitLeadStatusChanged({
        leadId: pickup.leadId,
        trackingCode: pickup.lead.trackingCode,
        status: LeadStatus.paid,
        customerUserId: pickup.lead.customer.userId,
      });

      res.json({ pickup: updatedPickup, payout, lead: updatedLead });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
