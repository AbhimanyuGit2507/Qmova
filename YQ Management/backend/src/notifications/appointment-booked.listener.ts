import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationOrchestratorService } from './notification-orchestrator.service';
import { AppointmentCreatedEvent, DomainEvents } from '../events/domain-events';

/** Sends the 3-layer booking notification (push, email with .ics, WhatsApp). */
@Injectable()
export class AppointmentBookedListener {
  private readonly logger = new Logger(AppointmentBookedListener.name);

  constructor(private readonly orchestrator: NotificationOrchestratorService) {}

  @OnEvent(DomainEvents.AppointmentCreated)
  async onCreated(e: AppointmentCreatedEvent): Promise<void> {
    if (e.suppressNotification) return;
    const appointment: any = e.appointment;
    try {
      await this.orchestrator.dispatch(
        e.tenantId,
        'APPOINTMENT_BOOKED',
        {
          id: appointment.id,
          displayId: appointment.id.slice(0, 8).toUpperCase(),
          customerName: appointment.customer?.name || undefined,
          customerPhone: appointment.customer?.phone || undefined,
          customerEmail: appointment.customer?.email || undefined,
          serviceName: appointment.service?.name,
          staffName: appointment.staff?.name,
          locationName: appointment.location?.name,
          locationId: appointment.locationId,
          locationAddress: appointment.location?.address,
          locationTimezone: appointment.location?.timezone || undefined,
          scheduledTime: appointment.scheduledStart,
        },
        {
          title: `Appointment Confirmed: ${appointment.service?.name}`,
          message: `Your appointment is confirmed for ${new Intl.DateTimeFormat(
            'en-US',
            {
              dateStyle: 'medium',
              timeStyle: 'short',
              ...(appointment.location?.timezone
                ? {
                    timeZone: appointment.location.timezone,
                    timeZoneName: 'short' as const,
                  }
                : {}),
            },
          ).format(new Date(appointment.scheduledStart))}`,
        },
      );
    } catch (err) {
      this.logger.error(
        `Failed to dispatch appointment notification: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
