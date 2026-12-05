import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  claimWebhookEvent,
  releaseWebhookEvent,
} from '../webhooks/processed-webhook.util';
import { FetchHttpClient, PAYMENTS_HTTP_CLIENT } from './http-client';
import type { HttpClient } from './http-client';
import { addBillingPeriod, resolvePlanAmountMinor } from './plan-pricing';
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
    method: 'GET' | 'POST',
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

  /** Activate or extend a tenant subscription (upgrade-aware, trial cleared). */
  private async activate(
    tenantId: string,
    planId: string,
    billingInterval: string,
    metaPatch: Record<string, unknown>,
    renewal: boolean,
  ) {
    const now = new Date();
    const end = addBillingPeriod(now, billingInterval);
    const existing = await this.prisma.subscription.findUnique({
      where: { tenantId },
    });
    const meta: Record<string, any> = {
      ...((existing?.metadata as any) || {}),
      ...metaPatch,
      provider: 'RAZORPAY',
    };
    if (existing && existing.planId !== planId) {
      meta.upgradedFrom = existing.planId;
      meta.upgradedAt = now.toISOString();
    } else if (renewal) {
      meta.lastRenewedAt = now.toISOString();
    } else {
      meta.activatedAt = now.toISOString();
    }
    const data = {
      planId,
      status: 'ACTIVE' as const,
      billingInterval,
      currentPeriodStart: now,
      currentPeriodEnd: end,
      nextBillingDate: end,
      trialStartDate: null,
      trialEndDate: null,
      metadata: meta,
    };
    await this.prisma.subscription.upsert({
      where: { tenantId },
      update: data,
      create: { tenantId, ...data },
    });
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
    await this.prisma.transaction.update({
      where: { id: tx.id },
      data: {
        status: 'COMPLETE',
        rawProviderResponse: {
          provider: 'RAZORPAY',
          orderId: order?.id,
          paymentId: payment?.id,
        },
      },
    });
    await this.activate(
      tenantId,
      planId,
      notes.billingInterval || tx.billingInterval || 'monthly',
      {
        recurring: false,
        razorpayPaymentId: payment?.id,
        currency: tx.currency,
      },
      false,
    );
  }

  private async onSubscriptionActivated(sub: any) {
    const notes = sub?.notes ?? {};
    if (!notes.tenantId || !notes.planId) {
      this.logger.warn('Razorpay subscription.activated missing notes');
      return;
    }
    if (notes.transactionRef) {
      await this.prisma.transaction.updateMany({
        where: { transactionRef: notes.transactionRef, status: 'PENDING' },
        data: { status: 'COMPLETE' },
      });
    }
    await this.activate(
      notes.tenantId,
      notes.planId,
      notes.billingInterval || 'monthly',
      { recurring: true, razorpaySubscriptionId: sub.id },
      false,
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
    await this.prisma.transaction.create({
      data: {
        tenantId: notes.tenantId,
        planId: notes.planId,
        billingInterval: notes.billingInterval || 'monthly',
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
    });
    await this.activate(
      notes.tenantId,
      notes.planId,
      notes.billingInterval || 'monthly',
      { recurring: true, razorpaySubscriptionId: sub.id },
      true,
    );
  }

  private async markPastDue(sub: any) {
    const tenantId = sub?.notes?.tenantId;
    if (!tenantId) return;
    await this.prisma.subscription.updateMany({
      where: { tenantId, status: 'ACTIVE' },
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
    const tenantId = sub?.notes?.tenantId;
    if (!tenantId) return;
    await this.prisma.subscription.updateMany({
      where: { tenantId },
      data: { status: 'CANCELLED', endedAt: new Date() },
    });
  }
}
