import { OFFICE_WEEK, openRanges, readWeek, type OpenRange } from '@yq/shared';

interface Hours {
  businessHours?: unknown;
  exceptionDates?: unknown;
}

export interface ServiceDay {
  useLocationHours?: boolean | null;
  businessHoursOverride?: unknown;
  exceptionDatesOverride?: unknown;
  expectedDuration?: number | null;
  bufferDuration?: number | null;
  concurrentSlots?: number | null;
}

const isClosed = (dates: unknown, day: string) =>
  Array.isArray(dates) && dates.some((d) => (typeof d === 'string' ? d : d?.date) === day);

/** When a service is open on a day (yyyy-MM-dd): its own hours, or the branch's. Empty when closed. */
export function openRangesOn(service: ServiceDay, location: Hours | null | undefined, day: string): OpenRange[] {
  const own = service.useLocationHours === false;
  if (isClosed(own ? service.exceptionDatesOverride : location?.exceptionDates, day)) return [];
  const week = readWeek(own ? service.businessHoursOverride : location?.businessHours) ?? OFFICE_WEEK;
  return openRanges(week, new Date(`${day}T12:00:00Z`).getUTCDay());
}

/** How many customers can be booked on a day. 0 when the service is closed. */
export function placesOn(service: ServiceDay, location: Hours | null | undefined, day: string): number {
  const each = (service.expectedDuration || 30) + (service.bufferDuration || 0);
  const rounds = openRangesOn(service, location, day).reduce(
    // The clean-up after the last customer may run past closing time.
    (sum, r) => sum + Math.floor((r.to - r.from + (service.bufferDuration || 0)) / each),
    0,
  );
  return rounds * Math.max(1, service.concurrentSlots || 1);
}
