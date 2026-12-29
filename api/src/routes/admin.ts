import { Router } from 'express';
import { z } from 'zod';
import { LeadStatus, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { VADODARA_PINCODES } from '../config/vadodara';
import { recordAuditLog } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

router.use(requireAuth, requireRole(UserRole.admin));

const assignAgentSchema = z.object({
  agentId: z.string().uuid(),
});

router.get('/dashboard', async (_req, res, next) => {
  try {
    const [totalLeads, statusGroups, totalInventory, payoutAgg] = await Promise.all([
      prisma.lead.count(),
      prisma.lead.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.inventoryItem.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.payout.aggregate({
        _sum: { amountInr: true },
        _count: { _all: true },
      }),
    ]);

    res.json({
      totalLeads,
      leadsByStatus: statusGroups.map((g) => ({ status: g.status, count: g._count._all })),
      inventoryByStatus: totalInventory.map((g) => ({ status: g.status, count: g._count._all })),
      payouts: {
        count: payoutAgg._count._all,
        totalAmountInr: payoutAgg._sum.amountInr ?? 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/leads', async (req, res, next) => {
  try {
    const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
    const where =
      statusParam && Object.values(LeadStatus).includes(statusParam as LeadStatus)
        ? { status: statusParam as LeadStatus }
        : {};

    const leads = await prisma.lead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        customer: { select: { name: true, phone: true } },
        assignment: { include: { consultant: { select: { id: true, name: true } } } },
        pickup: { include: { agent: { select: { id: true, name: true } } } },
      },
    });

    res.json({ leads });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/leads/:id/assign-agent',
  validateBody(assignAgentSchema),
  async (req, res, next) => {
    try {
      const { agentId } = req.body as z.infer<typeof assignAgentSchema>;
      const agent = await prisma.user.findUnique({ where: { id: agentId } });
      if (!agent || agent.role !== UserRole.agent) {
        res.status(400).json({ error: 'Invalid pickup agent' });
        return;
      }

      const pickup = await prisma.pickup.update({
        where: { leadId: req.params.id },
        data: { agentId },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'admin.agent_assigned',
        entityType: 'pickup',
        entityId: pickup.id,
        metadata: { leadId: req.params.id, agentId },
        ipAddress: req.ip,
      });

      res.json({ pickup });
    } catch (err) {
      next(err);
    }
  },
);

router.get('/audit-logs', async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        actor: { select: { id: true, name: true, role: true } },
      },
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.get('/settings/vadodara-pincodes', (_req, res) => {
  res.json({ pincodes: VADODARA_PINCODES });
});

export default router;
