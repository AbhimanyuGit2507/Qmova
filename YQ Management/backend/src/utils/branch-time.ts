import { formatInTimeZone } from 'date-fns-tz';

/** Where people say "2:00 pm"; everywhere else reads 14:00. */
const TWELVE_HOUR =
  /^(America|Australia|Canada|US)\/|^Pacific\/(Auckland|Honolulu)|^Asia\/(Kolkata|Calcutta|Manila)/;

const inZone = (
  at: Date | string,
  timezone: string | null | undefined,
  pattern: string,
) => {
  try {
    return formatInTimeZone(new Date(at), timezone || 'UTC', pattern);
  } catch {
    return formatInTimeZone(new Date(at), 'UTC', pattern);
  }
};

/** The clock on the wall at the branch: "09:00", or "9:00 am". */
export const branchClock = (at: Date | string, timezone?: string | null) =>
  TWELVE_HOUR.test(timezone ?? '')
    ? inZone(at, timezone, 'h:mm aaa')
    : inZone(at, timezone, 'HH:mm');

/** "Fri 25 Dec" */
export const branchDay = (at: Date | string, timezone?: string | null) =>
  inZone(at, timezone, 'EEE d MMM');

/** "Fri 25 Dec at 09:00": how every message to a customer names a booking. */
export const branchMoment = (at: Date | string, timezone?: string | null) =>
  `${branchDay(at, timezone)} at ${branchClock(at, timezone)}`;

/** The branch calendar day as YYYY-MM-DD, `days` from the given moment. */
export const branchDate = (
  at: Date | string,
  timezone?: string | null,
  days = 0,
) =>
  inZone(
    new Date(new Date(at).getTime() + days * 86_400_000),
    timezone,
    'yyyy-MM-dd',
  );

/**
 * The time somebody typed, among those on offer: "9", "9:30", "0930", "09h30"
 * or "2pm". A bare "2" is two in the afternoon when only that is on offer.
 */
export function pickTime<T extends { time: string }>(
  typed: string,
  slots: T[],
  timezone?: string | null,
): T | undefined {
  const m = typed
    .trim()
    .toLowerCase()
    .match(
      /^(?:at\s+)?(\d{1,2}?)(?:\s*[:.h]\s*([0-5]\d)?|([0-5]\d))?\s*(am|pm|a\.m\.|p\.m\.)?$/,
    );
  if (!m) return undefined;
  const hour = Number(m[1]);
  const minute = Number(m[2] ?? m[3] ?? 0);
  const half = m[4]?.[0];
  if (hour > 23) return undefined;
  const hours = half
    ? [(hour % 12) + (half === 'p' ? 12 : 0)]
    : hour < 12
      ? [hour, hour + 12]
      : [hour];
  for (const h of hours) {
    const wanted = `${String(h).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const slot = slots.find(
      (s) => inZone(s.time, timezone, 'HH:mm') === wanted,
    );
    if (slot) return slot;
  }
  return undefined;
}
