import type { Prisma } from '@prisma/client';

/** Plan limits that freeze resources. Infinity means unlimited. */
export interface FreezeLimits {
  maxLocations: number;
  maxServices: number;
  maxQueues: number;
}

interface LimitedPlan {
  limits: Prisma.JsonValue;
  maxQueues?: number | null;
}

type QuotaDb = Pick<
  Prisma.TransactionClient,
  'queue' | 'location' | 'service' | 'subscription'
>;

function asObject(value: unknown): Record<string, unknown> {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  return parsed && typeof parsed === 'object'
    ? (parsed as Record<string, unknown>)
    : {};
}

/** First usable limit. Zero, negative or missing means unlimited, as in checkLimit. */
function limitOf(...candidates: unknown[]): number {
  for (const c of candidates) {
    if (c === null || c === undefined || c === '') continue;
    const n = Number(c);
    if (!Number.isFinite(n)) continue;
    return n > 0 ? n : Infinity;
  }
  return Infinity;
}

/** A plan's freeze limits, with a workspace's own overrides taking priority. */
export function freezeLimits(
  plan: LimitedPlan,
  metadata?: unknown,
): FreezeLimits {
  const limits = asObject(plan.limits);
  const custom = asObject(asObject(metadata).customLimits);
  return {
    maxLocations: limitOf(custom.maxLocations, limits.maxLocations),
    maxServices: limitOf(custom.maxServices, limits.maxServices),
    maxQueues: limitOf(
      custom.maxQueues,
      plan.maxQueues,
      limits.maxQueues,
      limits.maxServices,
    ),
  };
}

export async function releaseQuotaFreeze(
  db: QuotaDb,
  tenantId: string,
): Promise<void> {
  const where = { tenantId, frozenByQuota: true };
  const data = { frozenByQuota: false, frozenAt: null };
  await db.queue.updateMany({ where, data });
  await db.location.updateMany({ where, data });
  await db.service.updateMany({ where, data });
}

/** Freezes the newest resources above each limit; the oldest stay active. */
export async function applyQuotaFreeze(
  db: QuotaDb,
  tenantId: string,
  limits: FreezeLimits,
): Promise<void> {
  const data = { frozenByQuota: true, frozenAt: new Date() };
  const orderBy = { createdAt: 'asc' as const };
  const select = { id: true };

  const queues = await db.queue.findMany({
    where: { tenantId },
    orderBy,
    select,
  });
  if (queues.length > limits.maxQueues) {
    const id = { in: queues.slice(limits.maxQueues).map((q) => q.id) };
    await db.queue.updateMany({ where: { tenantId, id }, data });
  }

  const locations = await db.location.findMany({
    where: { tenantId },
    orderBy,
    select,
  });
  if (locations.length > limits.maxLocations) {
    const id = { in: locations.slice(limits.maxLocations).map((l) => l.id) };
    await db.location.updateMany({ where: { tenantId, id }, data });
  }

  const services = await db.service.findMany({
    where: {
      tenantId,
      isArchived: false,
      name: { not: 'Archived Services' },
    },
    orderBy,
    select,
  });
  if (services.length > limits.maxServices) {
    const id = { in: services.slice(limits.maxServices).map((s) => s.id) };
    await db.service.updateMany({ where: { tenantId, id }, data });
  }
}

/** Re-applies the freeze for whatever plan the workspace is on now. */
export async function rebalanceQuota(
  db: QuotaDb,
  tenantId: string,
): Promise<void> {
  const sub = await db.subscription.findUnique({
    where: { tenantId },
    include: { plan: true },
  });
  if (!sub?.plan || (sub.status !== 'ACTIVE' && sub.status !== 'TRIAL')) {
    return;
  }
  await releaseQuotaFreeze(db, tenantId);
  await applyQuotaFreeze(db, tenantId, freezeLimits(sub.plan, sub.metadata));
}
