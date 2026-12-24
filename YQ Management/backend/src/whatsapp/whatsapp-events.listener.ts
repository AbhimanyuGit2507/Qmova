import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { WhatsappService } from './whatsapp.service';
import { branchMoment } from '../utils/branch-time';
import {
  AppointmentStatusChangedEvent,
  DomainEvents,
} from '../events/domain-events';

export function buildAppointmentStatusMessage(
  e: AppointmentStatusChangedEvent,
): string {
  const name = e.customerName;
  const date = branchMoment(e.scheduledStart, e.locationTimezone);
  const at = e.locationName ? ` at ${e.locationName}` : '';
  switch (e.change) {
    case 'REJECTED':
      return `Hello ${name}, unfortunately your appointment requested for ${date} has been declined. Reason: ${e.reason}. Please contact us if you have any questions.`;
    case 'APPROVED':
      return `Hello ${name}, your appointment requested for ${date} has been accepted and is now scheduled. See you soon!`;
    case 'RESCHEDULED':
      return `Hello ${name}, your appointment${at} has been rescheduled to ${date}. Please arrive a few minutes early.`;
    case 'CANCELLED': {
      const refund = e.refundApplicable ? ' A refund is being processed.' : '';
      return `Hello ${name}, your appointment scheduled for ${date} has been cancelled. Reason: ${e.reason}.${refund} Please contact us if you have any questions.`;
    }
  }
}

/** Which approved template carries each change outside the 24-hour window. */
const STATUS_EVENTS: Record<AppointmentStatusChangedEvent['change'], string> = {
  APPROVED: 'APPOINTMENT_BOOKED',
  RESCHEDULED: 'APPOINTMENT_RESCHEDULED',
  REJECTED: 'VISIT_CANCELLED',
  CANCELLED: 'VISIT_CANCELLED',
};

/**
 * Customer WhatsApp messages triggered by other modules' domain events, so
 * those modules do not import WhatsappModule. Every handler swallows and logs
 * its own failures.
 */
@Injectable()
export class WhatsappEventsListener {
  private readonly logger = new Logger(WhatsappEventsListener.name);

  constructor(private readonly whatsapp: WhatsappService) {}

  @OnEvent(DomainEvents.AppointmentStatusChanged)
  async onAppointmentStatusChanged(
    e: AppointmentStatusChangedEvent,
  ): Promise<void> {
    if (!e.customerPhone) return;
    try {
      await this.whatsapp.sendToTenant(
        e.tenantId,
        e.customerPhone,
        buildAppointmentStatusMessage(e),
        {
          eventType: STATUS_EVENTS[e.change],
          templateParameters: {
            customer_name: e.customerName,
            location: e.locationName || undefined,
            date_time: branchMoment(e.scheduledStart, e.locationTimezone),
          },
        },
      );
    } catch (err) {
      this.logger.warn(
        `Failed to send ${e.change} appointment WhatsApp: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
