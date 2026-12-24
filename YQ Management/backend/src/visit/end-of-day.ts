import { workTakesDays } from '@yq/shared';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';

const HOUR = 60 * 60 * 1000;
/** A visit from an earlier day is abandoned after this long with no activity. */
const WAITING_IDLE_MS = 8 * HOUR;
const IN_SERVICE_IDLE_MS = 12 * HOUR;
/** A car in the workshop, or a bill nobody has paid yet, is not forgotten. */
const UNFINISHED_IDLE_MS = 14 * 24 * HOUR;
/** Same-day clean-up never runs before 23:00 branch time. */
const SAME_DAY_SWEEP_MINUTE = 23 * 60;
/** Treat a branch that closes this late as open through midnight. */
const OPEN_TO_MIDNIGHT_MINUTE = 23 * 60;

const DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export interface SweepableVisit {
  currentState: string;
  createdAt: Date;
  scheduledTime?: Date | null;
  actualArrival?: Date | null;
  checkInTime?: Date | null;
  waitingStart?: Date | null;
  serviceStart?: Date | null;
  metadata?: unknown;
  tenant?: { businessType?: string | null } | null;
}

export interface SweepLocation {
  timezone?: string | null;
  businessHours?: unknown;
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** The branch's wall clock; UTC when its timezone is not recognised. */
export function branchClock(now: Date, timezone?: string | null) {
  const zone = timezone || 'UTC';
  const zoned = toZonedTime(now, zone);
  return Number.isNaN(zoned.getTime())
    ? { zone: 'UTC', zoned: toZonedTime(now, 'UTC') }
    : { zone, zoned };
}

/**
 * True only when opening hours are set and the branch is done for the day.
 * Unknown hours, round-the-clock and past-midnight branches return false.
 */
function closedForToday(businessHours: unknown, zoned: Date): boolean {
  if (!businessHours || typeof businessHours !== 'object') return false;
  const day = (businessHours as Record<string, unknown>)[DAYS[zoned.getDay()]];
  if (!day || typeof day !== 'object') return false;
  const blocks = (Array.isArray(day) ? day : [day]) as {
    start?: string;
    end?: string;
    closed?: boolean;
  }[];
  for (const block of blocks) {
    if (block?.closed || !block?.start || !block?.end) continue;
    const start = toMinutes(block.start);
    const end = toMinutes(block.end);
    if (end <= start || end >= OPEN_TO_MIDNIGHT_MINUTE) return false;
  }
  return true;
}

/**
 * Whether the hourly clean-up may close this visit.
 *
 * Age is measured from the last thing that happened (booked time, arrival,
 * check-in, start), never from when the booking was created: a visit booked
 * last week and checked in five minutes ago is brand new to the front desk.
 */
export function isStaleVisit(
  visit: SweepableVisit,
  location: SweepLocation,
  now: Date,
): boolean {
  const lastActivity = Math.max(
    ...[
      visit.createdAt,
      visit.scheduledTime,
      visit.actualArrival,
      visit.checkInTime,
      visit.waitingStart,
      visit.serviceStart,
    ].map((d) => d?.getTime() ?? 0),
  );
  if (lastActivity > now.getTime()) return false;

  const { zone, zoned } = branchClock(now, location.timezone);
  const midnight = new Date(zoned);
  midnight.setHours(0, 0, 0, 0);
  const inService = visit.currentState === 'IN_SERVICE';

  if (lastActivity < fromZonedTime(midnight, zone).getTime()) {
    const owes = Boolean(
      (visit.metadata as { awaitingPayment?: unknown } | null)?.awaitingPayment,
    );
    // Between two stages the visit waits again, so the start counts, not the state.
    const inWorkshop =
      (inService || visit.serviceStart) &&
      workTakesDays(visit.tenant?.businessType);
    const idleLimit =
      owes || inWorkshop
        ? UNFINISHED_IDLE_MS
        : inService
          ? IN_SERVICE_IDLE_MS
          : WAITING_IDLE_MS;
    return now.getTime() - lastActivity >= idleLimit;
  }

  const minute = zoned.getHours() * 60 + zoned.getMinutes();
  return (
    !inService &&
    !(visit.serviceStart && workTakesDays(visit.tenant?.businessType)) &&
    minute >= SAME_DAY_SWEEP_MINUTE &&
    closedForToday(location.businessHours, zoned)
  );
}

/** States in which the customer has not turned up yet. */
const NOT_ARRIVED = ['SCHEDULED', 'CREATED', 'PENDING_PAYMENT'];

/**
 * When we started waiting for the customer, or null when they are the one
 * waiting for us. Someone checked in, in line or on hold has arrived: however
 * long the queue runs, they are never a no-show.
 */
export function unattendedSince(visit: {
  currentState: string;
  createdAt: Date;
  scheduledTime?: Date | null;
  metadata?: unknown;
}): Date | null {
  if (NOT_ARRIVED.includes(visit.currentState)) {
    return visit.scheduledTime ?? visit.createdAt;
  }
  if (visit.currentState === 'CALLED') {
    const called = (visit.metadata as { lastAnnouncedAt?: string } | null)
      ?.lastAnnouncedAt;
    const at = called ? new Date(called) : null;
    return at && !Number.isNaN(at.getTime()) ? at : null;
  }
  return null;
}
