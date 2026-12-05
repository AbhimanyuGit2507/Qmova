import { fromZonedTime } from 'date-fns-tz';
import { APPOINTMENT_STATUSES_FREEING_SLOT } from '../../../booking/slot-capacity';

/**
 * Pure mapping helpers for the two-way Google Calendar sync. No I/O here, so
 * every rule (loop prevention, busy detection, id derivation) is unit-testable.
 */

/** extendedProperties.private key stamped on every event Qmova writes. */
export const QMOVA_ORIGIN_KEY = 'qmovaOrigin';
export const QMOVA_ORIGIN_VALUE = 'appointment';
export const QMOVA_APPOINTMENT_ID_KEY = 'qmovaAppointmentId';

/** Event id prefix. Google event ids are base32hex (a-v, 0-9), 5-1024 chars. */
const EVENT_ID_PREFIX = 'qm';

export interface GCalDateTime {
  date?: string | null;
  dateTime?: string | null;
  timeZone?: string | null;
}

export interface GCalEvent {
  id?: string | null;
  status?: string | null;
  summary?: string | null;
  description?: string | null;
  transparency?: string | null;
  eventType?: string | null;
  start?: GCalDateTime | null;
  end?: GCalDateTime | null;
  attendees?: Array<{
    self?: boolean | null;
    responseStatus?: string | null;
  }> | null;
  extendedProperties?: {
    private?: Record<string, string> | null;
    shared?: Record<string, string> | null;
  } | null;
}

export interface AppointmentForCalendar {
  id: string;
  status: string;
  scheduledStart: Date | string;
  scheduledEnd: Date | string;
  customerNotes?: string | null;
  tenantId?: string;
  customer?: { name?: string | null } | null;
  service?: { name?: string | null } | null;
  staff?: { name?: string | null } | null;
  location?: { name?: string | null; timezone?: string | null } | null;
}

/**
 * Deterministic Google event id for an appointment. Using a stable id makes
 * the insert idempotent: a retried job gets 409 "already exists" and falls
 * through to an update instead of creating a duplicate.
 */
export function eventIdForAppointment(appointmentId: string): string {
  const cleaned = appointmentId.toLowerCase().replace(/[^a-v0-9]/g, '');
  return `${EVENT_ID_PREFIX}${cleaned}`.slice(0, 1024).padEnd(5, '0');
}

/** Appointments in these states must not occupy a calendar slot. */
export function shouldRemoveFromCalendar(status: string): boolean {
  return (
    status === 'BLOCKED' ||
    status === 'RESCHEDULED' ||
    (APPOINTMENT_STATUSES_FREEING_SLOT as readonly string[]).includes(status)
  );
}

export function appointmentToEvent(appt: AppointmentForCalendar): GCalEvent {
  const timeZone = appt.location?.timezone || 'UTC';
  const customer = appt.customer?.name || 'Customer';
  const lines = [`Service: ${appt.service?.name || 'Service'}`];
  if (appt.staff?.name) lines.push(`Staff: ${appt.staff.name}`);
  if (appt.customerNotes) lines.push(`Notes: ${appt.customerNotes}`);

  const tentative =
    appt.status === 'PENDING_APPROVAL' ||
    appt.status === 'PENDING_VERIFICATION';

  return {
    summary: `Appointment for ${customer}`,
    description: lines.join('\n'),
    status: tentative ? 'tentative' : 'confirmed',
    transparency: 'opaque',
    start: {
      dateTime: new Date(appt.scheduledStart).toISOString(),
      timeZone,
    },
    end: { dateTime: new Date(appt.scheduledEnd).toISOString(), timeZone },
    extendedProperties: {
      private: {
        [QMOVA_ORIGIN_KEY]: QMOVA_ORIGIN_VALUE,
        [QMOVA_APPOINTMENT_ID_KEY]: appt.id,
      },
    },
  };
}

/** True when Qmova wrote this event (loop prevention). */
export function isQmovaOriginated(event: GCalEvent): boolean {
  return event.extendedProperties?.private?.[QMOVA_ORIGIN_KEY] !== undefined;
}

export interface BlockOffInput {
  externalId: string;
  startTime: Date;
  endTime: Date;
  reason: string;
}

export const GOOGLE_BLOCK_REASON = 'Busy (Google Calendar)';

/**
 * Whether a Google event should make Qmova slots unavailable. Cancelled
 * events, events marked "free" (transparent) and events the owner declined
 * do not block.
 */
export function isBusyEvent(event: GCalEvent): boolean {
  if (!event.id) return false;
  if (event.status === 'cancelled') return false;
  if (event.transparency === 'transparent') return false;
  const self = event.attendees?.find((a) => a.self);
  if (self?.responseStatus === 'declined') return false;
  return true;
}

function toDate(value: GCalDateTime | null | undefined, tz: string) {
  if (!value) return null;
  if (value.dateTime) {
    const d = new Date(value.dateTime);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (value.date) {
    // All-day: midnight in the location's timezone (end date is exclusive).
    const d = fromZonedTime(`${value.date}T00:00:00`, tz);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Maps a busy Google event to a block-off window, or null when it is not a
 * usable busy event. The event title is intentionally not copied: block-off
 * reasons are visible to staff who may not be allowed to see the calendar owner's
 * private titles.
 */
export function eventToBlockOff(
  event: GCalEvent,
  locationTimezone = 'UTC',
): BlockOffInput | null {
  if (!isBusyEvent(event)) return null;
  const startTime = toDate(event.start, locationTimezone);
  const endTime = toDate(event.end, locationTimezone);
  if (!startTime || !endTime || endTime <= startTime) return null;
  return {
    externalId: event.id as string,
    startTime,
    endTime,
    reason: GOOGLE_BLOCK_REASON,
  };
}
