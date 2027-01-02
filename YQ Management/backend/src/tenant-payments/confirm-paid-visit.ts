import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { claimSlot, PAYMENT_HOLD_MINUTES } from '../booking/slot-capacity';

/** Written by the cleanup of unpaid bookings; a late payment looks for it. */
export const PAYMENT_ABANDONED = 'Payment abandoned by customer';

/** A walk-in who pays later than this has most likely left. */
const LATE_WALK_IN_MS = 2 * 3_600_000;

const slotGone = () =>
  new ConflictException({
    code: 'SLOT_TAKEN',
    message: 'The booked time is no longer available.',
  });

export function isSlotGone(e: unknown): boolean {
  if (!(e instanceof ConflictException)) return false;
  return (e.getResponse() as { code?: string }).code === 'SLOT_TAKEN';
}

/**
 * Takes the time of an unpaid visit again after its hold ran out. Throws
 * SLOT_TAKEN when it is over or was given away.
 */
export async function takeTimeAgain(
  tx: Prisma.TransactionClient,
  visit: {
    scheduledTime: Date | null;
    createdAt: Date;
    assignedStaffId: string | null;
    service: Parameters<typeof claimSlot>[1];
  },
  now = new Date(),
): Promise<void> {
  if (visit.scheduledTime) {
    if (visit.scheduledTime <= now) throw slotGone();
    await claimSlot(tx, visit.service, visit.scheduledTime, {
      staffId: visit.assignedStaffId,
    });
  } else if (visit.createdAt.getTime() + LATE_WALK_IN_MS < +now) {
    throw slotGone();
  }
}

/**
 * Confirms the visits a payment was for. An unpaid booking only holds its time
 * for a few minutes, so after that the time is claimed again, also when the
 * booking was already cancelled for not being paid. Throws SLOT_TAKEN when it
 * was given away. Payments taken at the counter are the staff's own decision
 * and are not checked.
 */
export async function confirmPaidVisit(
  tx: Prisma.TransactionClient,
  visitId: string,
  online: boolean,
  now = new Date(),
): Promise<void> {
  const visit = await tx.visit.findUnique({
    where: { id: visitId },
    include: { service: true },
  });
  if (!visit) return;
  const abandoned =
    visit.currentState === 'CANCELLED' &&
    visit.cancelReason === PAYMENT_ABANDONED;
  if (visit.currentState !== 'PENDING_PAYMENT' && !(online && abandoned)) {
    // They cancelled while the payment was on its way: the team decides.
    if (online && visit.currentState === 'CANCELLED') {
      const was = (visit.metadata ?? {}) as Prisma.JsonObject;
      await tx.visit.update({
        where: { id: visit.id },
        data: {
          metadata: {
            ...was,
            cancellation: {
              ...((was.cancellation as Prisma.JsonObject | undefined) ?? {}),
              refundRequested: true,
            },
          },
        },
      });
    }
    return;
  }

  // The other services booked and paid for in the same go.
  const created = visit.createdAt.getTime();
  const others = visit.customerId
    ? await tx.visit.findMany({
        where: {
          id: { not: visit.id },
          customerId: visit.customerId,
          tenantId: visit.tenantId,
          OR: [
            {
              currentState: 'PENDING_PAYMENT',
              createdAt: { gte: new Date(created - 15 * 60_000) },
            },
            ...(online
              ? [
                  {
                    currentState: 'CANCELLED' as const,
                    cancelReason: PAYMENT_ABANDONED,
                    bookingPayments: { none: {} },
                    createdAt: {
                      gte: new Date(created - 60_000),
                      lte: new Date(created + 60_000),
                    },
                  },
                ]
              : []),
          ],
        },
        include: { service: true },
      })
    : [];

  for (const v of [visit, ...others]) {
    const heldUntil = v.createdAt.getTime() + PAYMENT_HOLD_MINUTES * 60_000;
    if (online && (v.currentState === 'CANCELLED' || heldUntil < +now))
      await takeTimeAgain(tx, v, now);
    await tx.visit.update({
      where: { id: v.id },
      data: {
        currentState: !v.scheduledTime
          ? 'WAITING'
          : v.service.requireManualCheckIn
            ? 'CREATED'
            : 'SCHEDULED',
        cancelReason: null,
        completedAt: null,
      },
    });
    if (v.appointmentId) {
      await tx.appointment.updateMany({
        where: {
          id: v.appointmentId,
          status: { in: ['PENDING_VERIFICATION', 'CANCELLED'] },
        },
        data: { status: 'SCHEDULED' },
      });
    }
    // Now officially booked: tells the customer and the desks.
    await tx.outboxEvent.create({
      data: {
        type: 'VISIT_CREATED',
        payload: {
          visitId: v.id,
          queueId: v.queueId,
          tenantId: v.tenantId,
          displayId: v.displayId,
          by: 'CUSTOMER',
        },
        status: 'PENDING',
      },
    });
  }
}
