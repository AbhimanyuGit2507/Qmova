import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappService } from './whatsapp.service';
import {
  AppointmentStatusChangedEvent,
  DomainEvents,
  VisitCheckedInEvent,
} from '../events/domain-events';
import { resolveTenantPortalBaseUrl } from '@yq/shared';

const formatDate = (d: Date, timeZone?: string | null) => {
  const opts: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...(timeZone ? { timeZone, timeZoneName: 'short' as const } : {}),
  };
  try {
    return new Intl.DateTimeFormat('en-US', opts).format(new Date(d));
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(d));
  }
};

export function buildAppointmentStatusMessage(
  e: AppointmentStatusChangedEvent,
): string {
  const name = e.customerName;
  const date = formatDate(e.scheduledStart, e.locationTimezone);
  const at = e.locationName ? ` at ${e.locationName}` : '';
  switch (e.change) {
    case 'REJECTED':
      return `Hello ${name}, unfortunately your appointment requested for ${date} has been declined. Reason: ${e.reason}. Please contact us if you have any questions.`;
    case 'APPROVED':
      return `Hello ${name}, your appointment requested for ${date} has been accepted and is now scheduled. See you soon!`;
    case 'RESCHEDULED':
      return `Hello ${name}, your appointment${at} has been rescheduled to ${date}. Please arrive a few minutes early.`;
    case 'CHECKED_IN': {
      return `Hello ${name}, you have been successfully checked in${at}. We will be with you shortly.`;
    }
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
  CHECKED_IN: 'CHECKED_IN',
};

/**
 * Customer WhatsApp messages triggered by other modules' domain events, so
 * those modules do not import WhatsappModule. Every handler swallows and logs
 * its own failures.
 */
@Injectable()
export class WhatsappEventsListener {
  private readonly logger = new Logger(WhatsappEventsListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
  ) {}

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
            date_time: formatDate(e.scheduledStart, e.locationTimezone),
          },
        },
      );
    } catch (err) {
      this.logger.warn(
        `Failed to send ${e.change} appointment WhatsApp: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  /** Receptionist scan flow: confirm arrival with queue position and wait estimate. */
  @OnEvent(DomainEvents.VisitCheckedIn)
  async onVisitCheckedIn(e: VisitCheckedInEvent): Promise<void> {
    try {
      const visit = await this.prisma.visit.findUnique({
        where: { id: e.visitId },
        include: {
          customer: { select: { name: true, phone: true } },
          service: {
            select: {
              name: true,
              expectedDuration: true,
              emaExpectedDuration: true,
            },
          },
          location: { select: { name: true } },
          tenant: {
            select: {
              name: true,
              subdomain: true,
              customPortalDomain: true,
              customPortalDomainStatus: true,
            },
          },
        },
      });
      const phone = visit?.customer?.phone;
      if (!visit || !phone) return;
      const waitingAhead = await this.prisma.visit.count({
        where: {
          queueId: visit.queueId,
          currentState: { in: ['WAITING', 'CHECKED_IN'] },
          createdAt: { lt: visit.createdAt },
        },
      });
      const position = waitingAhead + 1;
      const ewt = Math.ceil(
        waitingAhead *
          (visit.service?.emaExpectedDuration ||
            visit.service?.expectedDuration ||
            5),
      );
      const base = resolveTenantPortalBaseUrl(
        visit.tenant,
        process.env.DOMAIN_BASE ||
          process.env.NEXT_PUBLIC_DOMAIN_BASE ||
          'qmova.yqbuddy.com',
      );
      const statusUrl = `${base}/customer/status/${visit.accessToken}`;
      const msg =
        `✅ Reception confirmed your arrival at *${visit.location?.name || visit.tenant?.name}*!\n\n` +
        `📋 Booking: *${visit.service?.name}*\n` +
        `🔢 Your position: *#${position}*\n` +
        (ewt > 0 ? `⏱ Estimated wait: *${ewt} mins*\n\n` : '\n') +
        `Track live: ${statusUrl}`;
      await this.whatsapp.sendToTenant(e.tenantId, phone, msg, {
        eventType: 'WALK_IN_CHECKIN',
        templateParameters: {
          customer_name: visit.customer?.name || undefined,
          ticket: visit.displayId || undefined,
          link: statusUrl,
        },
      });
    } catch (err) {
      this.logger.warn(
        `WhatsApp receptionist check-in notification failed: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
