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
