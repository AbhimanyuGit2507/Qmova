import { execSync } from 'child_process';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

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
