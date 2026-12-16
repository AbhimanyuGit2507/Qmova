import { Prisma } from '@prisma/client';

/** The visits in line today: arrived, or booked for today and not yet in. */
export function waitingToday(): Prisma.VisitWhereInput {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  return {
    OR: [
      { currentState: { in: ['WAITING', 'CHECKED_IN'] } },
      {
        currentState: { in: ['SCHEDULED', 'CREATED'] },
        scheduledTime: { gte: todayStart, lte: todayEnd },
      },
    ],
  };
}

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
