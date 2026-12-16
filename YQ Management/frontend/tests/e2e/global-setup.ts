import { execSync } from 'child_process';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { FIXED_TENANT_ID, FIXED_USER_IDS } from './test-utils';

async function globalSetup() {
  console.log('--- E2E Global Setup ---');
  
  // Set test database explicitly if not in CI (CI sets it in yml)
  if (!process.env.CI) {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/yq_test?schema=public";
    process.env.REDIS_URL = process.env.TEST_REDIS_URL || "redis://localhost:6379";
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    console.log('Applying migrations to the test database');
    execSync('npx prisma migrate deploy', {
      cwd: '../backend',
      stdio: 'inherit',
      env: { ...process.env },
    });

    console.log('Seeding initial test data...');
    // Seed standard base plans for billing tests
    await prisma.plan.upsert({
      where: { id: 'test-plan-trial' },
      update: {},
      create: {
        id: 'test-plan-trial',
        name: 'Trial',
        description: '14 days trial',
        price: 0,
        currency: 'USD',
        interval: 'MONTHLY',
        features: ['basic'],
        limits: {
          services: 5,
          locations: 2,
          queues: 5,
          staff: 3,
        }
      }
    });

    await prisma.plan.upsert({
      where: { id: 'test-plan-premium' },
      update: {},
      create: {
        id: 'test-plan-premium',
        name: 'Premium',
        description: 'Premium Plan',
        price: 99,
        currency: 'USD',
        interval: 'MONTHLY',
        features: ['premium'],
        limits: {
          services: 50,
          locations: 10,
          queues: 50,
          staff: 30,
        }
      }
    });

    // Create a generic test user and tenant to use across suites
    const tenant = await prisma.tenant.upsert({
      where: { subdomain: 'e2etest' },
      update: {},
      create: {
        name: 'E2E Test Corp',
        subdomain: 'e2etest',
      }
    });

    await prisma.user.upsert({
      where: { email: 'admin@e2etest.com' },
      update: {},
      create: {
        email: 'admin@e2etest.com',
        // In reality, this would be a hashed password, but for E2E we usually 
        // bypass login API or seed a known hash. 
        // We'll use a bypass in test-utils.ts to login via cookie.
        tenantId: tenant.id,
        role: 'ADMIN',
      }
    });

    // Specs sign JWTs for these fixed ids (test-utils.ts); JwtStrategy rejects
    // tokens whose user is missing, and /t/xyzz/booking/main-branch needs data.
    const fixed = await prisma.tenant.upsert({
      where: { subdomain: 'xyzz' },
      update: {},
      create: { id: FIXED_TENANT_ID, name: 'E2E Dental', subdomain: 'xyzz' },
    });

    for (const [role, id] of Object.entries(FIXED_USER_IDS)) {
      await prisma.user.upsert({
        where: { id },
        update: {},
        create: {
          id,
          email: `${role.toLowerCase()}@xyzz.example.com`,
          role: role as keyof typeof FIXED_USER_IDS,
          tenantId: fixed.id,
          personalSettings: { onboardingCompleted: true },
        },
      });
    }

    // Without a live subscription the portal shows "Services Paused" and the
    // dashboard is covered by the plan picker.
    const currentPeriodEnd = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    await prisma.subscription.upsert({
      where: { tenantId: fixed.id },
      update: { status: 'ACTIVE', currentPeriodEnd },
      create: { tenantId: fixed.id, planId: 'test-plan-premium', status: 'ACTIVE', currentPeriodEnd },
    });

    const location =
      (await prisma.location.findFirst({ where: { tenantId: fixed.id, slug: 'main-branch' } })) ??
      (await prisma.location.create({
        data: { tenantId: fixed.id, name: 'Main Branch', slug: 'main-branch' },
      }));

    const service =
      (await prisma.service.findFirst({ where: { tenantId: fixed.id, name: 'Dental Check-up' } })) ??
      (await prisma.service.create({
        data: { tenantId: fixed.id, locationId: location.id, name: 'Dental Check-up', expectedDuration: 15 },
      }));

    // Walk-ins need an open queue for the service.
    if (!(await prisma.queue.findFirst({ where: { tenantId: fixed.id } }))) {
      await prisma.queue.create({
        data: {
          tenantId: fixed.id,
          locationId: location.id,
          name: 'Front desk',
          status: 'ACTIVE',
          services: { connect: [{ id: service.id }] },
        },
      });
    }

    console.log('Global setup complete!');
  } catch (error) {
    console.error('Error during global setup:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

export default globalSetup;
