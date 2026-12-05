import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  AppointmentCreatedEvent,
  AppointmentDeletedEvent,
  AppointmentUpdatedEvent,
  DomainEvents,
} from '../../../events/domain-events';
import {
  GOOGLE_CALENDAR_CLIENT_FACTORY,
  GoogleCalendarClient,
  googleErrorStatus,
} from './google-calendar.client';
import type { GoogleCalendarClientFactory } from './google-calendar.client';
import {
  GOOGLE_CALENDAR_QUEUE,
  GOOGLE_JOB_OPTS,
  OUTBOUND_JOB,
  OutboundJobData,
} from './google-calendar.constants';
import {
  appointmentToEvent,
  eventIdForAppointment,
  shouldRemoveFromCalendar,
} from './google-calendar.mapper';

/**
 * Appointment -> Google Calendar push.
 *
 * The booking path only emits appointment domain events (fire and forget);
 * this service turns them into a queued job. The job re-reads the appointment
 * when it runs and converges Google to the current state, so it is idempotent
 * and safe to retry or run twice.
 */
@Injectable()
export class GoogleCalendarOutboundService {
  private readonly logger = new Logger(GoogleCalendarOutboundService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(GOOGLE_CALENDAR_CLIENT_FACTORY)
    private readonly clients: GoogleCalendarClientFactory,
    @InjectQueue(GOOGLE_CALENDAR_QUEUE) private readonly queue: Queue,
  ) {}

  @OnEvent(DomainEvents.AppointmentCreated)
  onCreated(e: AppointmentCreatedEvent) {
    return this.enqueue('created', e);
  }

  @OnEvent(DomainEvents.AppointmentUpdated)
  onUpdated(e: AppointmentUpdatedEvent) {
    return this.enqueue('updated', e);
  }

  @OnEvent(DomainEvents.AppointmentDeleted)
  onDeleted(e: AppointmentDeletedEvent) {
    return this.enqueue('deleted', e);
  }

  /** Listener entry point: only queues work, never calls Google inline, never throws. */
  async enqueue(
    type: OutboundJobData['type'],
    event: {
      tenantId: string;
      appointmentId: string;
      locationId: string | null;
      googleEventId?: string | null;
      googleEventCalendarId?: string | null;
    },
  ): Promise<void> {
    try {
      if (!event.locationId) return;
      const data: OutboundJobData = {
        type,
        tenantId: event.tenantId,
        appointmentId: event.appointmentId,
        locationId: event.locationId,
        googleEventId: event.googleEventId ?? null,
        googleEventCalendarId: event.googleEventCalendarId ?? null,
      };
      await this.queue.add(OUTBOUND_JOB, data, GOOGLE_JOB_OPTS);
    } catch (err) {
      this.logger.error(
        `Calendar enqueue failed for ${type} ${event.appointmentId}: ${
          err instanceof Error ? err.message : err
        }`,
      );
    }
  }

  /** Job body. Throws on failure so BullMQ retries. */
  async process(data: OutboundJobData): Promise<void> {
    const appt = await this.prisma.appointment.findUnique({
      where: { id: data.appointmentId },
      include: { customer: true, service: true, staff: true, location: true },
    });

    if (appt && appt.tenantId !== data.tenantId) return; // defensive

    const locationId = appt?.locationId ?? data.locationId;
    if (!locationId) return;
    const location =
      appt?.location ??
      (await this.prisma.location.findUnique({ where: { id: locationId } }));
    if (!location?.googleIntegrationId) return; // calendar not connected

    const targetCalendar = location.googleCalendarId || 'primary';
    const client = await this.clients.forIntegration(
      location.googleIntegrationId,
    );

    if (!appt) {
      await this.removeEvent(client, {
        eventId:
          data.googleEventId ?? eventIdForAppointment(data.appointmentId),
        calendarId: data.googleEventCalendarId || targetCalendar,
      });
      return;
    }

    const linkedEventId = appt.googleEventId ?? null;
    const linkedCalendar = appt.googleEventCalendarId ?? null;

    if (shouldRemoveFromCalendar(appt.status)) {
      if (linkedEventId) {
        await this.removeEvent(client, {
          eventId: linkedEventId,
          calendarId: linkedCalendar || targetCalendar,
        });
        await this.prisma.appointment.updateMany({
          where: { id: appt.id },
          data: { googleEventId: null, googleEventCalendarId: null },
        });
      }
      return;
    }

    // The location moved to another calendar: drop the event from the old one.
    if (linkedEventId && linkedCalendar && linkedCalendar !== targetCalendar) {
      await this.removeEvent(client, {
        eventId: linkedEventId,
        calendarId: linkedCalendar,
      });
    }
    const movedCalendar = !!linkedCalendar && linkedCalendar !== targetCalendar;

    const eventId = await this.upsertEvent(client, {
      calendarId: targetCalendar,
      eventId: movedCalendar ? null : linkedEventId,
      appointment: appt,
    });

    if (eventId !== linkedEventId || linkedCalendar !== targetCalendar) {
      const { count } = await this.prisma.appointment.updateMany({
        where: { id: appt.id },
        data: { googleEventId: eventId, googleEventCalendarId: targetCalendar },
      });
      if (count === 0) {
        // Deleted while we were pushing: do not leave an orphan in Google.
        await this.removeEvent(client, {
          eventId,
          calendarId: targetCalendar,
        });
      }
    }
  }

  /** Creates or updates; returns the Google event id in use. */
  private async upsertEvent(
    client: GoogleCalendarClient,
    p: {
      calendarId: string;
      eventId: string | null;
      appointment: Parameters<typeof appointmentToEvent>[0];
    },
  ): Promise<string> {
    const body = appointmentToEvent(p.appointment);
    const deterministicId = eventIdForAppointment(p.appointment.id);

    const insertOrPatch = async (id: string) => {
      try {
        await client.insertEvent(p.calendarId, { ...body, id });
      } catch (err) {
        // 409: a previous attempt (or a since-deleted event) already owns this id.
        if (googleErrorStatus(err) !== 409) throw err;
        await client.updateEvent(p.calendarId, id, body);
      }
      return id;
    };

    if (!p.eventId) return insertOrPatch(deterministicId);

    try {
      await client.updateEvent(p.calendarId, p.eventId, body);
      return p.eventId;
    } catch (err) {
      const status = googleErrorStatus(err);
      if (status === 404 || status === 410) {
        // Linked event vanished (e.g. legacy random id): recreate under the stable id.
        return insertOrPatch(deterministicId);
      }
      throw err;
    }
  }

  /** Delete that treats "already gone" as success. */
  private async removeEvent(
    client: GoogleCalendarClient,
    p: { eventId: string; calendarId: string },
  ) {
    try {
      await client.deleteEvent(p.calendarId, p.eventId);
    } catch (err) {
      const status = googleErrorStatus(err);
      if (status === 404 || status === 410) return;
      throw err;
    }
  }
}
