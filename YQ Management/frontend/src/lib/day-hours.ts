import { clockMinutes, type OpenBlock } from '@yq/shared';

const DAY = 24 * 60;

/** One day the way people say it: open from, open until, with breaks. */
export interface DayHours {
  open: string;
  close: string;
  breaks: OpenBlock[];
}

export const USUAL_DAY: DayHours = { open: '09:00', close: '17:00', breaks: [] };

const minutes = (time: string) => clockMinutes(time) ?? 0;
const clock = (m: number) =>
  `${String(Math.floor((m % DAY) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** True when closing time is on the next day, such as 18:00 to 02:00. */
export const closesNextDay = (d: Pick<DayHours, 'open' | 'close'>) => minutes(d.close) <= minutes(d.open);

/** Null when closed. */
export function readDay(blocks: OpenBlock[]): DayHours | null {
  if (!blocks.length) return null;
  return {
    open: blocks[0].start,
    close: blocks[blocks.length - 1].end,
    breaks: blocks.slice(1).map((b, i) => ({ start: blocks[i].end, end: b.start })),
  };
}

/** The open blocks of a day, with overlapping breaks joined and breaks outside the day left out. */
export function openBlocks({ open, close, breaks }: DayHours): OpenBlock[] {
  const from = minutes(open);
  const overnight = closesNextDay({ open, close });
  const to = minutes(close) + (overnight ? DAY : 0);
  const at = (time: string) => minutes(time) + (overnight && minutes(time) < from ? DAY : 0);
  const pauses = breaks
    .map((b) => ({ from: Math.max(from, at(b.start)), to: Math.min(to, at(b.end)) }))
    .filter((b) => b.from < b.to)
    .sort((a, b) => a.from - b.from);

  const out: OpenBlock[] = [];
  let cursor = from;
  for (const pause of pauses) {
    if (pause.from > cursor) out.push({ start: clock(cursor), end: clock(pause.from) });
    cursor = Math.max(cursor, pause.to);
  }
  if (cursor < to) out.push({ start: clock(cursor), end: clock(to) });
  return out;
}

/** Lunch when it fits, else half an hour in the middle. Null when the day is too short. */
export function suggestBreak(day: DayHours): OpenBlock | null {
  const from = minutes(day.open);
  const to = minutes(day.close) + (closesNextDay(day) ? DAY : 0);
  const free = (a: number, b: number) =>
    a > from && b < to && !day.breaks.some((x) => minutes(x.start) < b && minutes(x.end) > a);
  const middle = Math.floor((from + to) / 60) * 30;
  for (const [a, b] of [[12 * 60, 13 * 60], [middle, middle + 30], [middle - 90, middle - 60], [middle + 90, middle + 120]]) {
    if (free(a, b)) return { start: clock(a), end: clock(b) };
  }
  return null;
}
