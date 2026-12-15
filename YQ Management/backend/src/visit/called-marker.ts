import { Prisma } from '@prisma/client';

type RawDb = {
  $executeRaw: (q: Prisma.Sql) => Promise<number>;
};

/**
 * "Call" and "Call next" only announce a customer: the visit keeps its state so
 * it stays in the queue order. The call is recorded as `metadata.lastAnnouncedAt`, so
 * the desk, the customer's tracker and a page reload can all show "Called".
 * Returns the ISO time that was stored.
 */
export async function markVisitCalled(
  db: RawDb,
  visitId: string,
  tenantId: string,
  now: Date = new Date(),
): Promise<string> {
  const calledAt = now.toISOString();
  await db.$executeRaw(
    Prisma.sql`UPDATE "Visit"
      SET "metadata" = COALESCE("metadata", '{}'::jsonb) || jsonb_build_object('lastAnnouncedAt', ${calledAt}::text)
      WHERE "id" = ${visitId} AND "tenantId" = ${tenantId}`,
  );
  return calledAt;
}

/** True while the call is still the latest thing that happened to the visit. */
export function isCalledNow(
  state: string | null | undefined,
  metadata: unknown,
): boolean {
  if (
    !state ||
    !['WAITING', 'CHECKED_IN', 'SCHEDULED', 'CREATED'].includes(state)
  )
    return false;
  const at =
    metadata && typeof metadata === 'object'
      ? (metadata as Record<string, unknown>).lastAnnouncedAt
      : undefined;
  return typeof at === 'string' && !Number.isNaN(Date.parse(at));
}
