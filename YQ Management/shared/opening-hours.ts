/**
 * Opening hours, read the same way everywhere: the booking page, the line,
 * the assistant, the settings pages and each person's working hours.
 *
 * Minutes count from midnight of the day a block starts on. A block that ends
 * after midnight ("18:00" to "02:00") simply runs on past 1440.
 */

export const WEEK_DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export type OpenBlock = { start: string; end: string };
export type Week = Record<WeekDay, OpenBlock[]>;

export interface OpenRange {
  from: number;
  to: number;
}

const DAY = 24 * 60;

export function clockMinutes(value: unknown): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(typeof value === 'string' ? value : '');
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes <= DAY ? minutes : null;
}

const blocksIn = (value: unknown): OpenBlock[] => {
  const list = Array.isArray(value) ? value : [value];
  return list
    .filter((b) => b && typeof b === 'object' && !b.closed && !b.isClosed && b.enabled !== false)
    .map((b) => ({ start: b.start ?? b.startTime ?? b.open, end: b.end ?? b.endTime ?? b.close }))
    .filter((b) => clockMinutes(b.start) !== null && clockMinutes(b.end) !== null);
};

const sameHours = (days: WeekDay[], blocks: OpenBlock[]): Partial<Week> =>
  Object.fromEntries(days.map((d) => [d, blocks]));

const week = (...parts: Partial<Week>[]): Week =>
  Object.assign(Object.fromEntries(WEEK_DAYS.map((d) => [d, []])), ...parts) as Week;

/**
 * Hours as saved, in any of the shapes older screens wrote: a list of blocks
 * per day, one block per day, or a list of days. Null when nothing was set.
 */
export function readWeek(saved: unknown): Week | null {
  if (!saved || typeof saved !== 'object') return null;
  const byDay: [string, unknown][] = Array.isArray(saved)
    ? saved.filter((s) => s?.day).map((s) => [String(s.day), s])
    : Object.entries(saved);
  if (byDay.length === 0) return null;
  const out = week();
  for (const [name, value] of byDay) {
    const day = name.toLowerCase() as WeekDay;
    if (day in out) out[day] = [...out[day], ...blocksIn(value)];
  }
  return out;
}

