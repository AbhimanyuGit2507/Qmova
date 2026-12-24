import { Prisma } from '@prisma/client';
import { stageAt } from '../visit-step/stage-doer';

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
  /** Who or where to go to. Null: the front desk. */
  calledTo: string | null = null,
  calledBy: string | null = null,
): Promise<string> {
  const calledAt = now.toISOString();
  await db.$executeRaw(
    Prisma.sql`UPDATE "Visit"
      SET "metadata" = COALESCE("metadata", '{}'::jsonb) || jsonb_build_object('lastAnnouncedAt', ${calledAt}::text, 'calledTo', ${calledTo}::text, 'calledBy', ${calledBy}::text)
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

const ON_THE_WAY_MS = 5 * 60_000;

/** A colleague has just called this customer, so they are on their way there. */
export function calledByColleague(
  metadata: unknown,
  me: string | undefined,
  now = Date.now(),
): boolean {
  const { calledBy, lastAnnouncedAt } = (metadata ?? {}) as {
    calledBy?: string | null;
    lastAnnouncedAt?: string;
  };
  if (!me || !calledBy || calledBy === me || !lastAnnouncedAt) return false;
  return now - Date.parse(lastAnnouncedAt) < ON_THE_WAY_MS;
}

/**
 * Where a called customer goes: the person who calls from their own desk, with
 * the room of the stage if it has one. Null when the front desk calls.
 */
export async function placeToGo(
  db: Pick<Prisma.TransactionClient, 'user' | 'staff'>,
  tenantId: string,
  callerId: string | undefined,
  steps: Parameters<typeof stageAt>[0],
): Promise<string | null> {
  const stage = stageAt(steps)?.templateStep as
    { roomNumber?: string | null } | null | undefined;
  const room = stage?.roomNumber?.trim() || null;
  const user = callerId
    ? await db.user.findUnique({
        where: { id: callerId },
        select: { role: true, email: true },
      })
    : null;
  if (!callerId || (user && user.role !== 'STAFF')) return room;
  const staff = await db.staff.findFirst({
    where: {
      tenantId,
      OR: [
        { id: callerId },
        { userId: callerId },
        ...(user?.email ? [{ email: user.email }] : []),
      ],
    },
    select: { name: true },
  });
  if (!staff) return room;
  return room ? `${staff.name} (${room})` : staff.name;
}
