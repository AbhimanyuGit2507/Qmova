import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

/**
 * Pure recurrence expansion. Occurrences keep the same wall-clock time in
 * the location's time zone, so a 09:00 weekly appointment stays at 09:00
 * local across daylight-saving changes (the UTC instant moves, the local
 * time does not).
 *
 * weekdays use 0 = Sunday .. 6 = Saturday. Weeks start on Monday, so
 * "every 2 weeks on Mon and Wed" means the Mon/Wed of weeks 0, 2, 4, ...
 * counted from the week that contains the first appointment.
 *
 * Monthly rules repeat on the first appointment's day of the month; in a
 * shorter month the last day of that month is used (31st -> 30th/28th).
 *
 * A local time that does not exist (the hour skipped when clocks go
 * forward) is moved to the next valid time by date-fns-tz.
 */

export type RecurrenceFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  /** Repeat every N days / weeks / months. */
  interval: number;
  /** 0 = Sunday .. 6 = Saturday. Weekly rules only; defaults to the first day. */
  weekdays?: number[];
  /** Total number of occurrences including the first. */
  count?: number;
  /** Last allowed start instant (inclusive). */
  until?: Date;
}

/** Hard cap on one series, to keep a single request bounded. */
export const MAX_SERIES_OCCURRENCES = 60;
export const MAX_RECURRENCE_INTERVAL = 365;

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const DAY_MS = 86_400_000;

/** Days since the epoch for a wall-clock calendar date (timezone-free). */
function dayNumber(y: number, m: number, d: number): number {
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

function fromDayNumber(n: number): { y: number; m: number; d: number } {
  const dt = new Date(n * DAY_MS);
  return {
    y: dt.getUTCFullYear(),
    m: dt.getUTCMonth() + 1,
    d: dt.getUTCDate(),
  };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function validateRecurrenceRule(rule: RecurrenceRule): void {
  if (
    !Number.isInteger(rule.interval) ||
    rule.interval < 1 ||
    rule.interval > MAX_RECURRENCE_INTERVAL
  ) {
    throw new RangeError(
      `interval must be a whole number from 1 to ${MAX_RECURRENCE_INTERVAL}`,
    );
  }
  if (rule.count === undefined && rule.until === undefined) {
    throw new RangeError('A recurrence needs a count or an until date');
  }
  if (
    rule.count !== undefined &&
    (!Number.isInteger(rule.count) ||
      rule.count < 1 ||
      rule.count > MAX_SERIES_OCCURRENCES)
  ) {
    throw new RangeError(
      `count must be a whole number from 1 to ${MAX_SERIES_OCCURRENCES}`,
    );
  }
  if (rule.until !== undefined && Number.isNaN(rule.until.getTime())) {
    throw new RangeError('until is not a valid date');
  }
  if (rule.weekdays) {
    for (const wd of rule.weekdays) {
      if (!Number.isInteger(wd) || wd < 0 || wd > 6) {
        throw new RangeError('weekdays must be whole numbers from 0 to 6');
      }
    }
  }
}

/**
 * Start instants of every occurrence, first one included, in order.
 * Throws RangeError for an invalid rule or one that would produce more
 * than MAX_SERIES_OCCURRENCES.
 */
export function expandRecurrence(
  firstStart: Date,
  timeZone: string,
  rule: RecurrenceRule,
): Date[] {
  if (Number.isNaN(firstStart.getTime())) {
    throw new RangeError('firstStart is not a valid date');
  }
  if (!isValidTimeZone(timeZone)) {
    throw new RangeError(`Unknown time zone: ${timeZone}`);
  }
  validateRecurrenceRule(rule);

  const local = formatInTimeZone(
    firstStart,
    timeZone,
    'yyyy-MM-dd-HH-mm-ss-SSS',
  )
    .split('-')
    .map(Number);
  const [sy, sm, sd, hh, mi, ss, ms] = local;
  const startDay = dayNumber(sy, sm, sd);
  const startDow = new Date(startDay * DAY_MS).getUTCDay();

  const toInstant = (dayNum: number): Date => {
    const { y, m, d } = fromDayNumber(dayNum);
    return fromZonedTime(
      `${pad(y, 4)}-${pad(m)}-${pad(d)}T${pad(hh)}:${pad(mi)}:${pad(ss)}.${pad(ms, 3)}`,
      timeZone,
    );
  };

  const limit = rule.count ?? Number.POSITIVE_INFINITY;
  const out: Date[] = [];

  /** Returns false when the series is finished. */
  const push = (dayNum: number): boolean => {
    if (out.length >= limit) return false;
    const instant = toInstant(dayNum);
    if (rule.until && instant.getTime() > rule.until.getTime()) return false;
    if (out.length >= MAX_SERIES_OCCURRENCES) {
      throw new RangeError(
        `A series can have at most ${MAX_SERIES_OCCURRENCES} occurrences`,
      );
    }
    out.push(instant);
    return true;
  };

  if (rule.frequency === 'DAILY') {
    for (let k = 0; ; k++) {
      if (!push(startDay + k * rule.interval)) break;
    }
  } else if (rule.frequency === 'WEEKLY') {
    const days = [
      ...new Set(rule.weekdays?.length ? rule.weekdays : [startDow]),
    ]
      // Monday-first order inside a week
      .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const weekStart = startDay - ((startDow + 6) % 7);
    outer: for (let w = 0; ; w++) {
      const base = weekStart + w * rule.interval * 7;
      for (const wd of days) {
        const day = base + ((wd + 6) % 7);
        if (day < startDay) continue;
        if (!push(day)) break outer;
      }
    }
  } else {
    for (let k = 0; ; k++) {
      const monthIndex = sm - 1 + k * rule.interval;
      const y = sy + Math.floor(monthIndex / 12);
      const m = (monthIndex % 12) + 1;
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      if (!push(dayNumber(y, m, Math.min(sd, lastDay)))) break;
    }
  }

  return out;
}
