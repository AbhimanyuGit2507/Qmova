import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PAYMENT_ABANDONED } from '../tenant-payments/confirm-paid-visit';
import { CLOSED_AFTER_HOURS, REFUNDED_IN_FULL } from '../visit/close-visit';
import { BookingChargeService } from './booking-charge.service';
import { CancellationPolicyService } from './cancellation-policy.service';
import { computeCancellationFee } from './fee-calculator';
import { WaitlistOfferService } from './waitlist-offer.service';

/** Statuses a booking was in before staff or the customer cancelled it. */
const CONFIRMED_STATUSES: readonly string[] = [
  'SCHEDULED',
  'CONFIRMED',
  'RESCHEDULED',
  'CHECKED_IN',
  'IN_PROGRESS',
];

export interface ClosedAppointment {
  id: string;
  tenantId: string;
  customerId?: string | null;
  serviceId: string;
  locationId: string;
  staffId?: string | null;
  scheduledStart: Date;
  scheduledEnd: Date;
  status: string;
}

export interface ClosedOptions {
  /** Status before the change, when known. A never-confirmed booking owes no fee. */
  previousStatus?: string;
  /** When it was cancelled / marked no-show. Defaults to now. */
  occurredAt?: Date;
  /** The real current time, for offer expiry. Defaults to now. */
  now?: Date;
}

/**
 * What happens when an appointment ends up CANCELLED or NO_SHOW:
 *  1. a fee is recorded as a PENDING charge, if the policy says so;
 *  2. the freed slot is offered to the waitlist.
 * Both steps are safe to repeat for the same appointment, and neither
 * ever throws into the caller's cancel path.
 */
@Injectable()
export class BookingRulesHooksService {
  private readonly logger = new Logger(BookingRulesHooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly policies: CancellationPolicyService,
    private readonly charges: BookingChargeService,
    private readonly offers: WaitlistOfferService,
  ) {}

  async onAppointmentClosed(
    appt: ClosedAppointment,
    opts: ClosedOptions = {},
  ): Promise<{ feeRecorded: boolean; offered: boolean }> {
    if (appt.status !== 'CANCELLED' && appt.status !== 'NO_SHOW') {
      return { feeRecorded: false, offered: false };
    }
    const now = opts.now ?? new Date();
    const occurredAt = opts.occurredAt ?? now;

    let feeRecorded = false;
    try {
      feeRecorded = await this.recordFee(appt, occurredAt, opts.previousStatus);
    } catch (e) {
      this.logger.error(
        `Fee evaluation failed for appointment ${appt.id}: ${(e as Error).message}`,
      );
    }

    let offered = false;
    try {
      const offer = await this.offers.offerFreedSlot(
        {
          tenantId: appt.tenantId,
          sourceAppointmentId: appt.id,
          serviceId: appt.serviceId,
          locationId: appt.locationId,
          staffId: appt.staffId,
          start: appt.scheduledStart,
          end: appt.scheduledEnd,
          cancelledCustomerId: appt.customerId,
        },
        now,
      );
      offered = Boolean(offer);
    } catch (e) {
      this.logger.error(
        `Waitlist backfill failed for appointment ${appt.id}: ${(e as Error).message}`,
      );
    }
    return { feeRecorded, offered };
  }

  private async recordFee(
    appt: ClosedAppointment,
    occurredAt: Date,
    previousStatus?: string,
  ): Promise<boolean> {
    if (previousStatus && !CONFIRMED_STATUSES.includes(previousStatus)) {
      return false;
    }
    const policy = await this.policies.resolve(appt.tenantId, appt.serviceId);
    if (!policy) return false;

    const service = await this.prisma.service.findFirst({
      where: { id: appt.serviceId, tenantId: appt.tenantId },
      select: { basePrice: true, priceCurrency: true },
    });
    const fee = computeCancellationFee({
      event: appt.status === 'NO_SHOW' ? 'NO_SHOW' : 'CANCEL',
      scheduledStart: appt.scheduledStart,
      occurredAt,
      price: service?.basePrice,
      currency: service?.priceCurrency ?? 'ZAR',
      policy: CancellationPolicyService.toFeePolicy(policy),
    });
    if (!fee.applies) return false;

    const { created } = await this.charges.recordSystemFee(appt.tenantId, {
      appointmentId: appt.id,
      customerId: appt.customerId,
      kind: fee.kind,
      amount: fee.amount,
      currency: fee.currency,
      reason: fee.reason,
    });
    return created;
  }

  /**
   * Safety net for cancellations that bypass AppointmentService.update
   * (customer self-cancel from the tracking page, WhatsApp, visit
   * lifecycle, the no-show sweep). Looks at appointments closed in the
   * last `lookbackHours` that have a visit, and runs the same hook; it is
   * a no-op for those already handled. updatedAt stands in for the time of
   * cancellation.
   */
  async reconcileRecentlyClosed(
    now: Date = new Date(),
    lookbackHours = 24,
  ): Promise<number> {
    const tenants = await this.prisma.cancellationPolicy.findMany({
      where: { isActive: true },
      select: { tenantId: true },
      distinct: ['tenantId'],
    });
    const waitlists = await this.prisma.waitlistEntry.findMany({
      where: { status: 'WAITING' },
      select: { tenantId: true },
      distinct: ['tenantId'],
    });
    const tenantIds = [
      ...new Set([...tenants, ...waitlists].map((t) => t.tenantId)),
    ];
    if (!tenantIds.length) return 0;

    const closed = await this.prisma.appointment.findMany({
      where: {
        tenantId: { in: tenantIds },
        status: { in: ['CANCELLED', 'NO_SHOW'] },
        updatedAt: { gte: new Date(now.getTime() - lookbackHours * 3_600_000) },
        visits: { some: {} },
      },
      select: {
        id: true,
        tenantId: true,
        customerId: true,
        serviceId: true,
        locationId: true,
        staffId: true,
        scheduledStart: true,
        scheduledEnd: true,
        status: true,
        updatedAt: true,
        visits: { select: { cancelReason: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });

    let acted = 0;
    for (const { visits, ...appt } of closed) {
      const result = await this.onAppointmentClosed(appt, {
        occurredAt: appt.updatedAt,
        now,
        // Never paid for, all the money was given back, or they came and nobody
        // served them: the time is free again, without a fee.
        ...(visits.some(
          (v) =>
            v.cancelReason === PAYMENT_ABANDONED ||
            v.cancelReason === REFUNDED_IN_FULL ||
            v.cancelReason === CLOSED_AFTER_HOURS,
        ) && {
          previousStatus: 'PENDING_VERIFICATION',
        }),
      });
      if (result.feeRecorded || result.offered) acted++;
    }
    return acted;
  }
}
