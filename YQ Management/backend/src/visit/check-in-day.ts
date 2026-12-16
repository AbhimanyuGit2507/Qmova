import { BadRequestException } from '@nestjs/common';

/** A booking for a later day cannot be checked in today, by the branch calendar. */
export function assertCheckInDay(
  scheduledTime: Date | string,
  timezone?: string | null,
): void {
  const day = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'UTC' }).format(d);
  if (day(new Date(scheduledTime)) > day(new Date())) {
    throw new BadRequestException(
      'This booking is for a later day. Check in on the day of the visit.',
    );
  }
}
