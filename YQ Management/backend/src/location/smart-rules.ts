import { openMinutesLeft } from '@yq/shared';
import { toZonedTime } from 'date-fns-tz';
import { hoursOf, type HoursSource } from '../service/service-hours';

/**
 * Per-branch automation switches stored in Location.smartRules.
 * Every rule is off unless explicitly `true`: they change live visits.
 */
export interface SmartRules {
  /** SCHEDULED visits join the waiting line 15 min before their start. */
  autoQueueBeforeStart: boolean;
  /** Refuse new public / kiosk walk-ins once the wait runs past closing. */
  stopWalkInsPastClosing: boolean;
  /** Call Next completes the caller's own in-service visit first. */
  completeOnCallNext: boolean;
}

export const AUTO_QUEUE_LEAD_MINUTES = 15;

export function readSmartRules(raw: unknown): SmartRules {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  return {
    autoQueueBeforeStart: r.autoQueueBeforeStart === true,
    stopWalkInsPastClosing: r.stopWalkInsPastClosing === true,
    completeOnCallNext: r.completeOnCallNext === true,
  };
}

/**
 * Open minutes left today. A lunch break is not the end of the day: people who
 * wait through it are still helped, so only the minutes are taken off.
 * Null when no closing time applies (no hours set, or not open right now).
 */
export function minutesUntilClose(
  service: HoursSource,
  now: Date = new Date(),
): number | null {
  const hours = hoursOf(service);
  if (!hours) return null;
  const zoned = toZonedTime(now, service.location?.timezone || 'UTC');
  return openMinutesLeft(
    hours,
    zoned.getDay(),
    zoned.getHours() * 60 + zoned.getMinutes(),
  );
}

export const TOO_LATE_TODAY =
  'The line now runs past closing time. Please come another day.';

/** Why customers can no longer join by themselves today, or null. */
export function tooLateToJoin(
  service: HoursSource & {
    expectedDuration: number;
    concurrentSlots: number;
    location?: { smartRules?: unknown } | null;
  },
  waiting: number,
  now: Date = new Date(),
): string | null {
  if (!readSmartRules(service.location?.smartRules).stopWalkInsPastClosing)
    return null;
  return waitRunsPastClose({
    waiting,
    expectedDuration: service.expectedDuration,
    concurrentSlots: service.concurrentSlots,
    minutesLeft: minutesUntilClose(service, now),
  })
    ? TOO_LATE_TODAY
    : null;
}

/** True when someone joining now would still be waiting at closing time. */
export function waitRunsPastClose(opts: {
  waiting: number;
  expectedDuration: number;
  concurrentSlots: number;
  minutesLeft: number | null;
}): boolean {
  if (opts.minutesLeft === null) return false;
  const lanes = Math.max(1, opts.concurrentSlots || 1);
  const estimatedWait =
    Math.ceil(opts.waiting / lanes) * Math.max(1, opts.expectedDuration || 15);
  return estimatedWait >= opts.minutesLeft;
}
