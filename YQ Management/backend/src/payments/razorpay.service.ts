import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  claimWebhookEvent,
  releaseWebhookEvent,
} from '../webhooks/processed-webhook.util';
import { FetchHttpClient, PAYMENTS_HTTP_CLIENT } from './http-client';
import type { HttpClient } from './http-client';
import { resolvePlanAmountMinor } from './plan-pricing';
import {
  activatePaidSubscription,
  applyDuePlanChange,
  metaOf,
  queueProviderCancellation,
  type SubscriptionMeta,
} from '../subscription/subscription-lifecycle';
import { rebalanceQuota } from '../subscription/quota';
import {
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from './providers/razorpay-signature.util';

const API = 'https://api.razorpay.com/v1';

export type RazorpayMode = 'order' | 'subscription';

/**
 * Razorpay rail (India, INR). Two flows, both priced from the plan price book:
 *  - order: one billing period paid once (UPI / cards / netbanking);
 *  - subscription: Razorpay-managed recurring billing (cards / e-mandate).
 * Webhooks are HMAC-SHA256 verified, deduplicated by x-razorpay-event-id and
 * update the Subscription row the same way the Stripe handlers do.
 */
@Injectable()
export class RazorpayService {
  private readonly logger = new Logger(RazorpayService.name);
  private readonly http: HttpClient;
  /** Razorpay plan ids already created, keyed by plan/currency/interval/amount. */
  private readonly rzpPlanCache = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(PAYMENTS_HTTP_CLIENT) http?: HttpClient,
  ) {
    this.http = http ?? new FetchHttpClient();
  }

  private get keyId() {
    return process.env.RAZORPAY_KEY_ID || '';
  }
  private get keySecret() {
    return process.env.RAZORPAY_KEY_SECRET || '';
  }
  private get webhookSecret() {
    return process.env.RAZORPAY_WEBHOOK_SECRET || '';
  }

  get isConfigured(): boolean {
    return Boolean(this.keyId && this.keySecret);
  }

  private async call(
    method: 'GET' | 'POST' | 'PATCH',
    path: string,
    body?: unknown,
  ): Promise<any> {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException('Razorpay is not configured');
    }
    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString(
      'base64',
    );
    const res = await this.http.request({
      method,
      url: `${API}${path}`,
      headers: { Authorization: `Basic ${auth}` },
      body,
    });
    if (res.status < 200 || res.status >= 300) {
      const msg = res.json?.error?.description || `HTTP ${res.status}`;
      this.logger.error(`Razorpay ${method} ${path} failed: ${msg}`);
      throw new BadRequestException(`Razorpay error: ${msg}`);
    }
    return res.json;
  }

  async createCheckout(
    tenantId: string,
    planId: string,
    billingInterval = 'monthly',
    currencyInput = 'INR',
    mode: RazorpayMode = 'order',
  ) {
    const currency = currencyInput.toUpperCase();
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) throw new BadRequestException('Plan not found');
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');

    const amount = await resolvePlanAmountMinor(
      this.prisma,
      plan,
      billingInterval,
      currency,
    );
    const txRef = `RZP-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const notes = { tenantId, planId, billingInterval, transactionRef: txRef };

    let providerId: string;
    if (mode === 'subscription') {
      const rzpPlanId = await this.ensureRazorpayPlan(
        plan.name,
        planId,
        billingInterval,
        currency,
        amount,
      );
      const sub = await this.call('POST', '/subscriptions', {
        plan_id: rzpPlanId,
        total_count: billingInterval === 'yearly' ? 10 : 120,
        customer_notify: 1,
        notes,
      });
      providerId = sub.id;
    } else {
      const order = await this.call('POST', '/orders', {
        amount,
        currency,
        receipt: txRef,
        notes,
      });
      providerId = order.id;
    }

    await this.prisma.transaction.create({
      data: {
        tenantId,
        planId,
        billingInterval,
        transactionRef: txRef,
        amount,
        currency,
        status: 'PENDING',
        rawProviderResponse: { provider: 'RAZORPAY', mode, providerId },
      },
    });

    return {
      provider: 'RAZORPAY',
      mode,
      keyId: this.keyId,
      orderId: mode === 'order' ? providerId : undefined,
      subscriptionId: mode === 'subscription' ? providerId : undefined,
      transactionReference: txRef,
      amount,
      currency,
      recurring: mode === 'subscription',
      name: `Qmova ${plan.name} Platform Plan`,
    };
  }

  private async ensureRazorpayPlan(
    name: string,
    planId: string,
    billingInterval: string,
    currency: string,
    amount: number,
  ): Promise<string> {
    const key = `${planId}:${currency}:${billingInterval}:${amount}`;
    const cached = this.rzpPlanCache.get(key);
    if (cached) return cached;
    const created = await this.call('POST', '/plans', {
      period: billingInterval === 'yearly' ? 'yearly' : 'monthly',
      interval: 1,
      item: {
        name: `Qmova ${name} (${billingInterval})`,
        amount,
        currency,
      },
      notes: { planId },
    });
    this.rzpPlanCache.set(key, created.id);
    return created.id;
  }

  /** Server-side check of the signature the Razorpay checkout hands the browser. */
  verifyCheckoutReturn(
    orderId: string,
    paymentId: string,
    signature: string,
  ): boolean {
    return verifyRazorpayCheckoutSignature(
      orderId,
      paymentId,
      signature,
      this.keySecret,
    );
  }

  async handleWebhook(
    rawBody: Buffer | string,
    signature: string | undefined,
    eventIdHeader?: string,
  ) {
    // Fail closed: without a secret nothing can be trusted, in any environment.
    if (!this.webhookSecret) {
      throw new ServiceUnavailableException(
        'RAZORPAY_WEBHOOK_SECRET is not configured',
      );
    }
    if (
      !verifyRazorpayWebhookSignature(rawBody, signature, this.webhookSecret)
    ) {
      this.logger.warn('Rejected Razorpay webhook with invalid signature');
      throw new BadRequestException('Invalid webhook signature');
    }
    let event: any;
    try {
      event = JSON.parse(
        typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8'),
      );
    } catch {
      throw new BadRequestException('Invalid JSON payload');
    }

    const eventId = eventIdHeader || this.fallbackEventId(event);
    if (!(await claimWebhookEvent(this.prisma, 'razorpay', eventId))) {
      return { received: true, duplicate: true };
    }
    try {
      await this.dispatch(event);
    } catch (err) {
      await releaseWebhookEvent(this.prisma, 'razorpay', eventId);
      throw err;
    }
    return { received: true };
  }

  private fallbackEventId(event: any): string | null {
    const p = event?.payload;
    const part =
      p?.payment?.entity?.id ||
      p?.subscription?.entity?.id ||
      p?.order?.entity?.id;
    return part && event?.event ? `${event.event}:${part}` : null;
  }

  private async dispatch(event: any) {
    const p = event?.payload ?? {};
    switch (event.event) {
      case 'order.paid':
        return this.onOrderPaid(p.order?.entity, p.payment?.entity);
      case 'subscription.activated':
        return this.onSubscriptionActivated(p.subscription?.entity);
      case 'subscription.charged':
        return this.onSubscriptionCharged(
          p.subscription?.entity,
          p.payment?.entity,
        );
      case 'subscription.halted':
      case 'subscription.pending':
        return this.markPastDue(p.subscription?.entity);
      case 'subscription.cancelled':
      case 'subscription.completed':
        return this.onSubscriptionEnded(p.subscription?.entity);
      case 'payment.failed':
        return this.onPaymentFailed(p.payment?.entity);
      default:
        this.logger.log(`Unhandled Razorpay event: ${event.event}`);
    }
  }

  // ── Changing a running subscription ───────────────────────────────────────

  async cancelSubscription(id: string, atPeriodEnd: boolean): Promise<void> {
    try {
      await this.call(
        'POST',
        `/subscriptions/${encodeURIComponent(id)}/cancel`,
        {
          cancel_at_cycle_end: atPeriodEnd ? 1 : 0,
        },
      );
    } catch (e) {
      // Already stopped counts as success; anything else must be reported.
      const current = await this.call(
        'GET',
        `/subscriptions/${encodeURIComponent(id)}`,
      ).catch(() => null);
      if (!['cancelled', 'completed', 'expired'].includes(current?.status)) {
        throw e;
      }
    }
  }

  /** New price from the next cycle on; the current cycle is untouched. */
  async changePriceAtRenewal(
    id: string,
    plan: { id: string; name: string },
    billingInterval: string,
    currency: string,
    amount: number,
  ): Promise<{ effectiveAt?: Date }> {
    const planId = await this.ensureRazorpayPlan(
      plan.name,
      plan.id,
      billingInterval,
      currency,
      amount,
    );
    const updated = await this.call(
      'PATCH',
      `/subscriptions/${encodeURIComponent(id)}`,
      { plan_id: planId, schedule_change_at: 'cycle_end' },
    );
    return { effectiveAt: this.cycleOf(updated)?.end };
  }

  async undoPriceChange(id: string): Promise<void> {
    await this.call(
      'POST',
      `/subscriptions/${encodeURIComponent(id)}/cancel_scheduled_changes`,
    );
  }

  private cycleOf(sub: any): { start: Date; end: Date } | undefined {
    const start = Number(sub?.current_start);
    const end = Number(sub?.current_end);
    if (!start || !end) return undefined;
    return { start: new Date(start * 1000), end: new Date(end * 1000) };
  }

  /** Marks the payment settled and switches the plan on, both or neither. */
  private async settle(
    input: {
      tenantId: string;
      planId: string;
      billingInterval: string;
      metadata: SubscriptionMeta;
      kind: 'purchase' | 'renewal';
      period?: { start: Date; end: Date };
      stackOnCurrentPeriod?: boolean;
    },
    claimPayment: (db: Prisma.TransactionClient) => Promise<boolean>,
  ): Promise<boolean> {
    const applied = await this.prisma.$transaction(async (db) => {
      if (!(await claimPayment(db))) return false;
      await activatePaidSubscription(db, { ...input, provider: 'RAZORPAY' });
      return true;
    });
    if (applied) await this.refreshQuota(input.tenantId);
    return applied;
  }

  private async onOrderPaid(order: any, payment: any) {
    const notes = order?.notes ?? {};
    const { tenantId, planId, transactionRef } = notes;
    if (!tenantId || !planId || !transactionRef) {
      this.logger.warn('Razorpay order.paid missing notes; ignored');
      return;
    }
    const tx = await this.prisma.transaction.findUnique({
      where: { transactionRef },
    });
    if (!tx || tx.tenantId !== tenantId) {
      this.logger.warn(`Razorpay order.paid for unknown ref ${transactionRef}`);
      return;
    }
    if (tx.status === 'COMPLETE') return;
    const paid = Number(order?.amount_paid ?? payment?.amount);
    if (!Number.isInteger(paid) || paid !== tx.amount) {
      this.logger.error(
        `Razorpay amount mismatch for ${transactionRef}: ${paid} vs ${tx.amount}`,
      );
      throw new BadRequestException('Amount mismatch');
    }
    await this.settle(
      {
        tenantId,
        planId,
        billingInterval:
          notes.billingInterval || tx.billingInterval || 'monthly',
        kind: 'purchase',
        stackOnCurrentPeriod: true,
        metadata: {
          recurring: false,
          razorpayPaymentId: payment?.id,
          currency: tx.currency,
        },
      },
      async (db) => {
        const { count } = await db.transaction.updateMany({
          where: { transactionRef, status: { not: 'COMPLETE' } },
          data: {
            status: 'COMPLETE',
            rawProviderResponse: {
              provider: 'RAZORPAY',
              orderId: order?.id,
              paymentId: payment?.id,
            },
          },
        });
        return count > 0;
      },
    );
  }

  private async onSubscriptionActivated(sub: any) {
    const notes = sub?.notes ?? {};
    if (!notes.tenantId || !notes.planId) {
      this.logger.warn('Razorpay subscription.activated missing notes');
      return;
    }
    const applied = await this.settle(
      {
        tenantId: notes.tenantId,
        planId: notes.planId,
        billingInterval: notes.billingInterval || 'monthly',
        kind: 'purchase',
        period: this.cycleOf(sub),
        metadata: {
          recurring: true,
          razorpaySubscriptionId: sub.id,
          currency: 'INR',
        },
      },
      async (db) => {
        if (!notes.transactionRef) return true;
        const { count } = await db.transaction.updateMany({
          where: {
            transactionRef: notes.transactionRef,
            status: { not: 'COMPLETE' },
          },
          data: { status: 'COMPLETE' },
        });
        return count > 0;
      },
    );
    if (applied || (await this.isCurrent(sub))) return;
    // Bought earlier and since replaced: it must not switch the old plan back
    // on, and it should have stopped charging already.
    this.logger.error(
      `Replaced Razorpay subscription ${sub.id} is still active; stopping it`,
    );
    await queueProviderCancellation(
      this.prisma,
      notes.tenantId,
      [{ provider: 'RAZORPAY', id: sub.id }],
      'Still active after being replaced',
    );
  }

  private async onSubscriptionCharged(sub: any, payment: any) {
    const notes = sub?.notes ?? {};
    if (!notes.tenantId || !notes.planId) return;
    const existing = await this.prisma.subscription.findUnique({
      where: { tenantId: notes.tenantId },
    });
    const meta: any = existing?.metadata ?? {};
    // The first charge is applied by subscription.activated; later ones renew.
    if (!existing || meta.razorpaySubscriptionId !== sub.id) {
      return this.onSubscriptionActivated(sub);
    }
    if (!payment?.id) return;
    if (Number(sub.paid_count) === 1) {
      // The checkout payment, already applied by subscription.activated.
      if (notes.transactionRef) {
        await this.prisma.transaction.updateMany({
          where: {
            transactionRef: notes.transactionRef,
            tenantId: notes.tenantId,
          },
          data: {
            rawProviderResponse: {
              provider: 'RAZORPAY',
              paymentId: payment.id,
              razorpaySubscriptionId: sub.id,
            },
          },
        });
      }
      return;
    }
    if (existing.status !== 'ACTIVE' && existing.status !== 'PAST_DUE') {
      // The plan has ended here but the customer was still charged.
      this.logger.error(
        `Razorpay charged ${payment.id} for ${existing.status} subscription ${existing.id}; stopping it. The payment needs a refund.`,
      );
      await queueProviderCancellation(
        this.prisma,
        notes.tenantId,
        [{ provider: 'RAZORPAY', id: sub.id }],
        `Charged after the plan was ${existing.status}`,
      );
      return;
    }
    const now = new Date();
    await this.prisma.$transaction(async (db) => {
      const change = await applyDuePlanChange(db, existing, now);
      // Not notes.planId: that is the plan first bought, not the current one.
      const planId = change?.planId ?? existing.planId;
      const { count } = await db.transaction.createMany({
        data: [
          {
            tenantId: notes.tenantId,
            planId,
            billingInterval: existing.billingInterval,
            transactionRef: `RZP-RENEW-${payment.id}`,
            amount: Number(payment.amount) || 0,
            currency: String(payment.currency || 'INR').toUpperCase(),
            status: 'COMPLETE',
            rawProviderResponse: {
              provider: 'RAZORPAY',
              paymentId: payment.id,
              razorpaySubscriptionId: sub.id,
              autoRenewal: true,
            },
          },
        ],
        skipDuplicates: true,
      });
      if (count === 0) return;
      await activatePaidSubscription(db, {
        tenantId: notes.tenantId,
        planId,
        billingInterval: existing.billingInterval,
        provider: 'RAZORPAY',
        kind: 'renewal',
        period: this.cycleOf(sub),
        now,
        metadata: { recurring: true, razorpaySubscriptionId: sub.id },
      });
    });
    await this.refreshQuota(notes.tenantId);
  }

  /** Quota freezes follow the plan. A failure here must not undo a payment. */
  private async refreshQuota(tenantId: string) {
    try {
      await rebalanceQuota(this.prisma, tenantId);
    } catch (e) {
      this.logger.error(
        `Quota refresh failed for ${tenantId}: ${(e as Error).message}`,
      );
    }
  }

  /** Events of a replaced Razorpay subscription must not touch the new one. */
  private async isCurrent(sub: any): Promise<boolean> {
    if (!sub?.id || !sub.notes?.tenantId) return false;
    const row = await this.prisma.subscription.findUnique({
      where: { tenantId: sub.notes.tenantId },
      select: { metadata: true },
    });
    return metaOf(row?.metadata).razorpaySubscriptionId === sub.id;
  }

  private async markPastDue(sub: any) {
    if (!(await this.isCurrent(sub))) return;
    // Notices can arrive late or out of order: by now it may be paid.
    const current = await this.call('GET', `/subscriptions/${sub.id}`);
    if (current?.status === 'active') return;
    await this.prisma.subscription.updateMany({
      where: { tenantId: sub.notes.tenantId, status: 'ACTIVE' },
      data: { status: 'PAST_DUE' },
    });
  }

  private async onPaymentFailed(payment: any) {
    const ref = payment?.notes?.transactionRef;
    if (ref) {
      await this.prisma.transaction.updateMany({
        where: { transactionRef: ref, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
    }
  }

  private async onSubscriptionEnded(sub: any) {
    if (!(await this.isCurrent(sub))) return;
    const row = await this.prisma.subscription.findUnique({
      where: { tenantId: sub.notes.tenantId },
    });
    // "Cancel at cycle end" is confirmed early; keep the time already paid for.
    if (row?.cancelAtPeriodEnd && row.currentPeriodEnd > new Date()) return;
    await this.prisma.subscription.updateMany({
      where: { tenantId: sub.notes.tenantId, status: { not: 'CANCELLED' } },
      data: { status: 'CANCELLED', endedAt: new Date(), nextBillingDate: null },
    });
  }
}
