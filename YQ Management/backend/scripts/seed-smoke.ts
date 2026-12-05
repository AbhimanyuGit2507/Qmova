/**
 * Additive smoke-test seed: creates (or reuses) one isolated test business,
 * "smoke-test", without touching any other data. Safe to re-run.
 * Login: smoke-owner@example.test / SmokeTest!2026  (local test data only)
 */
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient({
  adapter: new PrismaPg(new Pool({ connectionString: process.env.DATABASE_URL })),
});

async function main() {
  const existing = await prisma.tenant.findUnique({ where: { subdomain: 'smoke-test' } });
  const tenant =
    existing ??
    (await prisma.tenant.create({
      data: {
        name: 'Smoke Test Clinic',
        subdomain: 'smoke-test',
        setupComplete: true,
        // Fake secrets: the public endpoint must never return these.
        metaCloudToken: 'SMOKE-SECRET-META-TOKEN',
        aiConfig: { apiKey: 'SMOKE-SECRET-AI-KEY' },
        customerExperience: { tvPrivacyMode: 'MASKED_NAME' },
      },
    }));

  // Active trial so public pages are not shown as "paused".
  let plan = await prisma.plan.findFirst({ where: { name: 'Smoke Test Plan' } });
  plan ??= await prisma.plan.create({
    data: { name: 'Smoke Test Plan', price: 0, features: { customBranding: true } },
  });
  await prisma.subscription.upsert({
    where: { tenantId: tenant.id },
    update: {},
    create: {
      tenantId: tenant.id,
      planId: plan.id,
      status: 'TRIAL',
      currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
    },
  });

  const email = 'smoke-owner@example.test';
  const user =
    (await prisma.user.findUnique({ where: { email } })) ??
    (await prisma.user.create({
      data: {
        email,
        password: await bcrypt.hash('SmokeTest!2026', 10),
        role: 'OWNER',
        tenantId: tenant.id,
      },
    }));

  let location = await prisma.location.findFirst({ where: { tenantId: tenant.id } });
  location ??= await prisma.location.create({ data: { tenantId: tenant.id, name: 'Main Branch' } });

  let service = await prisma.service.findFirst({ where: { tenantId: tenant.id } });
  service ??= await prisma.service.create({
    data: { tenantId: tenant.id, name: 'General Consultation', locationId: location.id },
  });

  let queue = await prisma.queue.findFirst({ where: { tenantId: tenant.id } });
  queue ??= await prisma.queue.create({
    data: {
      tenantId: tenant.id,
      name: 'Walk-in Queue',
      status: 'ACTIVE',
      locationId: location.id,
      services: { connect: [{ id: service.id }] },
    },
  });

  let customer = await prisma.customer.findFirst({ where: { tenantId: tenant.id } });
  customer ??= await prisma.customer.create({
    data: {
      tenantId: tenant.id,
      name: 'Jane Smoketest',
      phone: '+27820000001',
      email: 'jane.smoke@example.test',
    },
  });

  let visit = await prisma.visit.findFirst({ where: { tenantId: tenant.id, currentState: 'WAITING' } });
  visit ??= await prisma.visit.create({
    data: {
      tenantId: tenant.id,
      customerId: customer.id,
      locationId: location.id,
      serviceId: service.id,
      queueId: queue.id,
      currentState: 'WAITING',
      displayId: 'A001',
      checkInTime: new Date(),
      waitingStart: new Date(),
      notes: 'PRIVATE STAFF NOTE',
    },
  });

  let payment = await prisma.bookingPayment.findFirst({
    where: { tenantId: tenant.id, visitId: visit.id, status: 'PENDING' },
  });
  payment ??= await prisma.bookingPayment.create({
    data: {
      tenantId: tenant.id,
      visitId: visit.id,
      customerId: customer.id,
      amount: 25000,
      platformFeeAmount: 1250,
      tenantNetAmount: 23750,
      currency: 'ZAR',
      status: 'PENDING',
      description: 'Consultation fee',
    },
  });

  console.log(
    JSON.stringify({
      tenantId: tenant.id,
      userId: user.id,
      email,
      locationId: location.id,
      serviceId: service.id,
      queueId: queue.id,
      visitId: visit.id,
      accessToken: visit.accessToken,
      paymentId: payment.id,
    }),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
