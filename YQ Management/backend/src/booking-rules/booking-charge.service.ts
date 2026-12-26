import { pricedPeople } from '../visit/party';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  BookingChargeKind,
  BookingChargeStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CancellationPolicyService } from './cancellation-policy.service';
import { computeDeposit, normalizeCurrency } from './fee-calculator';
import { prorateFee } from '../tenant-payments/take-rate';
import {
  getBranchScope,
  isBranchRestricted,
  type BranchScopedUser,
} from '../membership/branch-scope.util';

/**
 * Charge state machine. COLLECTED means staff recorded that the money was
 * received (for a REFUND charge: that it was paid out). Nothing here ever
 * talks to a card or payment provider.
 */
export const CHARGE_TRANSITIONS: Record<
  BookingChargeStatus,
  readonly BookingChargeStatus[]
> = {
  PENDING: ['COLLECTED', 'WAIVED', 'FAILED'],
  FAILED: ['PENDING', 'COLLECTED', 'WAIVED'],
  COLLECTED: ['REFUNDED'],
  WAIVED: [],
  REFUNDED: [],
};

export function canTransitionCharge(
  from: BookingChargeStatus,
  to: BookingChargeStatus,
): boolean {
  return CHARGE_TRANSITIONS[from].includes(to);
}

/** The latest charges looked at for someone limited to some branches. */
const MOST_CHARGES = 10_000;

/** Largest amount accepted for one charge (minor units). */
export const MAX_CHARGE_AMOUNT = 100_000_000;

export interface CreateChargeInput {
  appointmentId?: string;
  visitId?: string;
  customerId?: string;
  kind: BookingChargeKind;
  amount: number;
  currency?: string;
  reason?: string;
  bookingPaymentId?: string;
}

export interface ChargeListFilter {
  status?: BookingChargeStatus;
  kind?: BookingChargeKind;
  appointmentId?: string;
  visitId?: string;
  customerId?: string;
  limit?: number;
  offset?: number;
}

