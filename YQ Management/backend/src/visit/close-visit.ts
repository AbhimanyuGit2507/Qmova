import type { Prisma, VisitState } from '@prisma/client';
import { PAYMENT_ABANDONED } from '../tenant-payments/confirm-paid-visit';
import { LEFT_OPEN } from '../tenant-payments/pay-link';
import { FINAL_STATES } from './visit-lifecycle';

/** How a visit can end. Someone who was missed or did not show can come back. */
export type Ending = 'COMPLETED' | 'CANCELLED' | 'NO_SHOW' | 'MISSED';

export interface OpenVisit {
  id: string;
  tenantId: string;
  queueId?: string | null;
  appointmentId?: string | null;
  currentState: VisitState;
}

export interface CloseOptions {
  at?: Date;
  /** What else to write on the visit. */
  data?: Omit<
    Prisma.VisitUncheckedUpdateManyInput,
    'currentState' | 'completedAt' | 'currentStepId'
  >;
  /** The visit must still look like this, e.g. not touched since it was read. */
  unchanged?: Prisma.VisitWhereInput;
  /** More for the event that tells the customer and the desks. */
  payload?: Record<string, unknown>;
  /** Only the screens refresh; the customer gets no message. */
  quiet?: boolean;
  /** Leave the booking as it is: the caller changed it, or it was not missed. */
  keepBooking?: boolean;
  /** On stages that are left over. */
  stageNote?: string;
}

const OPEN_STAGES = ['PENDING', 'QUEUED', 'DEFERRED', 'LOCKED'] as const;

const EVENT: Record<Ending, string> = {
  COMPLETED: 'VISIT_COMPLETED',
  CANCELLED: 'VISIT_CANCELLED',
  NO_SHOW: 'VISIT_MISSED',
  MISSED: 'VISIT_MISSED',
};

/**
 * The one way a visit ends. Every path (the desk, the customer, the clock, a
 * refund) comes through here, so the visit, its stages, its booking and the
 * screens always agree. Returns false when somebody else changed the visit
 * first, and then writes nothing.
 */
export async function closeVisit(
  tx: Prisma.TransactionClient,
  visit: OpenVisit,
  to: Ending,
  opts: CloseOptions = {},
): Promise<boolean> {
  if (FINAL_STATES.includes(visit.currentState)) return false;
  const at = opts.at ?? new Date();

  const { count } = await tx.visit.updateMany({
    where: {
      ...opts.unchanged,
      id: visit.id,
      tenantId: visit.tenantId,
      currentState: visit.currentState,
    },
    data: {
      ...opts.data,
      currentState: to,
      completedAt: at,
      ...(to === 'COMPLETED' || to === 'CANCELLED'
        ? { currentStepId: null }
        : {}),
    },
  });
  if (count === 0) return false;

  // A late customer, or one whose payment arrives late, goes on with the same
  // stages. Only an ending that stays closes them.
  const comesBack =
    to === 'NO_SHOW' ||
    to === 'MISSED' ||
    opts.data?.cancelReason === PAYMENT_ABANDONED;
  if (!comesBack) {
    await tx.visitStep.updateMany({
      where: { visitId: visit.id, status: 'ACTIVE' },
      data:
        to === 'COMPLETED'
          ? { status: 'DONE', completedAt: at }
          : { status: 'SKIPPED', skippedAt: at },
    });
    await tx.visitStep.updateMany({
      where: { visitId: visit.id, status: { in: [...OPEN_STAGES] } },
      data: {
        status: 'SKIPPED',
        skippedAt: at,
        ...(opts.stageNote && { staffNotes: opts.stageNote }),
      },
    });
  }

  // The schedule, the free places, the fee and the waitlist go by the booking.
  // One that was served, or only skipped in the line, needs no change.
  if (
    visit.appointmentId &&
    !opts.keepBooking &&
    (to === 'CANCELLED' || to === 'NO_SHOW')
  ) {
    await tx.appointment.updateMany({
      where: {
        id: visit.appointmentId,
        // REJECTED: never paid for, so not a cancellation and without a fee.
        status: { notIn: ['REJECTED', 'CANCELLED', 'NO_SHOW', 'COMPLETED'] },
      },
      data: { status: to },
    });
  }

  await tx.outboxEvent.create({
    data: {
      type: opts.quiet ? 'VISIT_UPDATED' : EVENT[to],
      payload: {
        visitId: visit.id,
        queueId: visit.queueId ?? null,
        tenantId: visit.tenantId,
        ...opts.payload,
      },
    },
  });
  return true;
}

/** What to clear when somebody who was missed or did not show is here after all. */
export const CAME_AFTER_ALL = {
  completedAt: null,
  cancelReason: null,
} as const;

/** Their booking goes on as well. A fee that was noted stays for the team to decide. */
export async function reopenBooking(
  tx: Prisma.TransactionClient,
  appointmentId: string | null | undefined,
): Promise<void> {
  if (!appointmentId) return;
  await tx.appointment.updateMany({
    where: { id: appointmentId, status: { in: ['NO_SHOW', 'MISSED'] } },
    data: { status: 'CHECKED_IN' },
  });
}

/** All the money went back. Not a late cancellation, so it owes no fee. */
export const REFUNDED_IN_FULL = 'Refunded in full';

/** Still on the board when the branch had closed: they came and were not served. */
export const CLOSED_AFTER_HOURS = 'Closed automatically: left open after hours';

/** What has to be known about a visit to close it. */
export const TO_CLOSE = {
  id: true,
  tenantId: true,
  queueId: true,
  appointmentId: true,
  currentState: true,
} satisfies Prisma.VisitSelect;

/** A booking that was never paid for: its place is free again. */
export async function giveUpOnPayment(
  tx: Prisma.TransactionClient,
  visit: OpenVisit,
): Promise<boolean> {
  if (visit.currentState !== 'PENDING_PAYMENT') return false;
  const closed = await closeVisit(tx, visit, 'CANCELLED', {
    data: { cancelReason: PAYMENT_ABANDONED },
    quiet: true,
  });
  if (!closed) return false;
  // Or they stay behind as payments that seem to be on their way.
  await tx.bookingPayment.updateMany({
    where: { visitId: visit.id, status: 'PENDING' },
    data: { status: 'CANCELLED', refundReason: LEFT_OPEN },
  });
  return true;
}
