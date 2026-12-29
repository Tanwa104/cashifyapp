import fs from 'fs/promises';
import { Router } from 'express';
import { z } from 'zod';
import { LeadStatus, PickupStatus, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { recordAuditLog } from '../lib/audit';
import {
  resolveUploadPath,
  saveValidatedInspectionPhoto,
  uploadMiddleware,
} from '../lib/upload';
import { requireAuth, requireRole } from '../middleware/auth';
import { emitLeadStatusChanged } from '../realtime/socket';

const router = Router();

const inspectionBodySchema = z.object({
  checklist: z.string().transform((val, ctx) => {
    try {
      return JSON.parse(val) as Record<string, boolean | string>;
    } catch {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'checklist must be valid JSON' });
      return z.NEVER;
    }
  }),
  imeiLast4: z.string().regex(/^\d{4}$/, 'imeiLast4 must be 4 digits'),
  offeredPriceInr: z.coerce.number().int().min(500).max(200000),
  customerAgreed: z
    .union([z.boolean(), z.string()])
    .transform((v) => v === true || v === 'true')
    .default(true),
  remarks: z.string().trim().max(500).optional(),
});

/**
 * POST /api/v1/inspections/:pickupId
 * Agent submits inspection checklist + photos (MIME + magic-byte validated).
 */
router.post(
  '/:pickupId',
  requireAuth,
  requireRole(UserRole.agent, UserRole.admin),
  uploadMiddleware.array('photos', 6),
  async (req, res, next) => {
    try {
      const parsed = inspectionBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Validation failed',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const pickup = await prisma.pickup.findUnique({
        where: { id: req.params.pickupId },
        include: { lead: { include: { customer: true } } },
      });

      if (!pickup) {
        res.status(404).json({ error: 'Pickup not found' });
        return;
      }

      if (req.user!.role !== UserRole.admin && pickup.agentId !== req.user!.id) {
        res.status(403).json({ error: 'Forbidden: pickup is not assigned to you' });
        return;
      }

      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const savedFilenames: string[] = [];
      for (const file of files) {
        const filename = await saveValidatedInspectionPhoto(file);
        savedFilenames.push(filename);
      }

      const body = parsed.data;
      const [inspection] = await prisma.$transaction([
        prisma.inspection.upsert({
          where: { pickupId: pickup.id },
          update: {
            inspectorId: req.user!.id,
            checklist: body.checklist,
            photos: savedFilenames,
            imeiLast4: body.imeiLast4,
            offeredPriceInr: body.offeredPriceInr,
            customerAgreed: body.customerAgreed,
            remarks: body.remarks,
          },
          create: {
            pickupId: pickup.id,
            inspectorId: req.user!.id,
            checklist: body.checklist,
            photos: savedFilenames,
            imeiLast4: body.imeiLast4,
            offeredPriceInr: body.offeredPriceInr,
            customerAgreed: body.customerAgreed,
            remarks: body.remarks,
          },
        }),
        prisma.pickup.update({
          where: { id: pickup.id },
          data: { status: PickupStatus.inspected },
        }),
        prisma.lead.update({
          where: { id: pickup.leadId },
          data: {
            status: LeadStatus.inspected,
            finalOfferInr: body.offeredPriceInr,
          },
        }),
      ]);

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'inspection.submitted',
        entityType: 'inspection',
        entityId: inspection.id,
        metadata: { pickupId: pickup.id, photoCount: savedFilenames.length },
        ipAddress: req.ip,
      });

      emitLeadStatusChanged({
        leadId: pickup.leadId,
        trackingCode: pickup.lead.trackingCode,
        status: LeadStatus.inspected,
        customerUserId: pickup.lead.customer.userId,
      });

      res.status(201).json({ inspection });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/v1/inspections/photos/:filename
 * Authenticated download of inspection photos stored outside public web root.
 */
router.get(
  '/photos/:filename',
  requireAuth,
  requireRole(UserRole.agent, UserRole.consultant, UserRole.admin),
  async (req, res, next) => {
    try {
      const fullPath = resolveUploadPath(req.params.filename);
      if (!fullPath) {
        res.status(400).json({ error: 'Invalid filename' });
        return;
      }

      await fs.access(fullPath);
      res.sendFile(fullPath);
    } catch {
      res.status(404).json({ error: 'Photo not found' });
    }
  },
);

export default router;