const chargeSelect = {
  id: true,
  appointmentId: true,
  visitId: true,
  customerId: true,
  kind: true,
  amount: true,
  currency: true,
  status: true,
  reason: true,
  createdBy: true,
  bookingPaymentId: true,
  platformFeeAmount: true,
  collectionMethod: true,
  collectedAt: true,
  collectedBy: true,
  waivedAt: true,
  waivedBy: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BookingChargeSelect;

const eventSelect = {
  id: true,
  fromStatus: true,
  toStatus: true,
  actorId: true,
  note: true,
  createdAt: true,
} satisfies Prisma.BookingChargeEventSelect;

export type ChargeView = Prisma.BookingChargeGetPayload<{
  select: typeof chargeSelect;
}>;
export type ChargeEventView = Prisma.BookingChargeEventGetPayload<{
  select: typeof eventSelect;
}>;

function isUniqueViolation(e: unknown): boolean {
  return (e as { code?: string } | null)?.code === 'P2002';
}

@Injectable()
export class BookingChargeService {
  private readonly logger = new Logger(BookingChargeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly policies: CancellationPolicyService,
  ) {}

  private assertAmount(kind: BookingChargeKind, amount: number): void {
    if (!Number.isInteger(amount)) {
      throw new BadRequestException('amount must be a whole number of cents');
    }
    if (Math.abs(amount) > MAX_CHARGE_AMOUNT) {
      throw new BadRequestException('amount is too large');
    }
    if (kind === 'ADJUSTMENT') {
      if (amount === 0) {
        throw new BadRequestException('amount must not be zero');
      }
    } else if (amount <= 0) {
      throw new BadRequestException('amount must be greater than zero');
    }
  }

  /** Every reference must belong to this business. */
  private async resolveReferences(
    tenantId: string,
    input: Pick<
      CreateChargeInput,
      'appointmentId' | 'visitId' | 'customerId' | 'bookingPaymentId'
    >,
  ) {
    let customerId = input.customerId ?? null;
    let currency: string | null = null;

    if (input.appointmentId) {
      const appt = await this.prisma.appointment.findFirst({
        where: { id: input.appointmentId, tenantId },
        select: {
          customerId: true,
          service: { select: { priceCurrency: true } },
        },
      });
      if (!appt) throw new BadRequestException('Appointment not found');
      customerId = customerId ?? appt.customerId;
      currency = appt.service?.priceCurrency ?? null;
    }
    if (input.visitId) {
      const visit = await this.prisma.visit.findFirst({
        where: { id: input.visitId, tenantId },
        select: { customerId: true },
      });
      if (!visit) throw new BadRequestException('Visit not found');
      customerId = customerId ?? visit.customerId;
    }
    if (input.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: input.customerId, tenantId },
        select: { id: true },
      });
      if (!customer) throw new BadRequestException('Customer not found');
    }
    if (input.bookingPaymentId) {
      const payment = await this.prisma.bookingPayment.findFirst({
        where: { id: input.bookingPaymentId, tenantId },
        select: { id: true },
      });
      if (!payment) throw new BadRequestException('Payment not found');
    }
    return { customerId, currency };
  }

  /** Staff-created charge. Always starts PENDING. */
  async create(
    tenantId: string,
    actorId: string | null,
    input: CreateChargeInput,
  ): Promise<ChargeView> {
    if (!input.appointmentId && !input.visitId && !input.customerId) {
      throw new BadRequestException(
        'A charge needs an appointment, a visit or a customer',
      );
    }
    this.assertAmount(input.kind, input.amount);
    const refs = await this.resolveReferences(tenantId, input);
    const currency = normalizeCurrency(
      input.currency ?? refs.currency ?? 'ZAR',
    );

    try {
      return await this.insertCharge(tenantId, actorId, {
        ...input,
        customerId: refs.customerId ?? undefined,
        currency,
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException(
          'This booking already has a fee of that kind',
        );
      }
      throw e;
    }
  }

  private insertCharge(
    tenantId: string,
    actorId: string | null,
    input: CreateChargeInput & { currency: string },
  ): Promise<ChargeView> {
    return this.prisma.bookingCharge.create({
      data: {
        tenantId,
        appointmentId: input.appointmentId ?? null,
        visitId: input.visitId ?? null,
        customerId: input.customerId ?? null,
        kind: input.kind,
        amount: input.amount,
        currency: input.currency,
        status: 'PENDING',
        reason: input.reason?.trim() || null,
        createdBy: actorId,
        bookingPaymentId: input.bookingPaymentId ?? null,
        events: {
          create: {
            tenantId,
            fromStatus: null,
            toStatus: 'PENDING',
            actorId,
            note: input.reason?.trim() || 'Charge recorded',
          },
        },
      },
      select: chargeSelect,
    });
  }

  /**
   * Records a cancellation or no-show fee as PENDING, once per booking. A
   * second call for the same booking and kind returns the existing charge.
   */
  async recordSystemFee(
    tenantId: string,
    input: {
      appointmentId: string;
      customerId?: string | null;
      kind: 'CANCELLATION_FEE' | 'NO_SHOW_FEE';
      amount: number;
      currency: string;
      reason: string;
    },
  ): Promise<{ charge: ChargeView; created: boolean }> {
    this.assertAmount(input.kind, input.amount);
    const existing = await this.prisma.bookingCharge.findFirst({
      where: {
        tenantId,
        appointmentId: input.appointmentId,
        kind: input.kind,
      },
      select: chargeSelect,
    });
    if (existing) return { charge: existing, created: false };

    try {
      const charge = await this.insertCharge(tenantId, null, {
        appointmentId: input.appointmentId,
        customerId: input.customerId ?? undefined,
        kind: input.kind,
        amount: input.amount,
        currency: normalizeCurrency(input.currency),
        reason: input.reason,
      });
      return { charge, created: true };
    } catch (e) {
      if (isUniqueViolation(e)) {
        // Another request recorded it between the check and the insert.
        const winner = await this.prisma.bookingCharge.findFirst({
          where: {
            tenantId,
            appointmentId: input.appointmentId,
            kind: input.kind,
          },
          select: chargeSelect,
        });
        if (winner) return { charge: winner, created: false };
      }
      throw e;
    }
  }

  /** PENDING deposit for the appointment, from the effective policy. */
  async requestDeposit(
    tenantId: string,
    actorId: string | null,
    appointmentId: string,
  ): Promise<ChargeView> {
    const appt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, tenantId },
      select: {
        id: true,
        customerId: true,
        serviceId: true,
        accompanyingGuests: true,
        service: {
          select: { basePrice: true, priceCurrency: true, asksPartySize: true },
        },
      },
    });
    if (!appt) throw new NotFoundException('Appointment not found');

    const policy = await this.policies.resolve(tenantId, appt.serviceId);
    if (!policy || policy.depositPercent <= 0) {
      throw new BadRequestException(
        'No deposit is configured for this service',
      );
    }
    const amount = computeDeposit(
      (appt.service?.basePrice ?? 0) *
        pricedPeople(appt.service, appt.accompanyingGuests),
      policy.depositPercent,
    );
    if (amount <= 0) {
      throw new BadRequestException(
        'This booking has no price to take a deposit on',
      );
    }

    const open = await this.prisma.bookingCharge.findFirst({
      where: {
        tenantId,
        appointmentId,
        kind: 'DEPOSIT',
        status: { in: ['PENDING', 'COLLECTED'] },
      },
      select: { id: true },
    });
    if (open) {
      throw new ConflictException('A deposit was already requested');
    }

    return this.insertCharge(tenantId, actorId, {
      appointmentId,
      customerId: appt.customerId ?? undefined,
      kind: 'DEPOSIT',
      amount,
      currency: normalizeCurrency(appt.service?.priceCurrency ?? 'ZAR'),
      reason: `Deposit: ${policy.depositPercent}% of the service price`,
    });
  }

  async list(
    user: BranchScopedUser & { tenantId: string },
    filter: ChargeListFilter = {},
  ) {
    const where: Prisma.BookingChargeWhereInput = {
      tenantId: user.tenantId,
      ...(await this.atBranches(user)),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.appointmentId ? { appointmentId: filter.appointmentId } : {}),
      ...(filter.visitId ? { visitId: filter.visitId } : {}),
      ...(filter.customerId ? { customerId: filter.customerId } : {}),
    };
    const take = Math.min(Math.max(filter.limit ?? 50, 1), 200);
    const skip = Math.max(filter.offset ?? 0, 0);
    const [items, total] = await Promise.all([
      this.prisma.bookingCharge.findMany({
        where,
        select: chargeSelect,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.bookingCharge.count({ where }),
    ]);
    return { items, total, limit: take, offset: skip };
  }

  /** Charges name their booking or visit without a link that can be filtered. */
  private async atBranches(
    user: BranchScopedUser & { tenantId: string },
  ): Promise<Prisma.BookingChargeWhereInput> {
    if (!isBranchRestricted(user)) return {};
    const { locationIds } = getBranchScope(user);
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT c."id" FROM "BookingCharge" c
      LEFT JOIN "Appointment" a ON a."id" = c."appointmentId"
      LEFT JOIN "Visit" v ON v."id" = c."visitId"
      WHERE c."tenantId" = ${user.tenantId}
        AND (a."locationId" = ANY(${locationIds})
          OR v."locationId" = ANY(${locationIds}))
      ORDER BY c."createdAt" DESC
      LIMIT ${MOST_CHARGES}`;
    return { id: { in: rows.map((r) => r.id) } };
  }

  async get(
    tenantId: string,
    id: string,
  ): Promise<ChargeView & { history: ChargeEventView[] }> {
    const charge = await this.prisma.bookingCharge.findFirst({
      where: { id, tenantId },
      select: {
        ...chargeSelect,
        events: { select: eventSelect, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!charge) throw new NotFoundException('Charge not found');
    const { events, ...view } = charge;
    return { ...view, history: events };
  }

  /**
   * Moves a charge to a new status and records the change. The update is
   * conditional on the status we read, so two staff members acting at once
   * cannot both succeed.
   */
  private async transition(
    tenantId: string,
    id: string,
    to: BookingChargeStatus,
    actorId: string | null,
    note: string | null,
    extra: Prisma.BookingChargeUncheckedUpdateManyInput = {},
  ): Promise<ChargeView> {
    const current = await this.prisma.bookingCharge.findFirst({
      where: { id, tenantId },
      select: { id: true, status: true },
    });
    if (!current) throw new NotFoundException('Charge not found');
    if (!canTransitionCharge(current.status, to)) {
      throw new ConflictException(
        `A ${current.status.toLowerCase()} charge cannot become ${to.toLowerCase()}`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.bookingCharge.updateMany({
        where: { id, tenantId, status: current.status },
        data: { ...extra, status: to },
      });
      if (count !== 1) {
        throw new ConflictException(
          'This charge was just changed by someone else. Reload and try again.',
        );
      }
      await tx.bookingChargeEvent.create({
        data: {
          chargeId: id,
          tenantId,
          fromStatus: current.status,
          toStatus: to,
          actorId,
          note,
        },
      });
    });

    this.logger.log(
      `Charge ${id} ${current.status} -> ${to} by ${actorId ?? 'system'}`,
    );
    return this.prisma.bookingCharge.findFirstOrThrow({
      where: { id, tenantId },
      select: chargeSelect,
    });
  }

  /** Staff received the money (cash, card machine, transfer, ...). */
  async collect(
    tenantId: string,
    id: string,
    actorId: string | null,
    input: { method?: string; bookingPaymentId?: string; note?: string } = {},
  ): Promise<ChargeView> {
    let platformFeeAmount: number | undefined;
    if (input.bookingPaymentId) {
      const payment = await this.prisma.bookingPayment.findFirst({
        where: { id: input.bookingPaymentId, tenantId },
        select: { id: true, amount: true, platformFeeAmount: true },
      });
      if (!payment) throw new BadRequestException('Payment not found');
      // Record this charge's share of the platform take-rate fee.
      if ((payment.platformFeeAmount ?? 0) > 0) {
        const charge = await this.prisma.bookingCharge.findFirst({
          where: { id, tenantId },
          select: { amount: true },
        });
        if (charge) {
          platformFeeAmount = prorateFee(
            payment.platformFeeAmount,
            charge.amount,
            payment.amount,
          );
        }
      }
    }
    return this.transition(
      tenantId,
      id,
      'COLLECTED',
      actorId,
      input.note?.trim() || null,
      {
        collectedAt: new Date(),
        collectedBy: actorId,
        collectionMethod: input.method?.trim() || null,
        ...(input.bookingPaymentId
          ? { bookingPaymentId: input.bookingPaymentId }
          : {}),
        ...(platformFeeAmount !== undefined ? { platformFeeAmount } : {}),
      },
    );
  }

  /** Staff decided not to charge. A reason is required for the audit trail. */
  async waive(
    tenantId: string,
    id: string,
    actorId: string | null,
    reason: string,
  ): Promise<ChargeView> {
    if (!reason?.trim()) {
      throw new BadRequestException('A reason is required to waive a charge');
    }
    return this.transition(tenantId, id, 'WAIVED', actorId, reason.trim(), {
      waivedAt: new Date(),
      waivedBy: actorId,
    });
  }

  async markFailed(
    tenantId: string,
    id: string,
    actorId: string | null,
    note?: string,
  ): Promise<ChargeView> {
    return this.transition(
      tenantId,
      id,
      'FAILED',
      actorId,
      note?.trim() || null,
    );
  }

  /** Puts a failed charge back to PENDING so it can be collected again. */
  async reopen(
    tenantId: string,
    id: string,
    actorId: string | null,
    note?: string,
  ): Promise<ChargeView> {
    return this.transition(
      tenantId,
      id,
      'PENDING',
      actorId,
      note?.trim() || null,
    );
  }

  /** Records that a collected charge was given back. */
  async refund(
    tenantId: string,
    id: string,
    actorId: string | null,
    reason: string,
  ): Promise<ChargeView> {
    if (!reason?.trim()) {
      throw new BadRequestException('A reason is required to refund a charge');
    }
    return this.transition(tenantId, id, 'REFUNDED', actorId, reason.trim());
  }
}
