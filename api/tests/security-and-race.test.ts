import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { LeadStatus, StaffStatus, UserRole } from '@prisma/client';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/crypto';

const app = createApp();

describe('Security & Concurrency Acceptance Tests', () => {
  let adminToken: string;
  let consultant1Token: string;
  let consultant2Token: string;
  let customerAToken: string;
  let customerBToken: string;

  let consultant1Id: string;
  let consultant2Id: string;
  let customerAId: string;
  let customerBId: string;
  let raceLeadId: string;
  let customerALeadId: string;

  beforeAll(async () => {
    const hash = await bcrypt.hash('TestPass@123', 10);

    const admin = await prisma.user.create({
      data: {
        email: `test-admin-${Date.now()}@vadodaraphone.in`,
        name: 'Test Admin',
        role: UserRole.admin,
        passwordHash: hash,
      },
    });
    adminToken = signAccessToken({ sub: admin.id, role: admin.role, name: admin.name });

    const c1 = await prisma.user.create({
      data: {
        email: `test-c1-${Date.now()}@vadodaraphone.in`,
        name: 'Consultant One',
        role: UserRole.consultant,
        staffStatus: StaffStatus.on_duty,
        passwordHash: hash,
      },
    });
    consultant1Id = c1.id;
    consultant1Token = signAccessToken({ sub: c1.id, role: c1.role, name: c1.name });

    const c2 = await prisma.user.create({
      data: {
        email: `test-c2-${Date.now()}@vadodaraphone.in`,
        name: 'Consultant Two',
        role: UserRole.consultant,
        staffStatus: StaffStatus.on_duty,
        passwordHash: hash,
      },
    });
    consultant2Id = c2.id;
    consultant2Token = signAccessToken({ sub: c2.id, role: c2.role, name: c2.name });

    const userA = await prisma.user.create({
      data: {
        phone: `+9198000${Math.floor(10000 + Math.random() * 89999)}`,
        name: 'Customer A',
        role: UserRole.customer,
        customer: {
          create: {
            phone: `+9198001${Math.floor(10000 + Math.random() * 89999)}`,
            name: 'Customer A',
          },
        },
      },
      include: { customer: true },
    });
    customerAId = userA.customer!.id;
    customerAToken = signAccessToken({
      sub: userA.id,
      role: userA.role,
      customerId: customerAId,
      name: userA.name,
    });

    const userB = await prisma.user.create({
      data: {
        phone: `+9198002${Math.floor(10000 + Math.random() * 89999)}`,
        name: 'Customer B',
        role: UserRole.customer,
        customer: {
          create: {
            phone: `+9198003${Math.floor(10000 + Math.random() * 89999)}`,
            name: 'Customer B',
          },
        },
      },
      include: { customer: true },
    });
    customerBId = userB.customer!.id;
    customerBToken = signAccessToken({
      sub: userB.id,
      role: userB.role,
      customerId: customerBId,
      name: userB.name,
    });

    const raceLead = await prisma.lead.create({
      data: {
        trackingCode: `BRD-RACE-${Date.now()}`,
        customerId: customerAId,
        brand: 'Apple',
        model: 'iPhone 13',
        storageGb: 128,
        conditionGrade: 'good',
        quotedPriceInr: 28000,
        pincode: '390007',
        area: 'Alkapuri',
        status: LeadStatus.waiting_for_consultant,
      },
    });
    raceLeadId = raceLead.id;

    const leadA = await prisma.lead.create({
      data: {
        trackingCode: `BRD-IDOR-${Date.now()}`,
        customerId: customerAId,
        brand: 'Samsung',
        model: 'Galaxy S22',
        storageGb: 128,
        conditionGrade: 'good',
        quotedPriceInr: 22000,
        pincode: '390001',
        area: 'Sayajigunj',
        status: LeadStatus.waiting_for_consultant,
      },
    });
    customerALeadId = leadA.id;
  });

  afterAll(async () => {
    await prisma.leadAssignment.deleteMany({
      where: { leadId: { in: [raceLeadId, customerALeadId] } },
    });
    await prisma.lead.deleteMany({
      where: { id: { in: [raceLeadId, customerALeadId] } },
    });
    await prisma.$disconnect();
  });

  it('1. Claim race: concurrent claims allow exactly one winner', async () => {
    const [res1, res2] = await Promise.all([
      request(app)
        .post(`/api/v1/consult-queue/${raceLeadId}/claim`)
        .set('Authorization', `Bearer ${consultant1Token}`),
      request(app)
        .post(`/api/v1/consult-queue/${raceLeadId}/claim`)
        .set('Authorization', `Bearer ${consultant2Token}`),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const assignment = await prisma.leadAssignment.findUnique({
      where: { leadId: raceLeadId },
    });
    expect(assignment).not.toBeNull();
    expect([consultant1Id, consultant2Id]).toContain(assignment!.consultantId);
  });

  it('2. IDOR guard: customer cannot view another customer lead by ID', async () => {
    const forbiddenRes = await request(app)
      .get(`/api/v1/leads/${customerALeadId}`)
      .set('Authorization', `Bearer ${customerBToken}`);
    expect(forbiddenRes.status).toBe(403);

    const ownerRes = await request(app)
      .get(`/api/v1/leads/${customerALeadId}`)
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.lead.id).toBe(customerALeadId);
  });

  it('3. Admin role guard: non-admin users receive 403 on admin routes', async () => {
    const customerRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(customerRes.status).toBe(403);

    const consultantRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${consultant1Token}`);
    expect(consultantRes.status).toBe(403);

    const adminRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
  });

  it('4. Vadodara-only validation: rejects non-Vadodara pincodes', async () => {
    const res = await request(app).post('/api/v1/leads').send({
      customerName: 'Outside User',
      phone: '+919876543211',
      brand: 'OnePlus',
      model: 'OnePlus 11',
      storageGb: 256,
      conditionGrade: 'good',
      issues: [],
      pincode: '400001',
      area: 'Mumbai',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Vadodara/i);
  });
});
