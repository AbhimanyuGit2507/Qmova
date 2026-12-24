import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  claimWebhookEvent,
  releaseWebhookEvent,
} from '../webhooks/processed-webhook.util';
import { FetchHttpClient, PAYMENTS_HTTP_CLIENT } from './http-client';
import type { HttpClient } from './http-client';
import { resolvePlanAmountMinor } from './plan-pricing';
import {
  decideAfterFailure,
  DunningConfig,
  dunningConfigFromEnv,
} from './dunning';
import {
  activatePaidSubscription,
  applyDuePlanChange,
  isComplimentary,
  metaOf,
} from '../subscription/subscription-lifecycle';
import { rebalanceQuota } from '../subscription/quota';

const API = process.env.PAYSTACK_API_URL || 'https://api.paystack.co';
export const SUB_REF_PREFIX = 'qmova_sub_';
export const RENEW_REF_PREFIX = 'qmova_renew_';

export const isPlatformReference = (reference: unknown): boolean =>
  typeof reference === 'string' &&
  (reference.startsWith(SUB_REF_PREFIX) ||
    reference.startsWith(RENEW_REF_PREFIX));

type PaystackAnswer = { status: number; json: any };

/** Only a clear "no" is a failure: anything else may still take the money. */
function chargeOutcome(res: PaystackAnswer): 'success' | 'failed' | 'unknown' {
  const ok = res.status >= 200 && res.status < 300;
  const status = res.json?.data?.status;
  if (ok && status === 'success') return 'success';
  if (ok && ['failed', 'abandoned', 'reversed'].includes(status))
    return 'failed';
  if (ok) return res.json?.status === false ? 'failed' : 'unknown';
  if ([0, 401, 403, 408, 429].includes(res.status) || res.status >= 500)
    return 'unknown';
  return /duplicate/i.test(res.json?.message ?? '') ? 'unknown' : 'failed';
}

const isUnknownReference = (res: PaystackAnswer) =>
  [400, 404].includes(res.status) && /not found/i.test(res.json?.message ?? '');

export interface RenewalRunSummary {
  due: number;
  renewed: number;
  retryScheduled: number;
  suspended: number;
  pending: number;
  cancelled: number;
}

/**
 * South Africa recurring platform billing on Paystack (the SA card provider
 * already used for tenant payouts). The first payment is a normal hosted
 * checkout; its reusable authorization is stored on the subscription, and a
 * scheduled job charges it each period (charge_authorization). Failures follow
 * the dunning schedule: PAST_DUE while retrying, EXPIRED once attempts run out.
 * Ozow remains the one-off pay-by-bank option.
 */
