import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { portalUrl, ticketUrl } from '../utils/portal-url';
import {
  AppointmentCreatedEvent,
  AppointmentStatusChangedEvent,
  DomainEvents,
} from '../events/domain-events';
import {
  NotificationOrchestratorService,
  type DispatchPayload,
  type DispatchTicketContext,
  type NotificationEventType,
} from './notification-orchestrator.service';

const WHO_AND_WHERE = {
  tenantId: true,
  customer: { select: { name: true, phone: true, email: true } },
  service: { select: { name: true } },
  staff: { select: { name: true } },
  location: { select: { name: true, address: true, timezone: true } },
  tenant: {
    select: {
      subdomain: true,
      customPortalDomain: true,
      customPortalDomainStatus: true,
    },
  },
} as const;

/** Tells a customer about a booking that has no visit of its own, or that changed. */
@Injectable()
export class BookingMessagesListener {
  private readonly logger = new Logger(BookingMessagesListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly orchestrator: NotificationOrchestratorService,
  ) {}

  @OnEvent(DomainEvents.AppointmentCreated)
  async onCreated(e: AppointmentCreatedEvent): Promise<void> {
    if (e.suppressNotification) return;
    const { status } = e.appointment;
    if (status === 'PENDING_APPROVAL')
      return this.tell(
        { appointmentId: e.appointmentId },
        'APPOINTMENT_BOOKED',
        {
          title: 'We have your request',
          message:
            'Hi {{customerName}}, we have your request for *{{serviceName}}* at {{placeName}} on *{{dateTime}}*. We will let you know soon if this time works.',
          onlyThisWording: true,
        },
      );
    if (['SCHEDULED', 'CONFIRMED'].includes(status))
      await this.tell({ appointmentId: e.appointmentId }, 'APPOINTMENT_BOOKED');
  }

  @OnEvent(DomainEvents.AppointmentStatusChanged)
  async onStatusChanged(e: AppointmentStatusChangedEvent): Promise<void> {
    switch (e.change) {
      case 'APPROVED':
        return this.tell(e.booking, 'APPOINTMENT_BOOKED');
      case 'RESCHEDULED':
        return this.tell(e.booking, 'APPOINTMENT_RESCHEDULED');
      case 'REJECTED':
        return this.tell(e.booking, 'VISIT_CANCELLED', {
          title: 'We cannot take your booking',
          message:
            'Hi {{customerName}}, sorry, we cannot take your booking for *{{serviceName}}* on *{{dateTime}}*. Please choose another time.',
          onlyThisWording: true,
          note: e.reason && `Reason: ${e.reason}`,
        });
      case 'CANCELLED':
        return this.tell(e.booking, 'VISIT_CANCELLED', {
          note: [
            // "Cancelled by staff" says nothing new.
            e.reason &&
              !/^cancelled by /i.test(e.reason) &&
              `Reason: ${e.reason}`,
            e.refundApplicable && 'Your payment will be refunded.',
          ]
            .filter(Boolean)
            .join('\n'),
        });
    }
  }

  private async tell(
    booking: AppointmentStatusChangedEvent['booking'],
    event: NotificationEventType,
    payload: DispatchPayload = {},
  ): Promise<void> {
    try {
      const found = await this.find(booking);
      if (!found?.ticket.customerPhone && !found?.ticket.customerEmail) return;
      if (event === 'VISIT_CANCELLED')
        found.ticket.trackingUrl ??= `${portalUrl(found.tenant)}/booking`;
      await this.orchestrator.dispatch(
        found.tenantId,
        event,
        found.ticket,
        payload,
      );
    } catch (err) {
      this.logger.error(
        `${event} not sent: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  private async find({
    appointmentId,
    visitId,
  }: AppointmentStatusChangedEvent['booking']): Promise<{
    tenantId: string;
    tenant: Parameters<typeof portalUrl>[0];
    ticket: DispatchTicketContext;
  } | null> {
    const appointment = appointmentId
      ? await this.prisma.appointment.findUnique({
          where: { id: appointmentId },
          select: {
            ...WHO_AND_WHERE,
            serviceId: true,
            locationId: true,
            scheduledStart: true,
            scheduledEnd: true,
            visits: {
              select: { id: true, accessToken: true, displayId: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        })
      : null;
    const visit = visitId
      ? await this.prisma.visit.findUnique({
          where: { id: visitId },
          select: {
            ...WHO_AND_WHERE,
            id: true,
            accessToken: true,
            displayId: true,
            serviceId: true,
            locationId: true,
            scheduledTime: true,
          },
        })
      : null;
    const row = appointment ?? visit;
    if (!row) return null;
    const ticket = visit ?? appointment?.visits[0];
    return {
      tenantId: row.tenantId,
      tenant: row.tenant,
      ticket: {
        id: ticket?.id ?? appointmentId!,
        accessToken: ticket?.accessToken,
        displayId: ticket?.displayId ?? undefined,
        customerName: row.customer?.name || undefined,
        customerPhone: row.customer?.phone || undefined,
        customerEmail: row.customer?.email || undefined,
        serviceId: row.serviceId,
        serviceName: row.service?.name,
        staffName: row.staff?.name,
        locationId: row.locationId,
        locationName: row.location?.name,
        locationAddress: row.location?.address || undefined,
        locationTimezone: row.location?.timezone || undefined,
        scheduledTime:
          appointment?.scheduledStart ?? visit?.scheduledTime ?? undefined,
        scheduledEnd: appointment?.scheduledEnd,
        trackingUrl: ticket?.accessToken
          ? ticketUrl({ ...ticket, tenant: row.tenant })
          : undefined,
      },
    };
  }
}
