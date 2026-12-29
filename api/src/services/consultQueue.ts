import { AssignmentMethod, LeadStatus, StaffStatus, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { recordAuditLog } from '../lib/audit';
import { emitLeadAssigned, emitLeadStatusChanged } from '../realtime/socket';

export class ClaimConflictError extends Error {
  constructor(message = 'Lead has already been claimed') {
    super(message);
  }
}

export class LeadNotFoundError extends Error {
  constructor(message = 'Lead not found') {
    super(message);
  }
}

/**
 * Atomically claims a lead for a consultant using PostgreSQL row-level locking (`FOR UPDATE`).
 * Guarantees at most one consultant wins under concurrent claim requests.
 */
export async function claimLeadAtomically(params: {
  leadId: string;
  consultantId: string;
  consultantName: string;
  method?: AssignmentMethod;
  ipAddress?: string | null;
}) {
  const { leadId, consultantId, consultantName, method = AssignmentMethod.manual_claim, ipAddress } =
    params;

  const result = await prisma.$transaction(async (tx) => {
    // Lock the lead row so concurrent transactions serialize on this lead.
    const lockedRows = await tx.$queryRaw<Array<{ id: string; status: LeadStatus }>>`
      SELECT id, status FROM leads WHERE id = ${leadId} FOR UPDATE
    `;

    const lockedLead = lockedRows[0];
    if (!lockedLead) {
      throw new LeadNotFoundError();
    }

    const existingAssignment = await tx.leadAssignment.findUnique({
      where: { leadId },
    });

    const isClaimableStatus =
      lockedLead.status === LeadStatus.waiting_for_consultant ||
      lockedLead.status === LeadStatus.callback_pending;

    // Allow claiming if waiting/callback_pending and no assignment exists, OR if an unaccepted round-robin assignment expired
    const isExpiredUnaccepted =
      existingAssignment &&
      existingAssignment.acceptedAt === null &&
      existingAssignment.expiresAt !== null &&
      existingAssignment.expiresAt.getTime() < Date.now();

    if (!isClaimableStatus && !isExpiredUnaccepted) {
      throw new ClaimConflictError('Lead is no longer available to claim');
    }

    if (existingAssignment && !isExpiredUnaccepted) {
      throw new ClaimConflictError('Lead has already been claimed by another consultant');
    }

    const now = new Date();
    const assignment = existingAssignment
      ? await tx.leadAssignment.update({
          where: { leadId },
          data: {
            consultantId,
            method,
            acceptedAt: now,
            expiresAt: null,
          },
        })
      : await tx.leadAssignment.create({
          data: {
            leadId,
            consultantId,
            method,
            acceptedAt: now,
            expiresAt: null,
          },
        });

    const updatedLead = await tx.lead.update({
      where: { id: leadId },
      data: {
        status: LeadStatus.in_consult,
        assignedAt: now,
      },
      include: {
        customer: { select: { id: true, name: true, phone: true, userId: true } },
      },
    });

    await tx.user.update({
      where: { id: consultantId },
      data: { lastAssignedAt: now },
    });

    return { lead: updatedLead, assignment };
  });

  await recordAuditLog({
    actorId: consultantId,
    actorRole: UserRole.consultant,
    action: 'lead.claimed',
    entityType: 'lead',
    entityId: leadId,
    metadata: { method },
    ipAddress,
  });

  emitLeadAssigned({
    leadId,
    consultantId,
    consultantName,
    method,
    status: LeadStatus.in_consult,
  });

  emitLeadStatusChanged({
    leadId,
    trackingCode: result.lead.trackingCode,
    status: LeadStatus.in_consult,
    customerUserId: result.lead.customer.userId,
  });

  return result;
}

/**
 * Picks the next available on_duty (not busy) consultant in round-robin order.
 * If none are available, marks the lead as `callback_pending`.
 */
export async function routeNewLeadRoundRobin(leadId: string) {
  const availableConsultant = await prisma.user.findFirst({
    where: {
      role: UserRole.consultant,
      isActive: true,
      staffStatus: StaffStatus.on_duty,
    },
    orderBy: [{ lastAssignedAt: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, name: true },
  });

  if (!availableConsultant) {
    const updated = await prisma.lead.update({
      where: { id: leadId },
      data: { status: LeadStatus.callback_pending },
    });
    return { mode: 'callback_pending' as const, lead: updated };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.CONSULT_CLAIM_TIMEOUT_SECONDS * 1000);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.leadAssignment.findUnique({ where: { leadId } });
    if (existing) return;

    await tx.leadAssignment.create({
      data: {
        leadId,
        consultantId: availableConsultant.id,
        method: AssignmentMethod.round_robin,
        acceptedAt: null,
        expiresAt,
      },
    });

    await tx.user.update({
      where: { id: availableConsultant.id },
      data: { lastAssignedAt: now },
    });
  });

  emitLeadAssigned({
    leadId,
    consultantId: availableConsultant.id,
    consultantName: availableConsultant.name,
    method: AssignmentMethod.round_robin,
    status: LeadStatus.waiting_for_consultant,
  });

  return { mode: 'round_robin_offered' as const, consultant: availableConsultant };
}

/**
 * Sweeper: reassigns unaccepted round-robin leads whose 45s window expired.
 */
export async function reassignExpiredConsultOffers(): Promise<void> {
  const now = new Date();
  const expired = await prisma.leadAssignment.findMany({
    where: {
      acceptedAt: null,
      expiresAt: { lt: now },
      lead: { status: LeadStatus.waiting_for_consultant },
    },
    include: { lead: true },
    take: 20,
  });

  for (const item of expired) {
    const nextConsultant = await prisma.user.findFirst({
      where: {
        role: UserRole.consultant,
        isActive: true,
        staffStatus: StaffStatus.on_duty,
        id: { not: item.consultantId },
      },
      orderBy: [{ lastAssignedAt: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, name: true },
    });

    if (!nextConsultant) {
      await prisma.$transaction([
        prisma.leadAssignment.delete({ where: { id: item.id } }),
        prisma.lead.update({
          where: { id: item.leadId },
          data: { status: LeadStatus.callback_pending },
        }),
      ]);
      continue;
    }

    const nextExpiry = new Date(Date.now() + env.CONSULT_CLAIM_TIMEOUT_SECONDS * 1000);
    await prisma.$transaction([
      prisma.leadAssignment.update({
        where: { id: item.id },
        data: {
          consultantId: nextConsultant.id,
          method: AssignmentMethod.auto_reassign,
          expiresAt: nextExpiry,
        },
      }),
      prisma.user.update({
        where: { id: nextConsultant.id },
        data: { lastAssignedAt: new Date() },
      }),
    ]);

    emitLeadAssigned({
      leadId: item.leadId,
      consultantId: nextConsultant.id,
      consultantName: nextConsultant.name,
      method: AssignmentMethod.auto_reassign,
      status: LeadStatus.waiting_for_consultant,
    });
  }
}