const MON_FRI: WeekDay[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

/** Used for bookings while a business has not set its hours. */
export const OFFICE_WEEK: Week = week(sameHours(MON_FRI, [{ start: '09:00', end: '17:00' }]));

/** What sign-up suggests for a kind of business. The owner checks it there. */
export function suggestedWeek(industryId?: string | null): Week {
  switch (industryId) {
    case 'healthcare':
      return week(
        sameHours(MON_FRI, [{ start: '08:00', end: '17:00' }]),
        sameHours(['saturday'], [{ start: '08:00', end: '13:00' }]),
      );
    case 'repair':
      return week(
        sameHours(MON_FRI, [{ start: '07:30', end: '17:00' }]),
        sameHours(['saturday'], [{ start: '08:00', end: '13:00' }]),
      );
    case 'salon':
      return week(sameHours([...MON_FRI, 'saturday'], [{ start: '09:00', end: '18:00' }]));
    case 'retail':
      return week(
        sameHours([...MON_FRI, 'saturday'], [{ start: '09:00', end: '18:00' }]),
        sameHours(['sunday'], [{ start: '09:00', end: '14:00' }]),
      );
    case 'restaurant':
    case 'events':
      return week(sameHours([...WEEK_DAYS], [{ start: '10:00', end: '22:00' }]));
    case 'banking':
      return week(
        sameHours(MON_FRI, [{ start: '09:00', end: '15:30' }]),
        sameHours(['saturday'], [{ start: '08:30', end: '11:00' }]),
      );
    default:
      return OFFICE_WEEK;
  }
}

/** A block that follows a later one and starts before this is still that night. */
const NIGHT_ENDS = 6 * 60;

/** The open blocks of one day, in order. Past midnight they run on after 1440. */
export function dayRanges(hours: Week, day: number): OpenRange[] {
  let before = -1;
  return hours[WEEK_DAYS[day]]
    .map((b) => {
      const start = clockMinutes(b.start) as number;
      const end = clockMinutes(b.end) as number;
      const shift = start < before && start < NIGHT_ENDS ? DAY : 0;
      before = start;
      // The time field of a browser stops at 23:59, which people use for midnight.
      const to = end === DAY - 1 ? DAY : end;
      return { from: start + shift, to: to + shift + (to <= start ? DAY : 0) };
    })
    .sort((x, y) => x.from - y.from);
}

/** Everything open on one calendar day, last night's late hours included. */
export function openRanges(hours: Week, day: number): OpenRange[] {
  const late = dayRanges(hours, (day + 6) % 7)
    .filter((r) => r.to > DAY)
    .map((r) => ({ from: Math.max(0, r.from - DAY), to: r.to - DAY }));
  return [...late, ...dayRanges(hours, day).filter((r) => r.from < DAY)];
}

export const isOpenAt = (hours: Week, day: number, minutes: number): boolean =>
  openRanges(hours, day).some((r) => minutes >= r.from && minutes < r.to);

/**
 * What is left of today: the open minutes, and the minute of the day it closes.
 * Breaks are not counted, and before opening the whole day is left. Nothing is
 * left once it has closed for the day.
 */
export function restOfDay(hours: Week, day: number, minutes: number): { left: number; closes: number | null } {
  const lastNight = dayRanges(hours, (day + 6) % 7).find((r) => r.from - DAY <= minutes && r.to - DAY > minutes);
  // After midnight in a bar that shuts at two: tonight is another day.
  const ranges = lastNight
    ? [{ from: 0, to: lastNight.to - DAY }]
    : openRanges(hours, day).filter((r) => r.to > minutes);
  return {
    left: ranges.reduce((sum, r) => sum + r.to - Math.max(r.from, minutes), 0),
    closes: ranges.length ? Math.max(...ranges.map((r) => r.to)) % DAY : null,
  };
}

export const isOpenDay = (hours: Week, day: number): boolean => hours[WEEK_DAYS[day]].length > 0;

/** Hours in both weeks, for a person who works inside the branch's hours. */
export function overlap(a: OpenRange[], b: OpenRange[]): OpenRange[] {
  return a.flatMap((x) =>
    b
      .map((y) => ({ from: Math.max(x.from, y.from), to: Math.min(x.to, y.to) }))
      .filter((r) => r.to > r.from),
  );
}

/** What is wrong with hours someone wants to save, in words for them. */
export function weekProblem(saved: unknown): string | null {
  if (saved === null || saved === undefined) return null;
  if (typeof saved !== 'object') return 'These opening hours could not be read.';
  const entries: [string, unknown][] = Object.entries(saved);
  for (const [name, value] of entries) {
    if (!WEEK_DAYS.includes(name.toLowerCase() as WeekDay)) return `"${name.slice(0, 20)}" is not a day of the week.`;
    const list = (Array.isArray(value) ? value : [value]).filter((b) => b && !b.closed && !b.isClosed);
    if (list.length > 12) return 'Please use fewer breaks in one day.';
    if (blocksIn(list).length !== list.length) return `Check the times on ${name.toLowerCase()}. Use 09:00 or 17:30.`;
  }
  return null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** South African public holidays. One that falls on a Sunday also gives the Monday off. */
export function southAfricanHolidays(year: number): { date: string; name: string }[] {
  // Easter Sunday (Gregorian calendar).
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = Date.UTC(year, 2, 22 + h + l - 7 * m);

  const fixed: [number, number, string][] = [
    [1, 1, "New Year's Day"],
    [3, 21, 'Human Rights Day'],
    [4, 27, 'Freedom Day'],
    [5, 1, "Workers' Day"],
    [6, 16, 'Youth Day'],
    [8, 9, "National Women's Day"],
    [9, 24, 'Heritage Day'],
    [12, 16, 'Day of Reconciliation'],
    [12, 25, 'Christmas Day'],
    [12, 26, 'Day of Goodwill'],
  ];
  const days = fixed.map(([month, day, name]) => ({ at: Date.UTC(year, month - 1, day), name }));
  const monday = days
    .filter((d) => new Date(d.at).getUTCDay() === 0)
    .map((d) => ({ at: d.at + DAY * 60_000, name: `${d.name} (Monday off)` }))
    .filter((d) => !days.some((x) => x.at === d.at));
  return [
    ...days,
    ...monday,
    { at: easter - 2 * DAY * 60_000, name: 'Good Friday' },
    { at: easter + DAY * 60_000, name: 'Family Day' },
  ]
    .sort((x, y) => x.at - y.at)
    .map((d) => ({ date: iso(new Date(d.at)), name: d.name }));
}
