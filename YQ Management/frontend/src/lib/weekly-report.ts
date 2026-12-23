export interface WeekSummary {
  served: number;
  noShows: number;
  /** Minutes. Null when nothing was measured. */
  typicalWait: number | null;
  longWait: number | null;
  rating: number | null;
  ratings: number;
  busiest: { day: string; hour: number; people: number } | null;
  slowestService: { name: string; typicalWait: number } | null;
}

export interface WeeklyReport {
  from: string;
  /** The Monday after: the first moment that no longer counts. */
  to: string;
  timezone: string;
  current: WeekSummary;
  previous: WeekSummary;
}

/** "8 min less than the week before". Empty when either week was not measured. */
export function change(now: number | null, before: number | null, unit = ''): string {
  if (now === null || before === null) return '';
  const diff = Math.round((now - before) * 10) / 10;
  if (!diff) return 'Same as the week before';
  return `${Math.abs(diff)}${unit && ` ${unit}`} ${diff > 0 ? 'more' : 'less'} than the week before`;
}

const clock = (hour: number) => `${String(hour % 24).padStart(2, '0')}:00`;
export const hourRange = (hour: number) => `${clock(hour)} to ${clock(hour + 1)}`;

/** "Mon 14 Dec to Sun 20 Dec", on the business's own calendar. */
export function weekLabel({ from, to, timezone }: Pick<WeeklyReport, 'from' | 'to' | 'timezone'>): string {
  const day = (at: number) =>
    new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: timezone })
      .format(at)
      .replace(',', '');
  return `${day(Date.parse(from))} to ${day(Date.parse(to) - 1)}`;
}
