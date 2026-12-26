import { Prisma, PrismaClient, VisitState } from '@prisma/client';
import {
  bookingStartsAt,
  compareWaiting,
  compareWaitingAt,
  isEarly,
  URGENT_PRIORITY,
  WaitingTicket,
} from '@yq/shared';
import {
  asDoer,
  doerOf,
  mayDo,
  stageAt,
  stageFor,
  teamOf,
} from '../visit-step/stage-doer';
import { awaitingPayment } from './awaiting-payment';

type Db = Pick<PrismaClient, 'visit' | 'staff' | 'user'>;

export interface QueuePlace {
  /** 1 for whoever is called next, 0 when the visit is in no line. */
  position: number;
  waitingAhead: number;
  /** 0 when nobody is ahead. */
  waitMinutes: number;
}

/** A line as it stands now: who waits, in order, and who is being helped. */
export interface Line {
  waiting: (WaitingTicket & { id: string; minutes: number; forWhom: string })[];
  /** Minutes left for each customer being helped. */
  serving: { minutes: number; forWhom: string }[];
  /** Bookings whose time is still to come: they go ahead of walk-ins then. */
  booked: { id: string; at: number; minutes: number; forWhom: string }[];
  /** Who does the first stage: the people a newcomer waits for. */
  entry: string;
  /** How many of the team can help this line, whoever is busy right now. */
  team: number;
}

/** What `stageAt` needs from a visit's stages. */
export const STAGE_IN_LINE = {
  orderBy: { stepOrder: 'asc' as const },
  select: {
    status: true,
    stepOrder: true,
    activatedAt: true,
    templateStep: {
      select: {
        type: true,
        allowedStaffRoles: true,
        expectedDuration: true,
        roomNumber: true,
      },
    },
  },
};

/** The set length counts for as much as this many of today's visits. */
const SET_LENGTH_WEIGHT = 3;
const DEFAULT_MINUTES = 5;
const HOURS_12 = 12 * 60 * 60 * 1000;
const IN_LINE: VisitState[] = ['WAITING', 'CHECKED_IN', 'IN_SERVICE'];

const minutesBetween = (from: Date, to: Date) =>
  Math.max(0, (to.getTime() - from.getTime()) / 60000);

/** One forgotten open ticket must not stretch everyone's estimate. */
export function believableMinutes(actual: number, expected: number): number {
  return Math.min(Math.max(1, actual), Math.max(expected, 1) * 3);
}

/** The set length, pulled towards how long today's visits really took. */
export function typicalMinutes(expected: number, today: number[]): number {
  const total = today.reduce(
    (sum, m) => sum + believableMinutes(m, expected),
    0,
  );
  return (
    (expected * SET_LENGTH_WEIGHT + total) / (SET_LENGTH_WEIGHT + today.length)
  );
}

/** Minutes until it is your turn: everyone ahead goes to whoever is free first. */
export function waitFor(ahead: number[], serving: number[]): number {
  if (ahead.length === 0) return 0;
  const freeIn = serving.length ? serving.map((m) => Math.max(0, m)) : [0];
  const nextFree = () => freeIn.indexOf(Math.min(...freeIn));
  for (const minutes of ahead) freeIn[nextFree()] += minutes;
  return Math.max(1, Math.round(freeIn[nextFree()]));
}

