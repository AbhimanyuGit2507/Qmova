import { toZonedTime } from 'date-fns-tz';
import type { Prisma } from '@prisma/client';
import type { RedisService } from '../redis/redis.service';

/** Short, distinct code per branch; earlier branches keep the plain code. */
export function branchCodes(
  locations: Array<{ id: string; name: string }>,
): Map<string, string> {
  const codes = new Map<string, string>();
  const taken = new Set<string>();
  for (const location of locations) {
    const words = location.name.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
    const base =
      (words.length > 1
        ? words.map((w) => w[0]).join('')
        : (words[0] ?? 'B')
      ).slice(0, 3) || 'B';
    let code = base;
    for (let n = 2; taken.has(code); n++) code = `${base}${n}`;
    taken.add(code);
    codes.set(location.id, code);
  }
  return codes;
}

const prefixOf = (config: unknown): string =>
  (config as { prefix?: string } | null)?.prefix || 'Q';

type Db = Pick<Prisma.TransactionClient, 'location' | 'queue'>;

/**
 * The next ticket number for a line. Call as late as possible in the booking
 * transaction: the counter is never wound back.
 */
export async function ticketNumber(
  db: Db,
  redis: RedisService['client'],
  line: {
    tenantId: string;
    locationId: string;
    timezone?: string | null;
    /** The queue's tokenDisplayConfig. */
    config?: unknown;
  },
): Promise<string> {
  const prefix = prefixOf(line.config);

  // A branch code is only needed when another branch issues the same prefix.
  let branch = '';
  const locations = await db.location.findMany({
    where: { tenantId: line.tenantId },
    select: { id: true, name: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  if (locations.length > 1) {
    const others = await db.queue.findMany({
      where: {
        tenantId: line.tenantId,
        locationId: { not: line.locationId },
      },
      select: { tokenDisplayConfig: true },
    });
    if (others.some((q) => prefixOf(q.tokenDisplayConfig) === prefix)) {
      const code = branchCodes(locations).get(line.locationId);
      if (code) branch = `${code}-`;
    }
  }

  const day = toZonedTime(new Date(), line.timezone || 'UTC')
    .toISOString()
    .split('T')[0];
  const key = `queue:token_seq:${line.locationId}:${prefix}:${day}`;
  const random =
    (line.config as { format?: string } | null)?.format === 'RANDOM';
  if (random) {
    const used = `${key}:random`;
    // A few draws are plenty: a line never gets near 9000 tickets a day.
    for (let i = 0; i < 20; i++) {
      const n = 1000 + Math.floor(Math.random() * 9000);
      if (await redis.sadd(used, n)) {
        await redis.expire(used, 86400 * 2);
        return `${branch}${prefix}${n}`;
      }
    }
  }
  const seq = await redis.incr(key);
  if (seq === 1) await redis.expire(key, 86400 * 2);
  return `${branch}${prefix}${seq.toString().padStart(3, '0')}`;
}
