import { getLocale } from './i18n/index.ts';

/**
 * Format a time in the branch's own timezone, so a customer's phone or a lobby
 * TV set to another zone still shows the branch clock. Without a timezone (or
 * with a bad one) it falls back to the device zone.
 */
function safeZone(tz?: string | null): string | undefined {
  if (!tz) return undefined;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return undefined;
  }
}

/** "Johannesburg" rather than "Africa/Johannesburg". */
export const zoneCity = (tz?: string | null) => (tz ?? '').split('/').pop()!.replace(/_/g, ' ');

/** True when the branch clock differs from this device's, so it is worth saying. */
export function isOtherZone(tz?: string | null, at = new Date()): boolean {
  const zone = safeZone(tz);
  return Boolean(zone) && zoneOffset(at, zone!) !== -at.getTimezoneOffset();
}

/** Every time zone, always including the one already chosen (browsers leave UTC out). */
export function timeZoneOptions(current?: string | null): string[] {
  const zones =
    (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
  return current && !zones.includes(current) ? [current, ...zones] : zones;
}

export function formatBranchTime(
  date: Date | string | number,
  tz?: string | null,
  opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: true },
): string {
  return new Date(date).toLocaleTimeString(getLocale(), { ...opts, timeZone: safeZone(tz) });
}

export function formatBranchDate(
  date: Date | string | number,
  tz?: string | null,
  opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
): string {
  return new Date(date).toLocaleDateString(getLocale(), { ...opts, timeZone: safeZone(tz) });
}

/** Minutes the zone is ahead of UTC at that instant. */
function zoneOffset(at: Date, tz: string): number {
  const p: Record<string, number> = {};
  for (const part of new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at)) {
    p[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/**
 * A device-local Date whose clock fields read the branch wall time, for widgets
 * (calendar grids, time inputs) that only understand local dates.
 */
export function toBranchWall(date: Date | string | number, tz?: string | null): Date {
  const at = new Date(date);
  const zone = safeZone(tz);
  if (!zone || Number.isNaN(at.getTime())) return at;
  const shifted = new Date(at.getTime() + zoneOffset(at, zone) * 60_000);
  return new Date(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
    shifted.getUTCHours(),
    shifted.getUTCMinutes(),
    shifted.getUTCSeconds(),
    shifted.getUTCMilliseconds(),
  );
}

/** The inverse of toBranchWall: the real instant for a branch wall time. */
export function fromBranchWall(wall: Date, tz?: string | null): Date {
  const zone = safeZone(tz);
  if (!zone || Number.isNaN(wall.getTime())) return wall;
  const asUtc = Date.UTC(
    wall.getFullYear(),
    wall.getMonth(),
    wall.getDate(),
    wall.getHours(),
    wall.getMinutes(),
    wall.getSeconds(),
    wall.getMilliseconds(),
  );
  return atZone(asUtc, zone);
}

/** The instant at which the zone's clock shows the wall time given as UTC fields. */
function atZone(asUtc: number, zone: string): Date {
  // Second pass corrects the offset when the first guess lands across a DST change.
  const guess = asUtc - zoneOffset(new Date(asUtc), zone) * 60_000;
  return new Date(asUtc - zoneOffset(new Date(guess), zone) * 60_000);
}

/** `yyyy-MM-dd` + `HH:mm` typed by staff, read as branch time. */
export function branchInstant(day: string, time: string, tz?: string | null): Date {
  const local = `${day}T${time.length === 5 ? `${time}:00` : time}`;
  const zone = safeZone(tz);
  // Read as UTC fields, not as a device-local Date: the device clock skips an
  // hour on its own daylight-saving day and would move the typed time.
  const asUtc = Date.parse(`${local}Z`);
  return zone && !Number.isNaN(asUtc) ? atZone(asUtc, zone) : new Date(local);
}

/** The zone to use for a record: its branch, else the selected branch, else the first. */
export function locationZone(
  locations: ReadonlyArray<{ id?: string; timezone?: string | null }> | null | undefined,
  locationId?: string | null,
  activeLocationId?: string | null,
): string | undefined {
  const list = locations ?? [];
  const found =
    list.find((l) => l.id === locationId) ?? list.find((l) => l.id === activeLocationId) ?? list[0];
  return safeZone(found?.timezone);
}

/** True when the instant falls on a later calendar day than now, at the branch. */
export function isLaterBranchDay(
  date: Date | string | number,
  tz?: string | null,
  now: number = Date.now(),
): boolean {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return day(toBranchWall(date, tz)) > day(toBranchWall(now, tz));
}

/** The instants that cover one calendar day at every one of these branches. */
export function daySpan(day: Date, zones: ReadonlyArray<string | null | undefined>): { start: Date; end: Date } {
  const first = new Date(day);
  first.setHours(0, 0, 0, 0);
  const last = new Date(day);
  last.setHours(23, 59, 59, 999);
  const all = zones.length ? zones : [undefined];
  return {
    start: new Date(Math.min(...all.map((tz) => fromBranchWall(first, tz).getTime()))),
    end: new Date(Math.max(...all.map((tz) => fromBranchWall(last, tz).getTime()))),
  };
}

/** Does this instant fall on `day` by the branch calendar? */
export function onWallDay(value: Date | string | null | undefined, day: Date, tz?: string | null): boolean {
  if (!value) return false;
  return toBranchWall(value, tz).toDateString() === day.toDateString();
}

/** Short timezone label for a branch (e.g. "SAST", "EST", "UTC+2"), or null. */
export function formatZoneShort(tz?: string | null, at: Date | string | number = Date.now()): string | null {
  const zone = safeZone(tz);
  if (!zone) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      timeZoneName: 'short',
    }).formatToParts(new Date(at));
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? null;
  } catch {
    return null;
  }
}

/** True when the branch clock differs from this device's local timezone. */
export function isDifferentFromBrowserZone(
  tz?: string | null,
  at: Date | string | number = Date.now(),
): boolean {
  const zone = safeZone(tz);
  if (!zone) return false;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return false;
  return zoneOffset(d, zone) !== -d.getTimezoneOffset();
}

/** The branch's own weekday (0 is Sunday) and minutes since midnight. */
export function branchClock(tz?: string | null, at = new Date()) {
  const wall = toBranchWall(at, tz);
  return { day: wall.getDay(), minutes: wall.getHours() * 60 + wall.getMinutes() };
}
