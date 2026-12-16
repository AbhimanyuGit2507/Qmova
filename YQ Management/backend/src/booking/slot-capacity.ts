import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

/**
 * Capacity rules shared by every booking channel (web, WhatsApp, kiosk,
 * staff calendar). A slot is taken by:
 *  - a visit with a scheduled time that is still open (an unpaid online
 *    booking holds its slot for 15 minutes), and
 *  - an appointment that has not been turned into a visit yet (once checked
 *    in, the visit is what counts, so it is never counted twice).
 */

/** Visit states that no longer hold a slot. */
export const VISIT_STATES_FREEING_SLOT = [
  'CANCELLED',
  'NO_SHOW',
  'MISSED',
  'COMPLETED',
  'ABANDONED',
] as const;

/** Appointment statuses that no longer hold a slot. */
export const APPOINTMENT_STATUSES_FREEING_SLOT = [
  'CANCELLED',
  'NO_SHOW',
  'MISSED',
  'REJECTED',
  'COMPLETED',
] as const;

/** How long an unpaid online booking keeps its slot. */
export const PAYMENT_HOLD_MINUTES = 15;

export function slotVisitWhere(
  serviceId: string,
  scheduledTime: Prisma.DateTimeNullableFilter,
  /** The appointment being moved: its own visit must not block it. */
  excludeAppointmentId?: string,
): Prisma.VisitWhereInput {
  const holdCutoff = new Date(Date.now() - PAYMENT_HOLD_MINUTES * 60_000);
  return {
    serviceId,
    currentState: { notIn: [...VISIT_STATES_FREEING_SLOT] },
    NOT: { currentState: 'PENDING_PAYMENT', createdAt: { lt: holdCutoff } },
    scheduledTime,
    ...notLinkedTo(excludeAppointmentId),
  };
}

function notLinkedTo(appointmentId?: string): Prisma.VisitWhereInput {
  return appointmentId
    ? {
        OR: [
          { appointmentId: null },
          { appointmentId: { not: appointmentId } },
        ],
      }
    : {};
}

export function slotAppointmentWhere(
  serviceId: string,
  range: { start: Date; end: Date },
  excludeAppointmentId?: string,
): Prisma.AppointmentWhereInput {
  return {
    serviceId,
    status: { notIn: [...APPOINTMENT_STATUSES_FREEING_SLOT] },
    visits: { none: {} },
    scheduledStart: { lt: range.end },
    scheduledEnd: { gt: range.start },
    ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
  };
}

/**
 * Location-wide busy time (both Google Calendar imports and manual block-offs).
 * Queue-specific block-offs are excluded here because slot capacity is per location/service.
 */
export function locationBlockOffWhere(
  locationId: string,
  range: { start: Date; end: Date },
): Prisma.BlockOffWhereInput {
  return {
    locationId,
    queueId: null,
    startTime: { lt: range.end },
    endTime: { gt: range.start },
  };
}

/** Kept as alias for callers/tests expecting Google-scoped helper name. */
export function googleBlockOffWhere(
  locationId: string,
  range: { start: Date; end: Date },
): Prisma.BlockOffWhereInput {
  return {
    source: 'GOOGLE',
    locationId,
    queueId: null,
    startTime: { lt: range.end },
    endTime: { gt: range.start },
  };
}

type Tx = Pick<
  Prisma.TransactionClient,
  'visit' | 'appointment' | 'blockOff' | '$executeRaw'
>;

/**
 * Locks the service row for the rest of the transaction and throws if the
 * slot [start, start + total) is already at capacity. Call inside the same
 * transaction that creates the booking.
 */
