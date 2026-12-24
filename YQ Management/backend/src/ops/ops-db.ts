import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

/** Host, port and database name only: never the user or password. */
export function describeTarget(url = process.env.DATABASE_URL): string {
  try {
    const u = new URL(url ?? '');
    return `${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`;
  } catch {
    return 'unknown database';
  }
}

export function connect(schema?: string): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg(
      new Pool({ connectionString: process.env.DATABASE_URL }),
      schema ? { schema } : undefined,
    ),
  });
}

/** Maintenance scripts only write when asked to twice: no --dry-run, and --yes. */
export function assertMayWrite(args: string[]): void {
  if (args.includes('--dry-run') || args.includes('--yes')) return;
  console.error(
    'Refusing to write without --yes. Run with --dry-run first, take a backup, then re-run with --yes.',
  );
  process.exit(1);
}
