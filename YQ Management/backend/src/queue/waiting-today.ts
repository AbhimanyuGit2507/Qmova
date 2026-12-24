import { Prisma, PrismaClient } from '@prisma/client';
import { compareWaiting } from '@yq/shared';
import { applyPrivacyMask } from '../common/privacy.util';
import { isCalledNow } from '../visit/called-marker';
import { joinWait, loadLines, placeIn } from '../visit/queue-place';

const HOURS_36 = 36 * 60 * 60 * 1000;

/**
 * For lists a lobby sees: "today" is the branch's day, not the server's. Query
 * with a window wide enough for any zone, then keep `onBranchDay`.
 */
export function waitingAroundNow(now = new Date()): Prisma.VisitWhereInput {
  return {
    OR: [
      { currentState: { in: ['WAITING', 'CHECKED_IN'] } },
      {
        currentState: { in: ['SCHEDULED', 'CREATED'] },
        scheduledTime: {
          gte: new Date(now.getTime() - HOURS_36),
          lte: new Date(now.getTime() + HOURS_36),
        },
      },
    ],
  };
}

/** Drops bookings that fall on another calendar day at their branch. */
export function onBranchDay<
  T extends {
    currentState: string;
    scheduledTime: Date | null;
    location?: { timezone?: string | null } | null;
  },
>(visits: T[], now = new Date()): T[] {
  return visits.filter((v) => {
    if (v.currentState !== 'SCHEDULED' && v.currentState !== 'CREATED') {
      return true;
    }
    if (!v.scheduledTime) return false;
    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: v.location?.timezone || 'UTC',
    });
    return day.format(v.scheduledTime) === day.format(now);
  });
}

/** How many people a lobby screen lists. */
const LOBBY_LIST = 30;

/** "Next up" for a lobby screen: names masked, in the order people are called. */
export async function publicWaitingList(
  db: Pick<PrismaClient, 'visit' | 'staff' | 'user'>,
  where: Prisma.VisitWhereInput,
  privacyMode: string,
) {
  const found = await db.visit.findMany({
    where: { ...where, ...waitingAroundNow() },
    select: {
      id: true,
      displayId: true,
      currentState: true,
      priority: true,
      createdAt: true,
      waitingStart: true,
      scheduledTime: true,
      queueId: true,
      locationId: true,
      serviceId: true,
      customer: { select: { name: true } },
      service: { select: { name: true } },
      queue: { select: { name: true } },
      location: { select: { timezone: true } },
    },
    take: 500,
  });
  const visits = onBranchDay(found).sort(compareWaiting).slice(0, LOBBY_LIST);

  const queueIds = visits.flatMap((v) => (v.queueId ? [v.queueId] : []));
  const lines = await loadLines(db, [...new Set(queueIds)]);
  return visits.map((v) => {
    const line = v.queueId ? lines.get(v.queueId) : undefined;
    return {
      ...v,
      waitMinutes: line ? placeIn(line, v).waitMinutes : 0,
      /** For someone who joins the same line now. */
      joinWaitMinutes: line ? joinWait(line) : 0,
      customer:
        v.customer && privacyMode !== 'FULL_NAME'
          ? { name: applyPrivacyMask(v.customer.name, privacyMode) }
          : v.customer,
    };
  });
}

/** A call stays on the screen this long when the visit has not been started. */
const CALL_SHOWN_MS = 15 * 60 * 1000;

/**
 * "Now calling" and "being helped" for a lobby screen, newest first. Calls are
 * listed as well, so a screen that was just switched on shows them too.
 */
export async function publicCalledList(
  db: Pick<PrismaClient, 'visit'>,
  where: Prisma.VisitWhereInput,
  privacyMode: string,
  now = new Date(),
) {
  const since = (ms: number) => new Date(now.getTime() - ms);
  const found = await db.visit.findMany({
    where: {
      ...where,
      OR: [
        {
          currentState: { in: ['WAITING', 'CHECKED_IN', 'SCHEDULED'] },
          metadata: {
            path: ['lastAnnouncedAt'],
            gte: since(CALL_SHOWN_MS).toISOString(),
          },
        },
        {
          currentState: { in: ['IN_SERVICE', 'COMPLETED'] },
          serviceStart: { gte: since(HOURS_36 / 3) },
        },
      ],
    },
    select: {
      id: true,
      displayId: true,
      currentState: true,
      serviceStart: true,
      metadata: true,
      customer: { select: { name: true } },
      service: { select: { name: true } },
      queue: { select: { name: true } },
      location: { select: { name: true } },
    },
    orderBy: { updatedAt: 'desc' },
    take: 40,
  });
  return found
    .map(({ metadata, serviceStart, customer, ...v }) => {
      const meta = (metadata ?? {}) as {
        lastAnnouncedAt?: string;
        calledTo?: string | null;
      };
      const called = isCalledNow(v.currentState, metadata);
      return {
        ...v,
        currentState: called ? 'CALLED' : v.currentState,
        calledAt: called ? meta.lastAnnouncedAt : null,
        calledTo: meta.calledTo ?? null,
        customer: customer && {
          name: applyPrivacyMask(customer.name, privacyMode),
        },
        at: called
          ? Date.parse(meta.lastAnnouncedAt!)
          : (serviceStart?.getTime() ?? 0),
      };
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 12)
    .map(({ at: _at, ...v }) => v);
}
