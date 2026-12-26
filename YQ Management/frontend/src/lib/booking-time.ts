import { addMonths, format } from 'date-fns';
import { closedDatesOf, personRangesForDay, workingRangesForDay } from '../components/calendar/calendar-logic.ts';
import { toBranchWall } from './branch-time.ts';

export type CalendarView = 'day' | 'week' | 'month';

const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** The first and last day on screen. A month is drawn as six whole weeks. */
export function viewRange(date: Date, view: CalendarView): [Date, Date] {
  const day = startOf(date);
  if (view === 'day') return [day, day];
  const from = view === 'week' ? day : new Date(day.getFullYear(), day.getMonth(), 1);
  const first = plusDays(from, -from.getDay());
  return [first, plusDays(first, view === 'week' ? 6 : 41)];
}

/** One day, week or month on or back. 31 January steps to the end of February. */
export function stepDate(date: Date, view: CalendarView, by: 1 | -1): Date {
  return view === 'month' ? addMonths(date, by) : plusDays(date, view === 'week' ? by * 7 : by);
}

/** "Wed 30 Dec, 08:35", by the branch clock. */
export function bookedText(start: string | Date, zone?: string | null): string {
  return format(toBranchWall(start, zone), 'EEE d MMM, HH:mm');
}

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

interface Branch {
  name?: string;
  timezone?: string | null;
  businessHours?: unknown;
  exceptionDates?: unknown;
}

/** The days someone on the waitlist can come, in words. */
export function waitingFor(
  entry: { windowStart?: string | null; windowEnd?: string | null },
  zone?: string | null,
): string {
  const day = (at: Date) => format(toBranchWall(at, zone), 'EEE d MMM');
  const from = entry.windowStart && day(new Date(entry.windowStart));
  // The end is midnight after the last day.
  const until = entry.windowEnd && day(new Date(new Date(entry.windowEnd).getTime() - 1));
  if (from && until) return from === until ? from : `${from} to ${until}`;
  if (from) return `${from} or later`;
  return until ? `${until} or earlier` : 'any day';
}

const hoursText = (hours: Array<[number, number]>) =>
  hours.map(([open, close]) => `${clock(open)} to ${clock(close)}`).join(' and ');

interface Person {
  name: string;
  weeklySchedule?: unknown;
  exceptionDates?: unknown;
}

/** Why this person would not be there, or null. `wall` is by the branch clock. */
export function awayText(person: Person, wall: Date, minutes: number): string | null {
  const from = wall.getHours() * 60 + wall.getMinutes();
  const hours = personRangesForDay(person, wall.getDay(), format(wall, 'yyyy-MM-dd'));
  if (!hours || hours.some(([start, end]) => from >= start && from + minutes <= end)) return null;
  if (!hours.length) return `${person.name} is off on ${format(wall, 'EEEE d MMMM')}.`;
  return `${person.name} works ${hoursText(hours)} on ${format(wall, 'EEEE')}s.`;
}

/** What to tell staff about a time they typed. They may still book it. */
export function bookingWarnings({
  start,
  minutes,
  branch,
  person,
  now = new Date(),
}: {
  start: Date;
  minutes: number;
  branch?: Branch | null;
  person?: Person | null;
  now?: Date;
}): string[] {
  if (Number.isNaN(start.getTime())) return [];
  const out: string[] = [];
  if (start.getTime() < now.getTime()) out.push('This time has already passed.');

  const wall = toBranchWall(start, branch?.timezone);
  const name = branch?.name || 'This branch';
  const from = wall.getHours() * 60 + wall.getMinutes();
  const hours = workingRangesForDay(branch?.businessHours, wall.getDay());
  const holiday = closedDatesOf(branch?.exceptionDates).includes(format(wall, 'yyyy-MM-dd'));
  if (holiday || hours?.length === 0) {
    out.push(`${name} is closed on ${format(wall, 'EEEE d MMMM')}.`);
  } else if (hours && !hours.some(([open, close]) => from >= open && from + minutes <= close)) {
    out.push(
      `${name} is open ${hoursText(hours)} on ${format(wall, 'EEEE')}s.`,
    );
  }
  const away = person && awayText(person, wall, minutes);
  if (away) out.push(away);
  return out;
}
