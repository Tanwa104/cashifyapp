import { Router } from 'express';
import { z } from 'zod';
import { StaffStatus, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { recordAuditLog } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

const statusSchema = z.object({
  staffStatus: z.nativeEnum(StaffStatus),
});

router.use(requireAuth);

router.get(
  '/',
  requireRole(UserRole.admin, UserRole.consultant),
  async (_req, res, next) => {
    try {
      const staff = await prisma.user.findMany({
        where: {
          role: { in: [UserRole.consultant, UserRole.agent] },
        },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          staffStatus: true,
          isActive: true,
          lastAssignedAt: true,
        },
      });
      res.json({ staff });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/me/status',
  requireRole(UserRole.consultant, UserRole.agent, UserRole.admin),
  validateBody(statusSchema),
  async (req, res, next) => {
    try {
      const { staffStatus } = req.body as z.infer<typeof statusSchema>;
      const updated = await prisma.user.update({
        where: { id: req.user!.id },
        data: { staffStatus },
        select: { id: true, name: true, role: true, staffStatus: true },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'team.self_status_updated',
        entityType: 'user',
        entityId: req.user!.id,
        metadata: { staffStatus },
        ipAddress: req.ip,
      });

      res.json({ member: updated });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/:userId/status',
  requireRole(UserRole.admin),
  validateBody(statusSchema),
  async (req, res, next) => {
    try {
      const { staffStatus } = req.body as z.infer<typeof statusSchema>;
      const updated = await prisma.user.update({
        where: { id: req.params.userId },
        data: { staffStatus },
        select: { id: true, name: true, role: true, staffStatus: true },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'team.admin_status_updated',
        entityType: 'user',
        entityId: req.params.userId,
        metadata: { staffStatus },
        ipAddress: req.ip,
      });

      res.json({ member: updated });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
