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

type Range = { start: Date; end: Date };
type Times = {
  expectedDuration?: number | null;
  appointmentGranularityMins?: number | null;
  bufferDuration?: number | null;
};

const MIN = 60_000;
/** How far back a booking can have begun and still be going on. */
const LOOK_BACK = 24 * 60 * MIN;

export const minutesOf = (s: Times) =>
  s.expectedDuration || s.appointmentGranularityMins || 15;

/**
 * When a service, or a person, is taken within `range`, clean-up time
 * included. Each booking counts for as long as it really takes: a colour of
 * two hours keeps the stylist busy for two hours, also for a short cut.
 */
export async function takenTimes(
  db: Pick<Prisma.TransactionClient, 'visit' | 'appointment'>,
  who: { serviceId: string } | { staffId: string },
  range: Range,
  /** The appointment being moved: its own booking must not block it. */
  excludeAppointmentId?: string,
): Promise<Range[]> {
  const since = new Date(range.start.getTime() - LOOK_BACK);
  const holdCutoff = new Date(Date.now() - PAYMENT_HOLD_MINUTES * MIN);
  const times = {
    select: {
      expectedDuration: true,
      appointmentGranularityMins: true,
      bufferDuration: true,
    },
  } as const;
  const [visits, appointments] = await Promise.all([
    db.visit.findMany({
      where: {
        ...('staffId' in who ? { assignedStaffId: who.staffId } : who),
        currentState: { notIn: [...VISIT_STATES_FREEING_SLOT] },
        NOT: { currentState: 'PENDING_PAYMENT', createdAt: { lt: holdCutoff } },
        scheduledTime: { gt: since, lt: range.end },
        ...(excludeAppointmentId
          ? {
              OR: [
                { appointmentId: null },
                { appointmentId: { not: excludeAppointmentId } },
              ],
            }
          : {}),
      },
      select: {
        scheduledTime: true,
        service: times,
        appointment: { select: { scheduledStart: true, scheduledEnd: true } },
      },
    }),
    db.appointment.findMany({
      where: {
        ...who,
        status: { notIn: [...APPOINTMENT_STATUSES_FREEING_SLOT] },
        visits: { none: {} },
        scheduledStart: { gt: since, lt: range.end },
        ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      },
      select: { scheduledStart: true, scheduledEnd: true, service: times },
    }),
  ]);

  const taken = [
    ...visits.map((v) => {
      const booked = v.appointment;
      const length = booked
        ? booked.scheduledEnd.getTime() - booked.scheduledStart.getTime()
        : minutesOf(v.service ?? {}) * MIN;
      return { from: v.scheduledTime!.getTime(), length, service: v.service };
    }),
    ...appointments.map((a) => ({
      from: a.scheduledStart.getTime(),
      length: a.scheduledEnd.getTime() - a.scheduledStart.getTime(),
      service: a.service,
    })),
  ].map(({ from, length, service }) => ({
    start: new Date(from),
    end: new Date(from + length + (service?.bufferDuration || 0) * MIN),
  }));
  return taken.filter((t) => overlaps(t, range));
}

export const overlaps = (a: Range, b: Range) =>
  a.start < b.end && a.end > b.start;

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

/** Takes a row lock; one that cannot be had in time reads as "busy". */
async function hold(lock: () => Promise<unknown>): Promise<void> {
  try {
    await lock();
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
}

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
  await hold(
    () =>
      tx.$executeRaw`SELECT 1 FROM "Service" WHERE id = ${service.id} FOR UPDATE`,
  );

  const bufferMs = (service.bufferDuration || 0) * MIN;
  const end = new Date(
    (opts.end?.getTime() ?? start.getTime() + minutesOf(service) * MIN) +
      bufferMs,
  );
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

  const taken = await takenTimes(
    tx,
    { serviceId: service.id },
    { start, end },
    opts.excludeAppointmentId,
  );
  if (taken.length >= capacity) {
    throw new ConflictException({
      code: 'SLOT_TAKEN',
      message: `The selected time slot is no longer available for ${service.name}.`,
    });
  }

  // If a specific practitioner/staff was selected, verify they are free too
  if (opts.staffId) {
    // Another service locks its own row, not ours: hold the person as well.
    const { staffId } = opts;
    await hold(
      () =>
        tx.$executeRaw`SELECT 1 FROM "Staff" WHERE id = ${staffId} FOR NO KEY UPDATE`,
    );
    const busy = await takenTimes(
      tx,
      { staffId: opts.staffId },
      { start, end },
      opts.excludeAppointmentId,
    );
    if (busy.length) {
      throw new ConflictException({
        code: 'SLOT_TAKEN',
        message: `The selected provider is no longer available for this time slot.`,
      });
    }
  }
}
