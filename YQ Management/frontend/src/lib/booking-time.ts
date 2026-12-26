import { addMonths, format } from 'date-fns';
import { closedDatesOf, workingRangesForDay } from '../components/calendar/calendar-logic.ts';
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

/** What to tell staff about a time they typed. They may still book it. */
export function bookingWarnings({
  start,
  minutes,
  branch,
  now = new Date(),
}: {
  start: Date;
  minutes: number;
  branch?: Branch | null;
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
      `${name} is open ${hours.map(([open, close]) => `${clock(open)} to ${clock(close)}`).join(' and ')} on ${format(wall, 'EEEE')}s.`,
    );
  }
  return out;
}
