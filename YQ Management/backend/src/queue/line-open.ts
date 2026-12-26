import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';

type Db = Pick<Prisma.TransactionClient, 'queue' | 'blockOff' | 'visit'>;

export const LINE_FULL =
  'This line is full right now. Please try again a little later.';

/**
 * Why customers cannot join each line by themselves right now: it is closed or
 * paused, on a break, or full. `null` when they can. The team can always add
 * someone, and a booking for later is not affected.
 */
export async function whyLinesClosed(
  db: Db,
  queueIds: string[],
  now = new Date(),
): Promise<Map<string, string | null>> {
  if (queueIds.length === 0) return new Map();
  const queues = await db.queue.findMany({
    where: { id: { in: queueIds } },
    select: {
      id: true,
      status: true,
      maxCapacity: true,
      tenantId: true,
      locationId: true,
      location: { select: { timezone: true } },
    },
  });
  const limited = queues.filter((q) => q.maxCapacity).map((q) => q.id);
  const [breaks, waiting] = await Promise.all([
    db.blockOff.findMany({
      where: {
        tenantId: { in: [...new Set(queues.map((q) => q.tenantId))] },
        startTime: { lte: now },
        endTime: { gt: now },
      },
      select: {
        tenantId: true,
        locationId: true,
        queueId: true,
        endTime: true,
      },
      orderBy: { endTime: 'desc' },
    }),
    countWaiting(db, limited),
  ]);

  const why = (q: (typeof queues)[number]): string | null => {
    if (q.status === 'CLOSED')
      return 'This line is closed right now. Please ask our team.';
    if (q.status !== 'ACTIVE')
      return 'This line is paused right now. Please try again a little later.';
    const pause = breaks.find(
      (b) =>
        b.tenantId === q.tenantId &&
        (b.queueId
          ? b.queueId === q.id
          : !b.locationId || b.locationId === q.locationId),
    );
    if (pause) {
      const until = formatInTimeZone(
        pause.endTime,
        q.location?.timezone || 'UTC',
        'HH:mm',
      );
      return `This line is on a break until ${until}.`;
    }
    const inLine = waiting.find((w) => w.queueId === q.id)?._count._all ?? 0;
    if (q.maxCapacity && inLine >= q.maxCapacity) return LINE_FULL;
    return null;
  };
  return new Map(queues.map((q) => [q.id, why(q)]));
}

/**
 * Keeps the last places of a line with a limit for whoever came first: people
 * joining in the same moment are counted one after the other. Call it inside
 * the transaction that adds them.
 */
export async function claimPlaces(
  tx: Pick<Prisma.TransactionClient, 'visit' | '$queryRaw'>,
  queueIds: string[],
): Promise<void> {
  // Always in the same order, so two people never wait for each other.
  for (const id of [...new Set(queueIds)].sort()) {
    const [line] = await tx.$queryRaw<
      { maxCapacity: number | null }[]
    >`SELECT "maxCapacity" FROM "Queue" WHERE id = ${id} FOR NO KEY UPDATE`;
    if (!line?.maxCapacity) continue;
    const joining = queueIds.filter((q) => q === id).length;
    const inLine = await tx.visit.count({
      where: { queueId: id, currentState: { in: ['WAITING', 'CHECKED_IN'] } },
    });
    if (inLine + joining > line.maxCapacity)
      throw new BadRequestException(LINE_FULL);
  }
}

export async function countWaiting(
  db: Parameters<typeof whyLinesClosed>[0],
  queueIds: string[],
) {
  if (queueIds.length === 0) return [];
  return db.visit.groupBy({
    by: ['queueId'],
    where: {
      queueId: { in: queueIds },
      currentState: { in: ['WAITING', 'CHECKED_IN'] },
    },
    _count: { _all: true },
  });
}
