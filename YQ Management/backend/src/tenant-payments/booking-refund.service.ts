import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { type BookingRefund, Prisma } from '@prisma/client';
import Stripe from 'stripe';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { DomainEvents, PaymentRefundedEvent } from '../events/domain-events';
import { closeVisit, REFUNDED_IN_FULL } from '../visit/close-visit';
import { holdsMoneyFor } from '../visit/customer-cancel';
import { PrismaService } from '../prisma/prisma.service';
import type { RefundPaymentDto } from './dto/refund.dto';
import { PaystackService } from './paystack.service';

/**
 * What the provider said. `unknown` means the request may or may not have gone
 * through (timeout, 5xx): the money stays reserved until we have asked again.
 */
export type RefundOutcome =
  | { state: 'completed' | 'pending'; providerRefundId: string }
  | { state: 'failed'; message: string }
  | { state: 'unknown'; message: string };

type Provider = 'STRIPE' | 'PAYSTACK' | 'MANUAL';

type PaymentRow = Prisma.BookingPaymentGetPayload<{
  include: { paymentAccount: true };
}>;

/** Payments taken at the counter; staff hand the money back themselves. */
const MANUAL_TYPES = new Set([
  'CASH',
  'CARD_TERMINAL',
  'EFT',
  'OTHER',
  'OFFLINE',
  'OFFLINE_CASH',
  'MANUAL',
  'COUNTER',
]);

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
/** Stripe forgets idempotency keys after a day; never repeat a call later. */
const STRIPE_REPEAT_MS = 20 * HOUR_MS;
/** After this, a refund the provider has never heard of did not happen. */
const LOST_AFTER_MS = HOUR_MS;

