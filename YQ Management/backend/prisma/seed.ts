import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5455/yq_queue?schema=public' });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  // Create default tenant
  const tenant = await prisma.tenant.upsert({
    where: { subdomain: 'hq' },
    update: {},
    create: {
      name: 'YQ Queue HQ',
      subdomain: 'hq',
    },
  });

  // The super admin comes from settings: a password in this file would be public
  // to everyone who can read the repository. An existing one is never changed.
  const adminEmail = process.env.SUPER_ADMIN_EMAIL;
  const adminPassword = process.env.SUPER_ADMIN_INITIAL_PASSWORD;
  if (adminEmail && adminPassword && adminPassword.length >= 14) {
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { role: 'SUPER_ADMIN' },
      create: {
        email: adminEmail,
        password: await bcrypt.hash(adminPassword, 10),
        role: 'SUPER_ADMIN',
        tenantId: tenant.id,
      },
    });
  } else {
    console.log(
      'No super admin created: set SUPER_ADMIN_EMAIL and SUPER_ADMIN_INITIAL_PASSWORD (14+ characters).',
    );
  }

  // Remove old super admins if they exist
  await prisma.user.deleteMany({
    where: {
      email: {
        in: ['admin@yqqueue.com', 'support@qmova.com']
      }
    }
  });

  console.log('✅ Seed completed successfully');
  console.log('Admin Credentials:');
  console.log('Email: yqbuddysa@gmail.com (Southafrica@2026)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