export async function claimSlot(
  tx: Tx,
  service: {
    id: string;
    name: string;
    expectedDuration?: number | null;
    appointmentGranularityMins?: number | null;
    bufferDuration?: number | null;
    concurrentSlots?: number | null;
    locationId?: string | null;
  },
  start: Date,
  opts: {
    end?: Date;
    excludeAppointmentId?: string;
    locationId?: string | null;
    staffId?: string | null;
  } = {},
): Promise<void> {
  // Never wait on the service row forever: a stuck holder must surface as a
  // clean 503 (BOOKING_BUSY), not a hung request that drains the pool.
  await tx.$executeRaw`SET LOCAL lock_timeout = '8s'`;
  try {
    await tx.$executeRaw`SELECT 1 FROM "Service" WHERE id = ${service.id} FOR UPDATE`;
  } catch (e: any) {
    if (
      e?.code === '55P03' ||
      e?.meta?.code === '55P03' ||
      /lock timeout|55P03/i.test(String(e?.message))
    ) {
      throw new ServiceUnavailableException({
        code: 'BOOKING_BUSY',
        message: 'Booking is busy right now. Please try again.',
      });
    }
    throw e;
  }

  const durationMins =
    service.expectedDuration || service.appointmentGranularityMins || 15;
  const bufferMins = service.bufferDuration || 0;
  const totalMs = (durationMins + bufferMins) * 60_000;
  const end = opts.end
    ? new Date(opts.end.getTime() + bufferMins * 60_000)
    : new Date(start.getTime() + totalMs);
  const capacity = service.concurrentSlots || 1;

  const locationId = opts.locationId ?? service.locationId;
  if (locationId) {
    const blocked = await tx.blockOff.count({
      where: locationBlockOffWhere(locationId, { start, end }),
    });
    if (blocked > 0) {
      throw new ConflictException({
        code: 'SLOT_TAKEN',
        message: `The selected time slot is no longer available for ${service.name}.`,
      });
    }
  }

  const [visits, appointments] = await Promise.all([
    // A visit at time t occupies [t, t + total); it overlaps [start, end)
    // when t is in (start - total, end).
    tx.visit.count({
      where: slotVisitWhere(
        service.id,
        {
          gt: new Date(start.getTime() - totalMs),
          lt: end,
        },
        opts.excludeAppointmentId,
      ),
    }),
    tx.appointment.count({
      where: slotAppointmentWhere(
        service.id,
        { start: new Date(start.getTime() - bufferMins * 60_000), end },
        opts.excludeAppointmentId,
      ),
    }),
  ]);

  if (visits + appointments >= capacity) {
    throw new ConflictException({
      code: 'SLOT_TAKEN',
      message: `The selected time slot is no longer available for ${service.name}.`,
    });
  }

  // If a specific practitioner/staff was selected, verify they are free too
  if (opts.staffId) {
    const holdCutoff = new Date(Date.now() - PAYMENT_HOLD_MINUTES * 60_000);
    const [staffVisits, staffAppts] = await Promise.all([
      tx.visit.count({
        where: {
          assignedStaffId: opts.staffId,
          currentState: { notIn: [...VISIT_STATES_FREEING_SLOT] },
          NOT: {
            currentState: 'PENDING_PAYMENT',
            createdAt: { lt: holdCutoff },
          },
          scheduledTime: {
            gt: new Date(start.getTime() - totalMs),
            lt: end,
          },
          ...notLinkedTo(opts.excludeAppointmentId),
        },
      }),
      tx.appointment.count({
        where: {
          staffId: opts.staffId,
          status: { notIn: [...APPOINTMENT_STATUSES_FREEING_SLOT] },
          visits: { none: {} },
          scheduledStart: { lt: end },
          scheduledEnd: { gt: new Date(start.getTime() - bufferMins * 60_000) },
          ...(opts.excludeAppointmentId
            ? { id: { not: opts.excludeAppointmentId } }
            : {}),
        },
      }),
    ]);

    if (staffVisits + staffAppts >= 1) {
      throw new ConflictException({
        code: 'SLOT_TAKEN',
        message: `The selected provider is no longer available for this time slot.`,
      });
    }
  }
}
