import { BadRequestException } from '@nestjs/common';
import {
  OFFICE_WEEK,
  openRanges,
  readWeek,
  type OpenRange,
  type Week,
  weekProblem,
} from '@yq/shared';

/** What decides when a service is open: its own hours, or the branch's. */
export interface HoursSource {
  useLocationHours?: boolean | null;
  businessHoursOverride?: unknown;
  exceptionDatesOverride?: unknown;
  location?: {
    timezone?: string | null;
    businessHours?: unknown;
    exceptionDates?: unknown;
  } | null;
}

/** Null while nobody has set hours. */
export const hoursOf = (service: HoursSource): Week | null =>
  readWeek(
    service.useLocationHours === false
      ? service.businessHoursOverride
      : service.location?.businessHours,
  );

/** Holidays and other closed days, as yyyy-MM-dd. */
export function closedDates(service: HoursSource): string[] {
  return datesIn(
    service.useLocationHours === false
      ? service.exceptionDatesOverride
      : service.location?.exceptionDates,
  );
}

export const datesIn = (saved: unknown): string[] =>
  Array.isArray(saved)
    ? saved.flatMap((d: string | { date?: string } | null) =>
        typeof d === 'string' ? [d] : d?.date ? [d.date] : [],
      )
    : [];

/** The hours a service can be booked on one date. */
export const openOn = (
  service: HoursSource,
  date: string,
  day: Date,
): OpenRange[] =>
  closedDates(service).includes(date)
    ? []
    : openRanges(hoursOf(service) ?? OFFICE_WEEK, day.getDay());

/** The hours one person works on a date. Without a schedule: always. */
export function worksOn(
  person: { weeklySchedule?: unknown; exceptionDates?: unknown },
  date: string,
  day: Date,
): OpenRange[] {
  if (datesIn(person.exceptionDates).includes(date)) return [];
  const week = readWeek(person.weeklySchedule);
  return week ? openRanges(week, day.getDay()) : [{ from: 0, to: 2880 }];
}

/** Refuses hours that no screen could read back. */
export function checkHours(saved: unknown): void {
  const problem = weekProblem(saved);
  if (problem) throw new BadRequestException(problem);
}