/** Reads the line of each queue, in the order "Call next" uses. */
export async function loadLines(
  prisma: Db,
  queueIds: string[],
  now = new Date(),
): Promise<Map<string, Line>> {
  const lines = new Map<string, Line>(
    queueIds.map((id) => [
      id,
      { waiting: [], serving: [], booked: [], entry: '', team: 1 },
    ]),
  );
  if (queueIds.length === 0) return lines;
  const inLine = await prisma.visit.findMany({
    where: {
      queueId: { in: queueIds },
      OR: [
        { currentState: { in: IN_LINE } },
        {
          currentState: 'SCHEDULED',
          scheduledTime: {
            gt: now,
            lt: new Date(now.getTime() + HOURS_12),
          },
        },
      ],
    },
    select: {
      id: true,
      queueId: true,
      currentState: true,
      priority: true,
      createdAt: true,
      waitingStart: true,
      scheduledTime: true,
      serviceStart: true,
      serviceId: true,
      metadata: true,
      service: { select: { expectedDuration: true } },
      visitSteps: STAGE_IN_LINE,
      tenantId: true,
      locationId: true,
    },
  });
  if (inLine.length === 0) return lines;

  const staffAsked = prisma.staff.findMany({
    where: { tenantId: inLine[0].tenantId, status: 'ACTIVE' },
    select: {
      title: true,
      skills: true,
      locationId: true,
      services: { select: { id: true } },
    },
  });
  const finishedAsked = prisma.visit.findMany({
    where: {
      queueId: { in: queueIds },
      currentState: 'COMPLETED',
      serviceStart: { not: null },
      completedAt: { gte: new Date(now.getTime() - HOURS_12) },
    },
    orderBy: { completedAt: 'desc' },
    take: 30 * queueIds.length,
    select: {
      serviceId: true,
      serviceStart: true,
      serviceEnd: true,
      completedAt: true,
    },
  });
  const [staff, finished] = await Promise.all([staffAsked, finishedAsked]);
  const typical = new Map<string, number>();
  const minutesFor = (v: (typeof inLine)[number]) => {
    const known = typical.get(v.serviceId);
    if (known !== undefined) return known;
    const minutes = typicalMinutes(
      v.service?.expectedDuration || DEFAULT_MINUTES,
      finished
        .filter((f) => f.serviceId === v.serviceId)
        .map((f) =>
          minutesBetween(f.serviceStart!, (f.serviceEnd ?? f.completedAt)!),
        ),
    );
    typical.set(v.serviceId, minutes);
    return minutes;
  };

  // A stage done by a nurse and one done by a doctor are two lines.
  const team = staff.map(asDoer);
  const wantedFor = (
    stage: (typeof inLine)[number]['visitSteps'][number] | undefined,
  ) => stageFor(stage?.templateStep?.allowedStaffRoles, team);
  const whoDoes = (stage: Parameters<typeof wantedFor>[0]) =>
    wantedFor(stage).sort().join();
  // Someone without services of their own helps with all of them.
  const canHelp = (v: (typeof inLine)[number]) => {
    const wanted = wantedFor(v.visitSteps[0]);
    return staff.filter(
      (s, i) =>
        (!s.locationId || s.locationId === v.locationId) &&
        (!s.services.length || s.services.some((x) => x.id === v.serviceId)) &&
        mayDo(team[i], wanted),
    ).length;
  };

  for (const v of inLine.sort(compareWaiting)) {
    const line = lines.get(v.queueId!);
    if (!line) continue;
    const stage = stageAt(v.visitSteps);
    const forWhom = whoDoes(stage);
    line.entry ||= whoDoes(v.visitSteps[0]);
    line.team = Math.max(line.team, canHelp(v));
    const minutes =
      (forWhom && stage?.templateStep?.expectedDuration) || minutesFor(v);
    const here = IN_LINE.includes(v.currentState);
    if (!here || (v.currentState !== 'IN_SERVICE' && isEarly(v, +now)))
      line.booked.push({ id: v.id, at: bookingStartsAt(v), minutes, forWhom });
    if (!here) continue;
    if (v.currentState !== 'IN_SERVICE') {
      line.waiting.push({ ...v, minutes, forWhom });
    } else if (
      // Paying or collecting something keeps no member of staff busy.
      !awaitingPayment('IN_SERVICE', v.metadata) &&
      stage?.templateStep?.type !== 'COLLECTION'
    ) {
      const since =
        (forWhom && stage?.activatedAt) || v.serviceStart || v.createdAt;
      line.serving.push({
        minutes: minutes - minutesBetween(since, now),
        forWhom,
      });
    }
  }
  return lines;
}

