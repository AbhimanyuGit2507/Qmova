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
  VisitCompleted: 'visit.completed',
  /** Something happened to a visit; the same moment screens and webhooks hear it. */
  VisitChanged: 'visit.changed',
  /** A customer rated their visit. */
  VisitRated: 'visit.rated',
  /** Amazon tells what became of an email with news. */
  NewsMailEvent: 'news.mail-event',
  /** Someone waits longer than their service allows. */
  WaitTooLong: 'visit.wait-too-long',
  /** Money came in for a visit, at the desk or online. */
  VisitPaid: 'visit.paid',
  /** The provider took a refund on, or the desk handed the money back. */
  PaymentRefunded: 'payment.refunded',
  RealtimeTenant: 'realtime.tenant',
  RealtimeQueue: 'realtime.queue',
  RealtimeVisit: 'realtime.visit',
  /** Team chat: only the people a message is for. */
  RealtimePeople: 'realtime.people',
  AccessChanged: 'access.changed',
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
  'APPROVED' | 'REJECTED' | 'CANCELLED' | 'RESCHEDULED';

export class AppointmentStatusChangedEvent {
  constructor(
    public readonly change: AppointmentStatusChange,
    /** The appointment, or the visit when it was booked without one. */
    public readonly booking: { appointmentId?: string; visitId?: string },
    public readonly reason?: string,
    public readonly refundApplicable?: boolean,
  ) {}
}

// ---------------------------------------------------------------------- visit

export class VisitCompletedEvent {
  constructor(
    public readonly visitId: string,
    public readonly tenantId: string,
    public readonly serviceId: string,
  ) {}
}

/** What Amazon SES sends about one email. */
export interface SesMailEvent {
  eventType?: string;
  notificationType?: string;
  mail?: { messageId?: string; tags?: Record<string, string[]> };
  bounce?: { bounceType?: string };
  reject?: { reason?: string };
  open?: { isBotEvent?: boolean };
  click?: { isBotEvent?: boolean };
}

export class VisitChangedEvent {
  constructor(
    /** VISIT_CREATED, VISIT_CANCELLED, ... as in the outbox. */
    public readonly type: string,
    public readonly tenantId: string,
    public readonly visitId: string,
    public readonly payload: Record<string, unknown>,
  ) {}
}

export class VisitRatedEvent {
  constructor(
    public readonly tenantId: string,
    public readonly visitId: string,
  ) {}
}

export class WaitTooLongEvent {
  constructor(
    public readonly tenantId: string,
    public readonly visitId: string,
    public readonly level: 'WARNING' | 'BREACHED',
    public readonly minutes: number,
    /** 0 the first time; then once per repeat. */
    public readonly repeat = 0,
  ) {}
}

export class VisitPaidEvent {
  constructor(
    public readonly visitId: string,
    public readonly tenantId: string,
    public readonly staffId?: string,
    /** Paid at the counter: the customer has not had a receipt yet. */
    public readonly receipt?: { paymentId: string; asked?: boolean },
  ) {}
}

export class PaymentRefundedEvent {
  constructor(
    public readonly paymentId: string,
    /** Minor units of this refund, not of all refunds together. */
    public readonly amount: number,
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

/** Who a live update is for. Handled by QueueGateway. */
export interface Audience {
  everyone?: boolean;
  managers?: boolean;
  userIds?: (string | null | undefined)[];
}

export class RealtimePeopleEvent {
  constructor(
    public readonly tenantId: string,
    public readonly audience: Audience,
    public readonly event: string,
    public readonly payload: unknown,
  ) {}
}

/** Someone's role, pages or branches changed, or their access ended. */
export class AccessChangedEvent {
  constructor(
    /** Account ids, and staff profile ids for desk links. */
    public readonly people: string[],
  ) {}
}
