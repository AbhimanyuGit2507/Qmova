import { fromZonedTime, toZonedTime } from 'date-fns-tz';

export interface RangeQuery {
  timeframe?: string;
  startDate?: string;
  endDate?: string;
}

const isZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/**
 * Whole days on the clock of `tz`: a period somebody picked, or "today", the
 * last 7 or 30 days, or the last 12 months. Nothing for "all" or unknown words.
 */
export function dayRange(
  { timeframe, startDate, endDate }: RangeQuery,
  tz?: string | null,
  now = new Date(),
): { start?: Date; end?: Date } {
  const zone = tz && isZone(tz) ? tz : 'UTC';
  const edge = (at: Date, last: boolean, move?: (d: Date) => void) => {
    const wall = toZonedTime(at, zone);
    move?.(wall);
    if (last) wall.setHours(23, 59, 59, 999);
    else wall.setHours(0, 0, 0, 0);
    return fromZonedTime(wall, zone);
  };

  if (startDate) {
    const from = new Date(startDate);
    const to = new Date(endDate || startDate);
    if (Number.isNaN(+from) || Number.isNaN(+to)) return {};
    return { start: edge(from, false), end: edge(to, true) };
  }
  const back = (days: number) =>
    edge(now, false, (d) => d.setDate(d.getDate() - days));
  switch (timeframe) {
    case 'today':
      return { start: back(0), end: edge(now, true) };
    case '7d':
    case 'week':
      return { start: back(6) };
    case '30d':
    case 'month':
      return { start: back(29) };
    case 'year':
    case '1y':
      return {
        start: edge(now, false, (d) => d.setMonth(d.getMonth() - 11, 1)),
      };
    default:
      return {};
  }
}
