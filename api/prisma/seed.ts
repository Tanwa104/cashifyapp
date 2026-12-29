import { PrismaClient, UserRole, StaffStatus, LeadStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await bcrypt.hash('Admin@12345', 12);
  const staffPasswordHash = await bcrypt.hash('Staff@12345', 12);

  // 1. Admin
  const admin = await prisma.user.upsert({
    where: { email: 'admin@vadodaraphone.in' },
    update: {},
    create: {
      email: 'admin@vadodaraphone.in',
      name: 'Vadodara Admin',
      role: UserRole.admin,
      passwordHash: adminPasswordHash,
      staffStatus: StaffStatus.on_duty,
    },
  });

  // 2. Two Consultants
  const consultant1 = await prisma.user.upsert({
    where: { email: 'consultant1@vadodaraphone.in' },
    update: {},
    create: {
      email: 'consultant1@vadodaraphone.in',
      name: 'Aarav Patel',
      role: UserRole.consultant,
      passwordHash: staffPasswordHash,
      staffStatus: StaffStatus.on_duty,
    },
  });

  const consultant2 = await prisma.user.upsert({
    where: { email: 'consultant2@vadodaraphone.in' },
    update: {},
    create: {
      email: 'consultant2@vadodaraphone.in',
      name: 'Priya Shah',
      role: UserRole.consultant,
      passwordHash: staffPasswordHash,
      staffStatus: StaffStatus.on_duty,
    },
  });

  // 3. One Pickup Agent
  const agent1 = await prisma.user.upsert({
    where: { email: 'agent1@vadodaraphone.in' },
    update: {},
    create: {
      email: 'agent1@vadodaraphone.in',
      name: 'Rohan Desai',
      role: UserRole.agent,
      passwordHash: staffPasswordHash,
      staffStatus: StaffStatus.on_duty,
    },
  });

  // 4. Sample Customer + Sample Lead
  const customerUser = await prisma.user.upsert({
    where: { phone: '+919876543210' },
    update: {},
    create: {
      phone: '+919876543210',
      name: 'Karan Mehta',
      role: UserRole.customer,
    },
  });

  const customer = await prisma.customer.upsert({
    where: { userId: customerUser.id },
    update: {},
    create: {
      userId: customerUser.id,
      phone: '+919876543210',
      name: 'Karan Mehta',
      area: 'Alkapuri',
      pincode: '390007',
    },
  });

  const existingLead = await prisma.lead.findUnique({
    where: { trackingCode: 'BRD-1001' },
  });

  if (!existingLead) {
    await prisma.lead.create({
      data: {
        trackingCode: 'BRD-1001',
        customerId: customer.id,
        brand: 'Apple',
        model: 'iPhone 14',
        storageGb: 128,
        ramGb: 6,
        conditionGrade: 'good',
        issues: ['minor_scratches'],
        quotedPriceInr: 36500,
        pincode: '390007',
        area: 'Alkapuri',
        addressLine: '14, Sampatrao Colony, Alkapuri, Vadodara',
        status: LeadStatus.waiting_for_consultant,
      },
    });
  }

  // Sample in-stock inventory item for /buy page
  const existingInvLead = await prisma.lead.findUnique({
    where: { trackingCode: 'BRD-1000' },
  });
  if (!existingInvLead) {
    const paidLead = await prisma.lead.create({
      data: {
        trackingCode: 'BRD-1000',
        customerId: customer.id,
        brand: 'Samsung',
        model: 'Galaxy S23',
        storageGb: 256,
        ramGb: 8,
        conditionGrade: 'like_new',
        issues: [],
        quotedPriceInr: 38000,
        finalOfferInr: 37500,
        pincode: '390001',
        area: 'Sayajigunj',
        addressLine: 'Near Sayaji Garden, Vadodara',
        status: LeadStatus.in_stock,
      },
    });

    await prisma.inventoryItem.create({
      data: {
        leadId: paidLead.id,
        sku: 'VAD-SAM-S23-256',
        brand: 'Samsung',
        model: 'Galaxy S23',
        storageGb: 256,
        conditionGrade: 'like_new',
        buyPriceInr: 37500,
        sellPriceInr: 43999,
      },
    });
  }

  console.log('Seed completed:', {
    admin: admin.email,
    consultants: [consultant1.email, consultant2.email],
    agent: agent1.email,
    sampleLead: 'BRD-1001',
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