@Injectable()
export class PaystackBillingService {
  private readonly logger = new Logger(PaystackBillingService.name);
  private readonly http: HttpClient;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(PAYMENTS_HTTP_CLIENT) http?: HttpClient,
  ) {
    this.http = http ?? new FetchHttpClient();
  }

  private get secretKey() {
    return process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET || '';
  }
  private get frontendUrl() {
    return (
      process.env.FRONTEND_URL ||
      (process.env.NODE_ENV === 'production'
        ? 'https://qmova.yqbuddy.com'
        : 'http://localhost:3001')
    );
  }

  get isConfigured() {
    return this.secretKey.length > 5;
  }

  private async call(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<any> {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException('Paystack is not configured');
    }
    const res = await this.http.request({
      method,
      url: `${API}${path}`,
      headers: { Authorization: `Bearer ${this.secretKey}` },
      body,
    });
    return res;
  }

  async createCheckout(
    tenantId: string,
    planId: string,
    billingInterval = 'monthly',
    currencyInput = 'ZAR',
    customerEmail?: string,
  ) {
    const currency = currencyInput.toUpperCase();
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) throw new BadRequestException('Plan not found');
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        users: {
          where: { role: { in: ['OWNER', 'ADMIN', 'SUPER_ADMIN'] } },
          take: 1,
        },
      },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const email = customerEmail || tenant.users?.[0]?.email;
    if (!email) throw new BadRequestException('A billing email is required');

    const amount = await resolvePlanAmountMinor(
      this.prisma,
      plan,
      billingInterval,
      currency,
    );
    const reference = `${SUB_REF_PREFIX}${Date.now()}_${crypto
      .randomBytes(4)
      .toString('hex')}`;

    await this.prisma.transaction.create({
      data: {
        tenantId,
        planId,
        billingInterval,
        transactionRef: reference,
        amount,
        currency,
        status: 'PENDING',
        rawProviderResponse: { provider: 'PAYSTACK', mode: 'subscription' },
      },
    });

    const res = await this.call('POST', '/transaction/initialize', {
      email,
      amount,
      currency,
      reference,
      callback_url: `${this.frontendUrl}/dashboard/settings/billing?status=success&ref=${reference}`,
      channels: ['card'], // only cards yield a reusable authorization
      metadata: {
        kind: 'platform_subscription',
        tenantId,
        planId,
        billingInterval,
      },
    });
    if (res.status < 200 || res.status >= 300 || !res.json?.status) {
      await this.prisma.transaction.updateMany({
        where: { transactionRef: reference },
        data: { status: 'FAILED' },
      });
      throw new BadRequestException(
        `Paystack error: ${res.json?.message || `HTTP ${res.status}`}`,
      );
    }
    const url = res.json.data.authorization_url;
    return {
      url,
      paymentUrl: url,
      checkoutUrl: url,
      transactionReference: reference,
      provider: 'PAYSTACK',
      currency,
      amount: (amount / 100).toFixed(2),
      recurring: true,
    };
  }

  // ── Webhook ───────────────────────────────────────────────────────────────

  async handleWebhook(rawBody: Buffer | string, signature?: string) {
    if (!this.secretKey) {
      throw new ServiceUnavailableException('Paystack is not configured');
    }
    const expected = crypto
      .createHmac('sha512', this.secretKey)
      .update(rawBody)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(signature ?? ''), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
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
    if (event?.event !== 'charge.success') return { received: true };
    const data = event.data ?? {};
    const ref: string = data.reference ?? '';
    if (!isPlatformReference(ref)) {
      return { received: true }; // not a platform billing charge
    }
    const eventId = `charge.success:${data.id ?? ref}`;
    if (!(await claimWebhookEvent(this.prisma, 'paystack-platform', eventId))) {
      return { received: true, duplicate: true };
    }
    try {
      await this.applyChargeSuccess(data);
    } catch (err) {
      await releaseWebhookEvent(this.prisma, 'paystack-platform', eventId);
      throw err;
    }
    return { received: true };
  }

  /** Browser-return fallback: confirm a reference with Paystack and apply it. */
  async verifyReference(tenantId: string, reference: string) {
    const tx = await this.prisma.transaction.findUnique({
      where: { transactionRef: reference },
    });
    if (!tx || tx.tenantId !== tenantId) {
      throw new NotFoundException('Transaction not found');
    }
    if (tx.status === 'COMPLETE') return { status: 'COMPLETE' };
    const res = await this.call(
      'GET',
      `/transaction/verify/${encodeURIComponent(reference)}`,
    );
    const data = res.json?.data;
    if (data?.status === 'success') {
      await this.applyChargeSuccess(data);
      return { status: 'COMPLETE' };
    }
    return { status: tx.status };
  }

  /**
   * Idempotent: a COMPLETE transaction is never applied twice, so the webhook,
   * the browser-return verify and the renewal job can all race safely.
   */
  async applyChargeSuccess(data: any, now = new Date()): Promise<boolean> {
    const ref: string = data?.reference;
    const tx = ref
      ? await this.prisma.transaction.findUnique({
          where: { transactionRef: ref },
        })
      : null;
    if (!tx) {
      this.logger.warn(`Paystack success for unknown reference ${ref}`);
      return false;
    }
    if (tx.status === 'COMPLETE') return false;
    if (
      Number(data.amount) !== tx.amount ||
      String(data.currency || '').toUpperCase() !== tx.currency.toUpperCase()
    ) {
      this.logger.error(
        `Paystack amount/currency mismatch for ${ref}: ${data.amount} ${data.currency} vs ${tx.amount} ${tx.currency}`,
      );
      throw new BadRequestException('Amount mismatch');
    }
    if (!tx.planId) return false;

    const planId = tx.planId;
    const renewal = ref.startsWith(RENEW_REF_PREFIX);
    const auth = data.authorization;
    const activated = await this.prisma.$transaction(async (db) => {
      const { count } = await db.transaction.updateMany({
        where: { transactionRef: ref, status: { not: 'COMPLETE' } },
        data: {
          status: 'COMPLETE',
          rawProviderResponse: {
            provider: 'PAYSTACK',
            paystackId: data.id,
            reference: ref,
          },
        },
      });
      if (count === 0) return false;
      const existing = await db.subscription.findUnique({
        where: { tenantId: tx.tenantId },
        select: { metadata: true },
      });
      const stored = metaOf(existing?.metadata).paystack as
        { authorizationCode?: string; email?: string } | undefined;
      const card =
        auth?.reusable && auth.authorization_code
          ? {
              authorizationCode: auth.authorization_code,
              email: data.customer?.email ?? stored?.email,
              last4: auth.last4,
              brand: auth.brand,
            }
          : stored;
      await activatePaidSubscription(db, {
        tenantId: tx.tenantId,
        planId,
        billingInterval: tx.billingInterval || 'monthly',
        provider: 'PAYSTACK',
        kind: renewal ? 'renewal' : 'purchase',
        stackOnCurrentPeriod: !renewal,
        now,
        metadata: {
          currency: tx.currency,
          recurring: Boolean(card?.authorizationCode),
          ...(card ? { paystack: card } : {}),
        },
      });
      return true;
    });
    if (activated) {
      try {
        await rebalanceQuota(this.prisma, tx.tenantId);
      } catch (e) {
        this.logger.error(
          `Quota refresh failed for ${tx.tenantId}: ${(e as Error).message}`,
        );
      }
    }
    return activated;
  }

  // ── Scheduled renewals ────────────────────────────────────────────────────

  async runDueRenewals(
    now = new Date(),
    config: DunningConfig = dunningConfigFromEnv(),
  ): Promise<RenewalRunSummary> {
    const summary: RenewalRunSummary = {
      due: 0,
      renewed: 0,
      retryScheduled: 0,
      suspended: 0,
      pending: 0,
      cancelled: 0,
    };
    const subs = await this.prisma.subscription.findMany({
      where: {
        status: { in: ['ACTIVE', 'PAST_DUE'] },
        nextBillingDate: { lte: now },
        metadata: { path: ['provider'], equals: 'PAYSTACK' },
      },
      take: 200,
      orderBy: { nextBillingDate: 'asc' },
    });

    for (const sub of subs) {
      const meta: Record<string, any> = (sub.metadata as any) || {};
      const nextAt = meta.dunning?.nextAttemptAt
        ? new Date(meta.dunning.nextAttemptAt)
        : null;
      if (nextAt && nextAt > now) continue; // waiting for the next retry slot
      if (isComplimentary(meta)) continue; // a free grant is never charged
      summary.due++;
      try {
        if (sub.cancelAtPeriodEnd) {
          await this.prisma.subscription.update({
            where: { id: sub.id },
            data: { status: 'CANCELLED', endedAt: now },
          });
          summary.cancelled++;
          continue;
        }
        // A downgrade asked for earlier starts with this renewal's price.
        const change = await applyDuePlanChange(this.prisma, sub, now);
        const due = change
          ? await this.prisma.subscription.findUniqueOrThrow({
              where: { id: sub.id },
            })
          : sub;
        const outcome = await this.attemptRenewal(
          due,
          change ? metaOf(due.metadata) : meta,
          now,
          config,
        );
        summary[outcome]++;
      } catch (err: any) {
        this.logger.error(`Renewal for ${sub.id} errored: ${err.message}`);
      }
    }
    return summary;
  }

  private async attemptRenewal(
    sub: any,
    meta: Record<string, any>,
    now: Date,
    config: DunningConfig,
  ): Promise<'renewed' | 'retryScheduled' | 'suspended' | 'pending'> {
    const priorFailures: number = meta.dunning?.attempt ?? 0;
    const attemptNo = priorFailures + 1;
    const periodKey = new Date(sub.currentPeriodEnd).getTime();
    const reference = `${RENEW_REF_PREFIX}${sub.id}_${periodKey}_${attemptNo}`;
    const auth = meta.paystack;
    if (!auth?.authorizationCode || !auth?.email) {
      return this.recordFailure(
        sub,
        meta,
        attemptNo,
        now,
        config,
        'no stored card',
      );
    }

    const plan = await this.prisma.plan.findUnique({
      where: { id: sub.planId },
    });
    if (!plan) throw new Error(`Plan ${sub.planId} missing`);
    const currency = String(meta.currency || 'ZAR').toUpperCase();
    const amount = await resolvePlanAmountMinor(
      this.prisma,
      plan,
      sub.billingInterval || 'monthly',
      currency,
    );

    const fail = async (reason: string) => {
      await this.prisma.transaction.updateMany({
        where: { transactionRef: reference, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
      return this.recordFailure(sub, meta, attemptNo, now, config, reason);
    };

    // The unique transactionRef is the idempotency key across workers.
    try {
      await this.prisma.transaction.create({
        data: {
          tenantId: sub.tenantId,
          planId: sub.planId,
          billingInterval: sub.billingInterval || 'monthly',
          transactionRef: reference,
          amount,
          currency,
          status: 'PENDING',
          rawProviderResponse: {
            provider: 'PAYSTACK',
            autoRenewal: true,
            attempt: attemptNo,
          },
        },
      });
    } catch (e: any) {
      if (e?.code !== 'P2002') throw e;
      // Already attempted: resolve from Paystack instead of charging twice.
      const v = await this.ask(
        'GET',
        `/transaction/verify/${encodeURIComponent(reference)}`,
      );
      const earlier = chargeOutcome(v);
      if (earlier === 'success') {
        await this.applyChargeSuccess(v.json.data, now);
        return 'renewed';
      }
      // Not known to Paystack: it never arrived, so it is safe to send now.
      if (!isUnknownReference(v)) {
        if (earlier === 'failed') {
          return fail(v.json?.data?.gateway_response || 'charge failed');
        }
        return this.holdRenewal(sub, meta, priorFailures, now);
      }
    }

    const res = await this.ask('POST', '/transaction/charge_authorization', {
      authorization_code: auth.authorizationCode,
      email: auth.email,
      amount,
      currency,
      reference,
      metadata: {
        kind: 'platform_subscription',
        tenantId: sub.tenantId,
        planId: sub.planId,
        renewal: true,
      },
    });
    const data = res.json?.data;
    const outcome = chargeOutcome(res);
    if (outcome === 'success') {
      await this.applyChargeSuccess(data, now);
      return 'renewed';
    }
    if (outcome === 'unknown') {
      return this.holdRenewal(sub, meta, priorFailures, now);
    }
    return fail(
      data?.gateway_response || res.json?.message || `HTTP ${res.status}`,
    );
  }

  /** Like call, but no answer comes back as status 0 instead of an error. */
  private async ask(method: 'GET' | 'POST', path: string, body?: unknown) {
    try {
      return await this.call(method, path, body);
    } catch (e) {
      if (e instanceof ServiceUnavailableException) throw e;
      return { status: 0, json: null };
    }
  }

  /**
   * The card may have been charged. The attempt number stays, so the next look
   * asks about this same charge and never sends a second one. A webhook can
   * settle it sooner.
   */
  private async holdRenewal(
    sub: any,
    meta: Record<string, any>,
    priorFailures: number,
    now: Date,
  ): Promise<'pending'> {
    this.logger.warn(`Renewal of ${sub.id} is not confirmed yet`);
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        metadata: {
          ...meta,
          dunning: {
            ...(meta.dunning || {}),
            attempt: priorFailures,
            nextAttemptAt: new Date(now.getTime() + 86_400_000).toISOString(),
          },
        },
      },
    });
    return 'pending';
  }

  private async recordFailure(
    sub: any,
    meta: Record<string, any>,
    attemptNo: number,
    now: Date,
    config: DunningConfig,
    reason: string,
  ): Promise<'retryScheduled' | 'suspended'> {
    const decision = decideAfterFailure(attemptNo, now, config);
    if (decision.action === 'SUSPEND') {
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: {
          status: 'EXPIRED',
          metadata: {
            ...meta,
            suspendedAt: now.toISOString(),
            dunning: {
              attempt: attemptNo,
              lastFailureAt: now.toISOString(),
              lastFailureReason: reason,
            },
          },
        },
      });
      this.logger.warn(
        `Subscription ${sub.id} suspended after ${attemptNo} failed renewals (${reason})`,
      );
      return 'suspended';
    }
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: 'PAST_DUE',
        metadata: {
          ...meta,
          dunning: {
            attempt: attemptNo,
            lastFailureAt: now.toISOString(),
            lastFailureReason: reason,
            nextAttemptAt: decision.nextAttemptAt.toISOString(),
          },
        },
      },
    });
    return 'retryScheduled';
  }
}