/** For someone who joins the end of the line now: who is ahead, how long. */
export const joinPlace = (
  line: Line,
): { waiting: number; wait: number; team: number } => {
  const ahead = line.waiting.filter((v) => v.forWhom === line.entry);
  return {
    waiting: ahead.length,
    wait: waitBehind(line, ahead, line.entry),
    team: line.team,
  };
};

export const joinWait = (line: Line): number => joinPlace(line).wait;

/** The wait behind these people, and behind the bookings that start before it is over. */
function waitBehind(
  line: Line,
  ahead: { id: string; minutes: number }[],
  forWhom: string,
): number {
  const serving = minutesOf(line.serving, forWhom);
  const minutes = ahead.map((v) => v.minutes);
  const counted = new Set(ahead.map((v) => v.id));
  const now = Date.now();
  let wait = waitFor(minutes, serving);
  for (const b of [...line.booked].sort((x, y) => x.at - y.at)) {
    if (!wait || b.at > now + wait * 60_000) break;
    if (b.forWhom !== forWhom || counted.has(b.id)) continue;
    minutes.push(b.minutes);
    wait = waitFor(minutes, serving);
  }
  return wait;
}

const minutesOf = (
  visits: { minutes: number; forWhom: string }[],
  forWhom: string,
) => visits.filter((v) => v.forWhom === forWhom).map((v) => v.minutes);

export function placeIn(
  line: Line,
  visit: WaitingTicket & { id: string },
): QueuePlace {
  // The line's own record is complete; a caller may have read fewer fields.
  const self = line.waiting.find((v) => v.id === visit.id);
  const forWhom = self?.forWhom ?? line.entry;
  const me = self ?? visit;
  const now = Date.now();
  // Early for a booking: what counts is the line when the booked time comes.
  const early = isEarly(me, now);
  const order = compareWaitingAt(early ? bookingStartsAt(me) : now);
  const ahead = line.waiting.filter(
    (v) => v.id !== visit.id && v.forWhom === forWhom && order(v, me) < 0,
  );
  const wait =
    early || (me.priority || 0) >= URGENT_PRIORITY
      ? waitFor(
          ahead.map((v) => v.minutes),
          minutesOf(line.serving, forWhom),
        )
      : waitBehind(line, ahead, forWhom);
  const untilBooked = early
    ? Math.ceil((+new Date(me.scheduledTime!) - now) / 60_000)
    : 0;
  return {
    position: ahead.length + 1,
    waitingAhead: ahead.length,
    waitMinutes: Math.max(wait, untilBooked),
  };
}

/** Where one waiting visit stands. A visit without a queue is in no line. */
export async function queuePlace(
  prisma: Db,
  visit: WaitingTicket & { id: string; queueId?: string | null },
): Promise<QueuePlace> {
  if (!visit.queueId) return { position: 0, waitingAhead: 0, waitMinutes: 0 };
  const lines = await loadLines(prisma, [visit.queueId]);
  return placeIn(lines.get(visit.queueId)!, visit);
}

/** Who "Call next" takes: the waiting visits of a queue, first one first. */
export async function waitingInOrder<T extends Prisma.VisitInclude>(
  db: Pick<Db, 'visit'>,
  queueId: string,
  include: T,
) {
  const visits = await db.visit.findMany({
    where: { queueId, currentState: { in: ['WAITING', 'CHECKED_IN'] } },
    include,
  });
  return visits.sort(compareWaiting);
}

/** Of those waiting, the ones this person may help. */
export async function waitingFor<
  T extends { tenantId: string; visitSteps: Parameters<typeof stageAt>[0] },
>(db: Pick<Db, 'staff' | 'user'>, personId: string | undefined, visits: T[]) {
  const wanted = (v: T) =>
    stageAt(v.visitSteps)?.templateStep?.allowedStaffRoles;
  if (!personId || !visits.some((v) => wanted(v)?.length)) return visits;
  const { tenantId } = visits[0];
  const team = await teamOf(db, tenantId);
  const person = await doerOf(db, tenantId, personId);
  return visits.filter((v) => mayDo(person, stageFor(wanted(v), team)));
}
