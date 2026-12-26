import { restOfDay } from '@yq/shared';
import { format, toZonedTime } from 'date-fns-tz';
import {
  closedDates,
  hoursOf,
  type HoursSource,
} from '../service/service-hours';

/**
 * Per-branch automation switches stored in Location.smartRules.
 * What changes live visits is off unless explicitly `true`. Stopping walk-ins
 * is on until the branch turns it off: nobody should join a line that cannot
 * reach them today.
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
    stopWalkInsPastClosing: r.stopWalkInsPastClosing !== false,
    completeOnCallNext: r.completeOnCallNext === true,
  };
}

/**
 * Open minutes left today, and when it closes. A lunch break is not the end of
 * the day: people who wait through it are still helped, so only the minutes
 * are taken off. Null while nobody has set hours.
 */
export function openTimeLeft(
  service: HoursSource,
  now: Date = new Date(),
): { left: number; closesAt: string | null } | null {
  const hours = hoursOf(service);
  if (!hours) return null;
  const zoned = toZonedTime(now, service.location?.timezone || 'UTC');
  if (closedDates(service).includes(format(zoned, 'yyyy-MM-dd')))
    return { left: 0, closesAt: null };
  const { left, closes } = restOfDay(
    hours,
    zoned.getDay(),
    zoned.getHours() * 60 + zoned.getMinutes(),
  );
  const two = (n: number) => String(n).padStart(2, '0');
  return {
    left,
    closesAt:
      closes === null
        ? null
        : `${two(Math.floor(closes / 60))}:${two(closes % 60)}`,
  };
}

export const CLOSED_TODAY = 'We are closed for today. Please come another day.';
export const TOO_LATE_TODAY =
  'The line now runs past closing time. Please come another day.';

/** Who is ahead in the line, and the wait customers are shown. */
export interface Ahead {
  waiting: number;
  wait: number;
  /** How many of the team can help them. */
  team: number;
}

type Pace = { expectedDuration: number; concurrentSlots: number };

/**
 * The shortest the wait is likely to be. The line itself only knows who is
 * being helped now, which is nobody when the doors open; the team and the
 * service know how many can be helped at once. Turning people away must go by
 * the best of these.
 */
export function shortestWait(
  service: Pace,
  { waiting, wait, team }: Ahead,
): number {
  const atOnce = Math.max(1, team, service.concurrentSlots || 1);
  const minutes = Math.max(1, service.expectedDuration || 15);
  return Math.min(wait, Math.ceil(waiting / atOnce) * minutes);
}

/** Why customers can no longer join by themselves today, or null. */
export function tooLateToJoin(
  service: HoursSource & Pace & { location?: { smartRules?: unknown } | null },
  ahead: Ahead,
  now: Date = new Date(),
): string | null {
  const today = openTimeLeft(service, now);
  if (!today) return null;
  if (today.left === 0) return CLOSED_TODAY;
  if (!readSmartRules(service.location?.smartRules).stopWalkInsPastClosing)
    return null;
  return shortestWait(service, ahead) >= today.left ? TOO_LATE_TODAY : null;
}
