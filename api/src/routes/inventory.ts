import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { InventoryStatus, LeadStatus, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { recordAuditLog } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

const moveToInventorySchema = z.object({
  sellPriceInr: z.coerce.number().int().min(1000).max(250000),
});

const markSoldSchema = z.object({
  buyerName: z.string().trim().min(2).max(80),
  buyerPhone: z.string().trim().regex(/^\+91[6-9]\d{9}$/),
});

/**
 * GET /api/v1/inventory/public
 * Public catalog of in-stock refurbished devices in Vadodara.
 */
router.get('/public', async (_req, res, next) => {
  try {
    const items = await prisma.inventoryItem.findMany({
      where: { status: InventoryStatus.in_stock },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        sku: true,
        brand: true,
        model: true,
        storageGb: true,
        conditionGrade: true,
        sellPriceInr: true,
        createdAt: true,
      },
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/inventory
 * Staff inventory list.
 */
router.get(
  '/',
  requireAuth,
  requireRole(UserRole.admin, UserRole.consultant),
  async (_req, res, next) => {
    try {
      const items = await prisma.inventoryItem.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          lead: {
            select: { trackingCode: true, area: true, pincode: true },
          },
        },
      });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/v1/inventory/from-lead/:leadId
 * Admin moves a paid lead into in_stock inventory.
 */
router.post(
  '/from-lead/:leadId',
  requireAuth,
  requireRole(UserRole.admin),
  validateBody(moveToInventorySchema),
  async (req, res, next) => {
    try {
      const { sellPriceInr } = req.body as z.infer<typeof moveToInventorySchema>;
      const lead = await prisma.lead.findUnique({ where: { id: req.params.leadId } });
      if (!lead) {
        res.status(404).json({ error: 'Lead not found' });
        return;
      }
      if (lead.status !== LeadStatus.paid && lead.status !== LeadStatus.collected) {
        res.status(400).json({ error: 'Lead must be paid or collected before adding to inventory' });
        return;
      }

      const sku = `VAD-${lead.brand.slice(0, 3).toUpperCase()}-${crypto.randomInt(1000, 9999)}`;
      const [item] = await prisma.$transaction([
        prisma.inventoryItem.create({
          data: {
            leadId: lead.id,
            sku,
            brand: lead.brand,
            model: lead.model,
            storageGb: lead.storageGb,
            conditionGrade: lead.conditionGrade,
            buyPriceInr: lead.finalOfferInr ?? lead.quotedPriceInr,
            sellPriceInr,
            status: InventoryStatus.in_stock,
          },
        }),
        prisma.lead.update({
          where: { id: lead.id },
          data: { status: LeadStatus.in_stock },
        }),
      ]);

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'inventory.added',
        entityType: 'inventory_item',
        entityId: item.id,
        metadata: { sku, sellPriceInr },
        ipAddress: req.ip,
      });

      res.status(201).json({ item });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * PATCH /api/v1/inventory/:id/sold
 * Admin marks an inventory item as sold.
 */
router.patch(
  '/:id/sold',
  requireAuth,
  requireRole(UserRole.admin),
  validateBody(markSoldSchema),
  async (req, res, next) => {
    try {
      const { buyerName, buyerPhone } = req.body as z.infer<typeof markSoldSchema>;
      const existing = await prisma.inventoryItem.findUnique({
        where: { id: req.params.id },
      });
      if (!existing) {
        res.status(404).json({ error: 'Inventory item not found' });
        return;
      }

      const [item] = await prisma.$transaction([
        prisma.inventoryItem.update({
          where: { id: existing.id },
          data: {
            status: InventoryStatus.sold,
            soldAt: new Date(),
            buyerName,
            buyerPhone,
          },
        }),
        prisma.lead.update({
          where: { id: existing.leadId },
          data: { status: LeadStatus.sold },
        }),
      ]);

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'inventory.sold',
        entityType: 'inventory_item',
        entityId: item.id,
        ipAddress: req.ip,
      });

      res.json({ item });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
