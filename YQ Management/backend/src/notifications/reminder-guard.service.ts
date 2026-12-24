import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type ReminderEvent =
  'APPOINTMENT_REMINDER_24H' | 'APPOINTMENT_REMINDER_2H';

export interface DueReminder {
  tenantId: string;
  /** The appointment when there is one, so its visit cannot remind again. */
  entityId: string;
  reminderType: '24h' | '2h';
  scheduledFor: Date;
  timezone?: string;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MAX_ATTEMPTS = 3;

/**
 * When each reminder may go out, as time left before the booking. The two
 * windows never overlap. Each is far wider than the 15-minute job so a missed
 * run, a restart or quiet hours delays a reminder instead of losing it.
 */
export const REMINDER_WINDOWS = {
  '24h': { earliest: 24 * HOUR + 15 * MINUTE, latest: 12 * HOUR },
  '2h': { earliest: 2 * HOUR, latest: 30 * MINUTE },
};

/** Decides if a reminder is due, and makes sure it goes out once per booking time. */
@Injectable()
export class ReminderGuardService {
  constructor(private readonly prisma: PrismaService) {}

  async findDue(
    tenantId: string,
    event: ReminderEvent,
    ticket: { id: string },
  ): Promise<DueReminder | null> {
    const booking = await this.findBooking(tenantId, ticket.id);
    if (!booking?.scheduledFor) return null;
    const reminderType = event === 'APPOINTMENT_REMINDER_24H' ? '24h' : '2h';
    const { earliest, latest } = REMINDER_WINDOWS[reminderType];
    const left = booking.scheduledFor.getTime() - Date.now();
    if (left > earliest || left <= latest) return null;
    // Booked inside the window: the confirmation was only just sent.
    if (booking.scheduledFor.getTime() - booking.createdAt.getTime() < earliest)
      return null;
    return {
      tenantId,
      entityId: booking.entityId,
      reminderType,
      scheduledFor: booking.scheduledFor,
      timezone: booking.timezone,
    };
  }

  /** Re-read so a booking moved or cancelled moments ago gets no stale reminder. */
  private async findBooking(tenantId: string, id: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { id, tenantId, currentState: { in: ['SCHEDULED', 'CREATED'] } },
      select: {
        appointmentId: true,
        scheduledTime: true,
        createdAt: true,
        location: { select: { timezone: true } },
      },
    });
    if (visit)
      return {
        entityId: visit.appointmentId || id,
        scheduledFor: visit.scheduledTime,
        createdAt: visit.createdAt,
        timezone: visit.location?.timezone || undefined,
      };
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, tenantId, status: 'SCHEDULED' },
      select: {
        scheduledStart: true,
        createdAt: true,
        location: { select: { timezone: true } },
      },
    });
    if (!appointment) return null;
    return {
      entityId: id,
      scheduledFor: appointment.scheduledStart,
      createdAt: appointment.createdAt,
      timezone: appointment.location?.timezone || undefined,
    };
  }

  /** True for exactly one caller. A reminder that reached nobody may retry. */
  async claim(due: DueReminder): Promise<boolean> {
    const { tenantId, entityId, reminderType, scheduledFor } = due;
    try {
      await this.prisma.reminderDispatch.create({
        data: { tenantId, entityId, reminderType, scheduledFor },
      });
      return true;
    } catch (err) {
      if (
        !(err instanceof Prisma.PrismaClientKnownRequestError) ||
        err.code !== 'P2002'
      )
        throw err;
    }
    const { count } = await this.prisma.reminderDispatch.updateMany({
      where: {
        entityId,
        reminderType,
        scheduledFor,
        sent: false,
        attempts: { lt: MAX_ATTEMPTS },
      },
      data: { sent: true, attempts: { increment: 1 } },
    });
    return count === 1;
  }

  async release(due: DueReminder): Promise<void> {
    const { entityId, reminderType, scheduledFor } = due;
    await this.prisma.reminderDispatch.updateMany({
      where: { entityId, reminderType, scheduledFor },
      data: { sent: false },
    });
  }

  /** Built here from the branch's own clock, never from the caller's text. */
  message(ticket: {
    customerName?: string;
    locationName?: string;
    scheduledTime?: Date;
    locationTimezone?: string;
    trackingUrl?: string;
  }): string {
    const when = new Intl.DateTimeFormat('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: ticket.locationTimezone || 'UTC',
      ...(ticket.locationTimezone ? {} : { timeZoneName: 'short' as const }),
    }).format(ticket.scheduledTime);
    const where = ticket.locationName ? ` at ${ticket.locationName}` : '';
    const link = ticket.trackingUrl
      ? `\n\nView or change your booking: ${ticket.trackingUrl}`
      : '';
    return `Hi ${ticket.customerName || 'there'}, a reminder of your booking on ${when}${where}.${link}`;
  }
}