@Injectable()
export class BookingRefundService {
  private readonly logger = new Logger(BookingRefundService.name);
  private readonly stripe?: Stripe;

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackService,
    private readonly events: EventEmitter2,
  ) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (key) this.stripe = new Stripe(key);
  }

  /**
   * Refunds part or all of a payment. The amount is reserved in the database
   * before any money moves, so refunds can never add up to more than was paid,
   * even when several are asked for at the same moment.
   */
  async refund(
    tenantId: string,
    paymentId: string,
    dto: RefundPaymentDto,
    userId?: string,
  ) {
    const payment = await this.prisma.bookingPayment.findUnique({
      where: { id: paymentId },
      include: { paymentAccount: true, _count: { select: { refunds: true } } },
    });
    if (!payment || payment.tenantId !== tenantId) {
      throw new BadRequestException('Payment not found');
    }

    if (dto.idempotencyKey) {
      const repeat = await this.findByKey(payment.id, dto.idempotencyKey);
      if (repeat) return this.replay(repeat, dto.amount);
    }
    if (
      payment.status !== 'SUCCEEDED' &&
      payment.status !== 'PARTIALLY_REFUNDED'
    ) {
      throw new BadRequestException(
        payment.status === 'REFUNDED'
          ? 'This payment has already been refunded in full'
          : 'Cannot refund a payment that has not succeeded',
      );
    }
    const left = payment.amount - payment.refundedAmount;
    const amount = dto.amount ?? left;
    if (amount <= 0 || amount > left) {
      throw new BadRequestException(
        `Only ${(left / 100).toFixed(2)} ${payment.currency} of this payment is left to refund`,
      );
    }
    if (dto.amount !== undefined && !dto.idempotencyKey) {
      throw new BadRequestException(
        'A part refund needs an idempotencyKey so it is never sent twice',
      );
    }

    const key = dto.idempotencyKey ?? `full-${payment._count.refunds}`;
    const provider = providerOf(payment);
    const { row, repeated } = await this.reserve(payment, {
      amount,
      key,
      provider,
      reason: dto.reason,
      userId,
    });
    if (repeated) return this.replay(row, dto.amount);

    const outcome = await this.send(payment, row);
    const settled = await this.apply(row, outcome);
    if (outcome.state === 'failed') {
      throw new BadRequestException(`Refund failed: ${outcome.message}`);
    }
    const result = await this.view(settled);
    if (outcome.state !== 'unknown' && result.refundedAmount >= result.amount) {
      await this.cancelVisit(payment.visitId);
    }
    return result;
  }

  private findByKey(bookingPaymentId: string, idempotencyKey: string) {
    return this.prisma.bookingRefund.findUnique({
      where: {
        bookingPaymentId_idempotencyKey: { bookingPaymentId, idempotencyKey },
      },
    });
  }

  private async replay(row: BookingRefund, amount?: number) {
    if (amount !== undefined && amount !== row.amount) {
      throw new ConflictException(
        'This refund was already sent with a different amount',
      );
    }
    if (row.status === 'FAILED') {
      throw new BadRequestException(`Refund failed: ${row.error ?? ''}`);
    }
    return this.view(row);
  }

  private async view(row: BookingRefund) {
    const payment = await this.prisma.bookingPayment.findUniqueOrThrow({
      where: { id: row.bookingPaymentId },
    });
    return {
      ...payment,
      refund: {
        id: row.id,
        amount: row.amount,
        currency: row.currency,
        status: row.status,
        provider: row.provider,
      },
    };
  }

  /** Takes the amount off what is left and records the refund, or neither. */
  private async reserve(
    payment: PaymentRow,
    r: {
      amount: number;
      key: string;
      provider: Provider;
      reason?: string;
      userId?: string;
    },
  ): Promise<{ row: BookingRefund; repeated: boolean }> {
    try {
      const row = await this.prisma.$transaction(async (db) => {
        // Insert first: a repeated key fails here before touching the amount.
        const created = await db.bookingRefund.create({
          data: {
            tenantId: payment.tenantId,
            bookingPaymentId: payment.id,
            amount: r.amount,
            currency: payment.currency,
            provider: r.provider,
            idempotencyKey: r.key,
            reason: r.reason,
            createdBy: r.userId,
          },
        });
        const { count } = await db.bookingPayment.updateMany({
          where: {
            id: payment.id,
            status: { in: ['SUCCEEDED', 'PARTIALLY_REFUNDED'] },
            refundedAmount: { lte: payment.amount - r.amount },
          },
          data: { refundedAmount: { increment: r.amount } },
        });
        if (count === 0) {
          throw new ConflictException(
            'Another refund was just made. Check what is left and try again.',
          );
        }
        return created;
      });
      return { row, repeated: false };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const row = await this.findByKey(payment.id, r.key);
        if (row) return { row, repeated: true };
      }
      throw e;
    }
  }

  private async send(
    payment: PaymentRow,
    row: BookingRefund,
  ): Promise<RefundOutcome> {
    if (row.provider === 'MANUAL') {
      return { state: 'completed', providerRefundId: row.id };
    }
    if (row.provider === 'PAYSTACK') {
      return this.paystack.createRefund({
        reference: payment.paystackReference as string,
        amount: row.amount,
        currency: row.currency,
        refundId: row.id,
      });
    }
    return this.sendToStripe(payment, row);
  }

  private async sendToStripe(
    payment: PaymentRow,
    row: BookingRefund,
  ): Promise<RefundOutcome> {
    if (!this.stripe) {
      return { state: 'failed', message: 'Stripe is not configured' };
    }
    try {
      const refund = await this.stripe.refunds.create(
        {
          payment_intent: payment.stripePaymentIntentId as string,
          amount: row.amount,
          reason: 'requested_by_customer',
          metadata: {
            refundId: row.id,
            note: (row.reason ?? '').slice(0, 400),
          },
        },
        {
          stripeAccount: payment.paymentAccount?.connectedAccountId as string,
          idempotencyKey: `booking-refund-${row.id}`,
        },
      );
      return stripeOutcome(refund);
    } catch (e) {
      const err = e as { statusCode?: number; message?: string };
      const message = err.message ?? 'Stripe did not answer';
      const refused =
        err.statusCode !== undefined &&
        err.statusCode >= 400 &&
        err.statusCode < 500 &&
        err.statusCode !== 409 &&
        err.statusCode !== 429;
      return { state: refused ? 'failed' : 'unknown', message };
    }
  }

  /** Saves an outcome. Safe to call again with the same or a later one. */
  private async apply(
    row: BookingRefund,
    outcome: RefundOutcome,
  ): Promise<BookingRefund> {
    // The first to write the provider's number tells the customer: the answer
    // to our call and the provider's own notice can arrive together.
    const { count: accepted } =
      'providerRefundId' in outcome
        ? await this.prisma.bookingRefund.updateMany({
            where: { id: row.id, status: 'PENDING', providerRefundId: null },
            data: { providerRefundId: outcome.providerRefundId },
          })
        : { count: 0 };
    if (outcome.state === 'failed') {
      await this.release(row, outcome.message);
    } else if (outcome.state === 'completed') {
      await this.complete(row, outcome.providerRefundId);
    } else {
      await this.prisma.bookingRefund.updateMany({
        where: { id: row.id, status: 'PENDING' },
        data:
          'providerRefundId' in outcome
            ? { providerRefundId: outcome.providerRefundId, error: null }
            : { error: outcome.message.slice(0, 500) },
      });
    }
    if (accepted) {
      this.events.emit(
        DomainEvents.PaymentRefunded,
        new PaymentRefundedEvent(row.bookingPaymentId, row.amount),
      );
    }
    return this.prisma.bookingRefund.findUniqueOrThrow({
      where: { id: row.id },
    });
  }

  private async complete(row: BookingRefund, providerRefundId: string) {
    await this.prisma.$transaction(async (db) => {
      const now = new Date();
      const { count } = await db.bookingRefund.updateMany({
        where: { id: row.id, status: 'PENDING' },
        data: {
          status: 'COMPLETED',
          providerRefundId,
          completedAt: now,
          error: null,
        },
      });
      if (count === 0) return;
      // The row lock taken here keeps two finishing refunds in order.
      const payment = await db.bookingPayment.update({
        where: { id: row.bookingPaymentId },
        data: { refundedAt: now, refundReason: row.reason },
      });
      const open = await db.bookingRefund.count({
        where: { bookingPaymentId: payment.id, status: 'PENDING' },
      });
      // A part refund stays SUCCEEDED: every balance in the app is the sum of
      // SUCCEEDED payments less refundedAmount, so another status would make
      // the whole payment vanish from it.
      if (open === 0 && payment.refundedAmount >= payment.amount) {
        await db.bookingPayment.update({
          where: { id: payment.id },
          data: { status: 'REFUNDED' },
        });
      }
    });
  }

  /** Gives the amount back to what is left; also undoes a late failure. */
  private async release(row: BookingRefund, message: string) {
    await this.prisma.$transaction(async (db) => {
      const { count } = await db.bookingRefund.updateMany({
        where: { id: row.id, status: { in: ['PENDING', 'COMPLETED'] } },
        data: {
          status: 'FAILED',
          error: message.slice(0, 500),
          completedAt: null,
        },
      });
      if (count === 0) return;
      await db.bookingPayment.update({
        where: { id: row.bookingPaymentId },
        data: { refundedAmount: { decrement: row.amount } },
      });
      await db.bookingPayment.updateMany({
        where: { id: row.bookingPaymentId, status: 'REFUNDED' },
        data: { status: 'SUCCEEDED' },
      });
    });
    this.logger.warn(`Refund ${row.id} failed: ${message}`);
  }

  /** Once all the money went back and nobody is being served, the booking ends. */
  private async cancelVisit(visitId: string | null) {
    if (!visitId || (await holdsMoneyFor(this.prisma, visitId))) return;
    await this.prisma.$transaction(async (tx) => {
      const visit = await tx.visit.findUnique({ where: { id: visitId } });
      if (
        !visit ||
        ['NO_SHOW', 'MISSED', 'IN_SERVICE'].includes(visit.currentState)
      )
        return;
      // The refund message already tells the customer.
      await closeVisit(tx, visit, 'CANCELLED', {
        data: { cancelReason: visit.cancelReason ?? REFUNDED_IN_FULL },
        quiet: true,
      });
    });
  }

  // ── Finding out how pending refunds ended ─────────────────────────────────

  /** From a signature-checked Stripe event. */
  async onStripeRefund(refund: Stripe.Refund): Promise<void> {
    const row = await this.prisma.bookingRefund.findFirst({
      where: {
        provider: 'STRIPE',
        OR: [
          { providerRefundId: refund.id },
          ...(refund.metadata?.refundId
            ? [{ id: refund.metadata.refundId }]
            : []),
        ],
      },
    });
    if (row) await this.apply(row, stripeOutcome(refund));
  }

  /** The notice only says where to look; Paystack is asked for the facts. */
  async onPaystackRefund(transactionReference: string): Promise<void> {
    const rows = await this.prisma.bookingRefund.findMany({
      where: {
        provider: 'PAYSTACK',
        status: { in: ['PENDING', 'COMPLETED'] },
        payment: { paystackReference: transactionReference },
      },
    });
    for (const row of rows) await this.reconcile(row);
  }

  @Cron(CronExpression.EVERY_10_MINUTES)
  @SingleInstance('BookingRefundService.reconcilePending', 570)
  async reconcilePending() {
    const rows = await this.prisma.bookingRefund.findMany({
      where: {
        status: 'PENDING',
        updatedAt: { lt: new Date(Date.now() - 5 * MINUTE_MS) },
      },
      orderBy: { updatedAt: 'asc' },
      take: 100,
    });
    for (const row of rows) {
      try {
        await this.reconcile(row);
      } catch (e) {
        this.logger.error(`Could not check refund ${row.id}`, e);
      }
    }
  }

  async reconcile(row: BookingRefund, now = new Date()): Promise<void> {
    const payment = await this.prisma.bookingPayment.findUniqueOrThrow({
      where: { id: row.bookingPaymentId },
      include: { paymentAccount: true },
    });
    const age = now.getTime() - row.createdAt.getTime();
    let found: RefundOutcome | null;

    if (row.provider === 'MANUAL') {
      found = { state: 'completed', providerRefundId: row.id };
    } else if (row.provider === 'PAYSTACK') {
      found = await this.paystack.findRefund({
        reference: payment.paystackReference as string,
        refundId: row.id,
        providerRefundId: row.providerRefundId,
      });
    } else {
      found = await this.findAtStripe(payment, row);
      // Same idempotency key, so this cannot pay out twice.
      if (!found && age < STRIPE_REPEAT_MS) {
        found = await this.sendToStripe(payment, row);
      }
    }
    if (!found) {
      if (row.providerRefundId || age < LOST_AFTER_MS) {
        await this.apply(row, {
          state: 'unknown',
          message: 'The provider has no record of this refund yet',
        });
        return;
      }
      found = {
        state: 'failed',
        message: 'The provider never received this refund. Please try again.',
      };
    }
    await this.apply(row, found);
  }

  private async findAtStripe(
    payment: PaymentRow,
    row: BookingRefund,
  ): Promise<RefundOutcome | null> {
    if (!this.stripe) throw new Error('Stripe is not configured');
    const options = {
      stripeAccount: payment.paymentAccount?.connectedAccountId as string,
    };
    if (row.providerRefundId) {
      return stripeOutcome(
        await this.stripe.refunds.retrieve(row.providerRefundId, {}, options),
      );
    }
    const list = await this.stripe.refunds.list(
      { payment_intent: payment.stripePaymentIntentId as string, limit: 100 },
      options,
    );
    const match = list.data.find((r) => r.metadata?.refundId === row.id);
    return match ? stripeOutcome(match) : null;
  }
}

/** Where the money came in, and so where it has to go back from. */
export function providerOf(payment: {
  stripePaymentIntentId: string | null;
  stripePaymentMethodType: string | null;
  paystackReference: string | null;
  paymentAccount: { connectedAccountId: string | null } | null;
}): Provider {
  const type = (payment.stripePaymentMethodType ?? '').toUpperCase();
  if (MANUAL_TYPES.has(type)) return 'MANUAL';
  if (payment.paystackReference) return 'PAYSTACK';
  if (
    payment.stripePaymentIntentId &&
    payment.paymentAccount?.connectedAccountId
  ) {
    return 'STRIPE';
  }
  return 'MANUAL';
}

function stripeOutcome(refund: Stripe.Refund): RefundOutcome {
  if (refund.status === 'failed' || refund.status === 'canceled') {
    return {
      state: 'failed',
      message: refund.failure_reason ?? `Stripe reports it ${refund.status}`,
    };
  }
  return {
    state: refund.status === 'succeeded' ? 'completed' : 'pending',
    providerRefundId: refund.id,
  };
}
