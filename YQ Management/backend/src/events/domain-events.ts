/**
 * In-process domain events.
 *
 * Producers (appointment, visit, ...) emit these through EventEmitter2 and
 * never import the modules that react to them (WhatsApp, notifications,
 * communication, Google Calendar, booking rules, realtime gateway). That is
 * what lets those modules stop depending on each other circularly.
 *
 * Only fire-and-forget side effects belong here: nothing that is emitted may
 * be needed for the producer's own result or transaction. Listeners must
 * catch and log their own errors, because a listener failure must never reach
 * the producer.
 */

export const DomainEvents = {
  AppointmentCreated: 'appointment.created',
  AppointmentUpdated: 'appointment.updated',
  AppointmentDeleted: 'appointment.deleted',
  /** CANCELLED or NO_SHOW: fee + waitlist hooks. */
  AppointmentClosed: 'appointment.closed',
  /** Customer-facing status messages (approved, rejected, checked in, cancelled). */
  AppointmentStatusChanged: 'appointment.status-changed',
  VisitCheckedIn: 'visit.checked-in',
  VisitCompleted: 'visit.completed',
  VisitCancelled: 'visit.cancelled',
  /** Money came in for a visit, at the desk or online. */
  VisitPaid: 'visit.paid',
  StageRuleNotification: 'visit-step.rule-notification',
  RealtimeTenant: 'realtime.tenant',
  RealtimeQueue: 'realtime.queue',
  RealtimeVisit: 'realtime.visit',
} as const;

export type DomainEventName = (typeof DomainEvents)[keyof typeof DomainEvents];

// ---------------------------------------------------------------- appointment

/** Minimal appointment shape the listeners need (subset of the Prisma row). */
export interface AppointmentSnapshot {
  id: string;
  tenantId: string;
  customerId?: string | null;
  serviceId: string;
  locationId: string;
  staffId?: string | null;
  scheduledStart: Date;
  scheduledEnd: Date;
  status: string;
  [key: string]: unknown;
}

export class AppointmentCreatedEvent {
  constructor(
    public readonly tenantId: string,
    public readonly appointmentId: string,
    public readonly locationId: string | null,
    /** Full row incl. customer/service/staff/location, for notifications. */
    public readonly appointment: AppointmentSnapshot,
    /** When true the booking notification (push/email/WhatsApp) is skipped. */
    public readonly suppressNotification = false,
  ) {}
}

export class AppointmentUpdatedEvent {
  constructor(
    public readonly tenantId: string,
    public readonly appointmentId: string,
    public readonly locationId: string | null,
  ) {}
}

export class AppointmentDeletedEvent {
  constructor(
    public readonly tenantId: string,
    public readonly appointmentId: string,
    public readonly locationId: string | null,
    /** Calendar link of the row as it was (the row is gone by the time a listener runs). */
    public readonly googleEventId?: string | null,
    public readonly googleEventCalendarId?: string | null,
  ) {}
}

export class AppointmentClosedEvent {
  constructor(
    public readonly appointment: AppointmentSnapshot,
    public readonly previousStatus: string,
  ) {}
}

export type AppointmentStatusChange =
  'APPROVED' | 'REJECTED' | 'CHECKED_IN' | 'CANCELLED' | 'RESCHEDULED';

export class AppointmentStatusChangedEvent {
  constructor(
    public readonly change: AppointmentStatusChange,
    public readonly tenantId: string,
    public readonly customerName: string | null,
    public readonly customerPhone: string | null,
    public readonly scheduledStart: Date,
    public readonly locationName: string | null,
    public readonly reason?: string,
    public readonly refundApplicable?: boolean,
    public readonly locationTimezone?: string | null,
  ) {}
}

// ---------------------------------------------------------------------- visit

export class VisitCheckedInEvent {
  constructor(
    public readonly visitId: string,
    public readonly tenantId: string,
    public readonly source: 'RECEPTIONIST',
  ) {}
}

export class VisitCompletedEvent {
  constructor(
    public readonly visitId: string,
    public readonly tenantId: string,
    public readonly serviceId: string,
  ) {}
}

export class VisitPaidEvent {
  constructor(
    public readonly visitId: string,
    public readonly tenantId: string,
    public readonly staffId?: string,
  ) {}
}

export class VisitCancelledEvent {
  constructor(
    public readonly tenantId: string,
    public readonly visitId: string,
    public readonly oldState: string,
    public readonly customerPhone: string | null | undefined,
    public readonly customerName: string | null | undefined,
    public readonly queueName: string | null | undefined,
    public readonly cancelReason: string,
    public readonly refundApplicable?: boolean,
  ) {}
}

export class StageRuleNotificationEvent {
  constructor(
    public readonly tenantId: string,
    public readonly ticket: {
      id: string;
      accessToken?: string;
      displayId?: string;
      customerName?: string;
      customerPhone?: string;
      customerEmail?: string;
      serviceId?: string;
      serviceName?: string;
      locationId?: string;
      locationName?: string;
      stageTemplateId?: string;
      currentStageName?: string;
    },
    public readonly title: string,
    public readonly message: string,
  ) {}
}

// ------------------------------------------------------------------- realtime

/** Socket broadcasts. Handled by QueueGateway. */
export class RealtimeBroadcastEvent {
  constructor(
    /** tenantId, queueId or visitId depending on the event name. */
    public readonly target: string,
    public readonly event: string,
    public readonly payload: unknown,
  ) {}
}
