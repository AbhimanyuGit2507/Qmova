import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  claimWebhookEvent,
  releaseWebhookEvent,
} from '../webhooks/processed-webhook.util';
import { EmailService } from '../email/email.service';
import {
  activatePaidSubscription,
  applyDuePlanChange,
  queueProviderCancellation,
  scheduledChangeOf,
} from '../subscription/subscription-lifecycle';
import { rebalanceQuota } from '../subscription/quota';
import Stripe from 'stripe';

@Injectable()
export class StripeSubscriptionService {
  private readonly logger = new Logger(StripeSubscriptionService.name);
  private readonly stripe?: Stripe;
  private readonly isConfigured: boolean;
  private readonly webhookSecret: string;
  private readonly frontendUrl: string;

  // Tier pricing in USD cents: Basic $49/mo, Growth $99/mo, Plus $149/mo, Enterprise $499/mo
  // Annual plans include a 10% discount ($490, $990, $1490, $4990)
  private readonly TIER_PRICES_USD: Record<
    string,
    { monthly: number; yearly: number }
  > = {
    basic: { monthly: 4900, yearly: 49000 },
    growth: { monthly: 9900, yearly: 99000 },
    plus: { monthly: 14900, yearly: 149000 },
    premium: { monthly: 14900, yearly: 149000 },
    standard: { monthly: 4900, yearly: 49000 },
    enterprise: { monthly: 49900, yearly: 499000 },
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
  ) {
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    this.webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
    this.frontendUrl =
      process.env.FRONTEND_URL ||
      (process.env.NODE_ENV === 'production'
        ? 'https://qmova.yqbuddy.com'
        : 'http://localhost:3001');

    if (stripeKey && !stripeKey.includes('placeholder')) {
      this.stripe = new Stripe(stripeKey, {
        apiVersion: '2025-02-24.acacia' as any,
      });
      this.isConfigured = true;
      this.logger.log('Stripe Platform Subscription Service initialized.');
    } else {
      this.isConfigured = false;
      this.logger.warn(
        'STRIPE_SECRET_KEY not configured. Running Stripe Platform Service in fallback mode.',
      );
    }
  }

  /**
   * Determine USD price in cents for a given plan and billing interval.
   */
  getUsdPriceInCents(planName: string, billingInterval: string): number {
    const key = (planName || 'basic').toLowerCase().trim();
    let tier = this.TIER_PRICES_USD[key];
    if (!tier) {
      if (key.includes('enterprise')) tier = this.TIER_PRICES_USD.enterprise;
      else if (key.includes('plus') || key.includes('premium'))
        tier = this.TIER_PRICES_USD.plus;
      else if (key.includes('growth')) tier = this.TIER_PRICES_USD.growth;
      else tier = this.TIER_PRICES_USD.basic;
    }
    return billingInterval === 'yearly' ? tier.yearly : tier.monthly;
  }

  /**
   * What the plan costs in a currency, in minor units. The plan's price book is
   * the source of truth; the built-in USD table only covers plans that have no
   * USD row yet, so existing workspaces keep their prices.
   */
  async resolveAmountInCents(
    plan: { id: string; name: string },
    billingInterval: string,
    currency: string,
  ): Promise<number> {
    const row = await this.prisma.planPrice.findUnique({
      where: { planId_currency: { planId: plan.id, currency } },
    });
    if (row) {
      if (billingInterval === 'yearly') {
        return row.annualPrice > 0 ? row.annualPrice : row.monthlyPrice * 12;
      }
      return row.monthlyPrice;
    }
    if (currency === 'USD') {
      return this.getUsdPriceInCents(plan.name, billingInterval);
    }
    throw new BadRequestException(
      `${plan.name} has no price in ${currency}. Add one in the plan's price book.`,
    );
  }

  /**
   * Create a recurring Stripe Checkout Session for international tenants.
   */
  async createSubscriptionSession(
    tenantId: string,
    planId: string,
    billingInterval: string = 'monthly',
    customerEmail?: string,
    currencyInput: string = 'USD',
  ) {
    const currency = currencyInput.toUpperCase();
    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
    });

    if (!plan) {
      throw new BadRequestException('Plan not found');
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        users: {
          where: { role: { in: ['OWNER', 'ADMIN', 'SUPER_ADMIN'] } },
          take: 1,
        },
      },
    });

    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    const email = customerEmail || tenant.users?.[0]?.email;

    if (!this.stripe && process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException(
        'Card payments are not available right now',
      );
    }

    const amountInCents = await this.resolveAmountInCents(
      plan,
      billingInterval,
      currency,
    );
    const txRef = `STRIPE-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // 1. Create a pending transaction
    await this.prisma.transaction.create({
      data: {
        tenantId,
        planId,
        billingInterval,
        transactionRef: txRef,
        amount: amountInCents,
        currency,
        status: 'PENDING',
        rawProviderResponse: {
          provider: 'STRIPE',
          mode: 'subscription',
          planName: plan.name,
        },
      },
    });

    // Dev/Test Mock Fallback if Stripe credentials are not configured
    if (!this.isConfigured || !this.stripe) {
      this.logger.warn(
        `[MOCK STRIPE CHECKOUT] Tenant ${tenantId} requested ${plan.name} (${billingInterval}) in ${currency} ${(amountInCents / 100).toFixed(2)}`,
      );
      const mockCheckoutUrl = `${this.frontendUrl}/dashboard/settings/billing?status=success&ref=${txRef}&mock_stripe=true`;
      return {
        url: mockCheckoutUrl,
        paymentUrl: mockCheckoutUrl,
        checkoutUrl: mockCheckoutUrl,
        sessionId: `mock_session_${Date.now()}`,
        transactionReference: txRef,
        provider: 'STRIPE',
        currency,
        amount: (amountInCents / 100).toFixed(2),
        recurring: true,
      };
    }

    try {
      // 2. Find or create Stripe Customer
      let customerId: string | undefined;
      const existingSub = await this.prisma.subscription.findUnique({
        where: { tenantId },
      });
      const meta = (existingSub?.metadata as any) || {};

      if (meta.stripeCustomerId) {
        customerId = meta.stripeCustomerId;
      } else {
        const customer = await this.stripe.customers.create({
          email,
          name: tenant.name,
          metadata: {
            tenantId,
            tenantSubdomain: tenant.subdomain,
          },
        });
        customerId = customer.id;
      }

      // 3. Create Stripe Checkout Session in subscription mode for recurring auto-billing
      const session = await this.stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: customerId,
        customer_update: {
          address: 'auto',
          name: 'auto',
        },
        billing_address_collection: 'auto',
        line_items: [
          {
            price_data: {
              currency: currency.toLowerCase(),
              product_data: {
                name: `Qmova ${plan.name} Platform Plan`,
                description: `Qmova ${plan.name} Subscription - Recurring ${billingInterval === 'yearly' ? 'Annual' : 'Monthly'} Auto-Billing`,
              },
              unit_amount: amountInCents,
              recurring: {
                interval: billingInterval === 'yearly' ? 'year' : 'month',
              },
            },
            quantity: 1,
          },
        ],
        metadata: {
          tenantId,
          planId,
          billingInterval,
          transactionRef: txRef,
        },
        subscription_data: {
          metadata: {
            tenantId,
            planId,
            billingInterval,
          },
        },
        success_url: `${this.frontendUrl}/dashboard/settings/billing?status=success&ref=${txRef}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${this.frontendUrl}/dashboard/settings/billing?status=cancelled&ref=${txRef}`,
      });

      this.logger.log(
        `Created Stripe recurring subscription session ${session.id} for tenant ${tenantId}`,
      );

      return {
        url: session.url,
        paymentUrl: session.url,
        checkoutUrl: session.url,
        sessionId: session.id,
        transactionReference: txRef,
        provider: 'STRIPE',
        currency,
        amount: (amountInCents / 100).toFixed(2),
        recurring: true,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to create Stripe recurring checkout session: ${error.message}`,
        error,
      );
      throw new BadRequestException(
        `Stripe checkout error: ${error.message || 'Unable to initialize international checkout'}`,
      );
    }
  }

  /**
   * Process incoming Stripe webhooks (initial checkout & automated recurring renewals)
   */
  async handleWebhook(rawBody: Buffer | string, signature: string) {
    let event: Stripe.Event;

    if (this.stripe && this.webhookSecret) {
      try {
        event = this.stripe.webhooks.constructEvent(
          rawBody,
          signature,
          this.webhookSecret,
        );
      } catch (err: any) {
        this.logger.error(
          `Stripe signature verification failed: ${err.message}`,
        );
        throw new BadRequestException(
          `Webhook signature error: ${err.message}`,
        );
      }
    } else {
      // SECURITY: never accept unsigned platform billing events in production.
      if (process.env.NODE_ENV === 'production') {
        this.logger.error(
          'Rejected Stripe platform webhook: STRIPE_WEBHOOK_SECRET is not configured.',
        );
        throw new BadRequestException(
          'Stripe webhook signature verification is mandatory in production.',
        );
      }
      this.logger.warn(
        'STRIPE_WEBHOOK_SECRET not set: parsing unsigned Stripe event (non-production only).',
      );
      try {
        event =
          typeof rawBody === 'string'
            ? JSON.parse(rawBody)
            : JSON.parse(rawBody.toString('utf8'));
      } catch {
        throw new BadRequestException('Invalid JSON payload');
      }
    }

    this.logger.log(`Received Stripe Platform Webhook event: ${event.type}`);

    // Skip deliveries of an event that was already processed.
    const claimed = await claimWebhookEvent(
      this.prisma,
      'stripe-platform',
      event.id,
    );
    if (!claimed) {
      this.logger.log(`Duplicate Stripe event ${event.id} ignored`);
      return { received: true, duplicate: true };
    }

    try {
      switch (event.type) {
        // 1. Initial Checkout Completed -> Activate Subscription
        case 'checkout.session.completed':
        case 'checkout.session.async_payment_succeeded': {
          const session = event.data.object;
          if (session.mode === 'subscription') {
            await this.handleCheckoutSessionCompleted(session);
          }
          break;
        }

        // 2. Automated Recurring Payment Succeeded -> Extend Billing Period (Auto-Renew)
        case 'invoice.payment_succeeded': {
          const invoice = event.data.object;
          await this.handleInvoicePaymentSucceeded(invoice);
          break;
        }

        // 3. Automated Recurring Payment Failed -> Mark Past Due
        case 'invoice.payment_failed': {
          const invoice = event.data.object;
          await this.handleInvoicePaymentFailed(invoice);
          break;
        }

        // 4. Subscription Cancelled or Terminated -> Update Subscription
        case 'customer.subscription.deleted': {
          const sub = event.data.object;
          await this.handleSubscriptionDeleted(sub);
          break;
        }

        // 5. "Cancel at period end" switched on or off, here or in Stripe
        case 'customer.subscription.updated': {
          await this.handleSubscriptionUpdated(event.data.object);
          break;
        }

        default:
          this.logger.log(`Unhandled Stripe event type: ${event.type}`);
      }
    } catch (err) {
      await releaseWebhookEvent(this.prisma, 'stripe-platform', event.id);
      throw err;
    }

    return { received: true };
  }

  /** The workspace subscription currently billed by this Stripe subscription. */
  private findByStripeId(stripeSubscriptionId: string) {
    return this.prisma.subscription.findFirst({
      where: {
        metadata: {
          path: ['stripeSubscriptionId'],
          equals: stripeSubscriptionId,
        },
      },
    });
  }

  private async handleCheckoutSessionCompleted(
    session: Stripe.Checkout.Session,
  ) {
    const tenantId = session.metadata?.tenantId;
    const planId = session.metadata?.planId;
    const billingInterval = session.metadata?.billingInterval || 'monthly';
    const transactionRef = session.metadata?.transactionRef;
    const stripeSubscriptionId = idOf(session.subscription);
    const stripeCustomerId = idOf(session.customer);

    if (!tenantId || !planId || !transactionRef || !stripeSubscriptionId) {
      this.logger.warn('Stripe checkout session is missing billing metadata');
      return;
    }
    // Some methods settle later; async_payment_succeeded brings the session
    // back here once the money has arrived.
    if (session.payment_status !== 'paid') {
      this.logger.log(
        `Stripe session ${session.id} is ${session.payment_status}; not activating yet`,
      );
      return;
    }

    const pending = await this.prisma.transaction.findUnique({
      where: { transactionRef },
    });
    if (!pending || pending.tenantId !== tenantId) {
      this.logger.warn(`Stripe checkout for unknown ref ${transactionRef}`);
      return;
    }
    if (
      session.amount_total !== pending.amount ||
      (session.currency || '').toUpperCase() !== pending.currency.toUpperCase()
    ) {
      this.logger.error(
        `Stripe amount mismatch for ${transactionRef}: ${session.amount_total} ${session.currency} vs ${pending.amount} ${pending.currency}`,
      );
      throw new BadRequestException('Amount mismatch');
    }

    const period = await this.readPeriod(stripeSubscriptionId);
    const activated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.transaction.updateMany({
        where: { transactionRef, status: { not: 'COMPLETE' } },
        data: {
          status: 'COMPLETE',
          rawProviderResponse: {
            sessionId: session.id,
            subscriptionId: stripeSubscriptionId,
            customerId: stripeCustomerId ?? null,
            provider: 'STRIPE',
          },
        },
      });
      if (count === 0) return false;
      await activatePaidSubscription(tx, {
        tenantId,
        planId,
        billingInterval,
        provider: 'STRIPE',
        kind: 'purchase',
        period,
        metadata: {
          stripeSubscriptionId,
          stripeCustomerId,
          recurring: true,
          currency: pending.currency.toUpperCase(),
        },
      });
      return true;
    });
    if (!activated) return;
    await this.refreshQuota(tenantId);

    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        users: { where: { role: { in: ['OWNER', 'ADMIN'] } }, take: 1 },
      },
    });
    const targetEmail =
      tenant?.users?.[0]?.email || session.customer_details?.email;
    if (targetEmail && plan) {
      await this.emailService
        .sendSubscriptionActivatedEmail(targetEmail, plan.name)
        .catch((e: unknown) =>
          this.logger.error(`Activation email failed: ${messageOf(e)}`),
        );
    }

    this.logger.log(
      `Stripe recurring subscription activated for tenant ${tenantId} (${plan?.name})`,
    );
  }

  /** Quota freezes follow the plan. A failure here must not undo a payment. */
  private async refreshQuota(tenantId: string) {
    try {
      await rebalanceQuota(this.prisma, tenantId);
    } catch (e) {
      this.logger.error(
        `Quota refresh failed for ${tenantId}: ${messageOf(e)}`,
      );
    }
  }

  /** Stripe's own billing period, or undefined when it cannot be read. */
  private async readPeriod(
    stripeSubscriptionId: string,
  ): Promise<{ start: Date; end: Date } | undefined> {
    if (!this.stripe) return undefined;
    try {
      return periodOf(
        await this.stripe.subscriptions.retrieve(stripeSubscriptionId),
      );
    } catch (e) {
      this.logger.warn(
        `Could not read period of ${stripeSubscriptionId}: ${messageOf(e)}`,
      );
      return undefined;
    }
  }

  /** A renewal was charged: move the period on to what Stripe has billed for. */
  private async handleInvoicePaymentSucceeded(invoice: Stripe.Invoice) {
    const stripeSubscriptionId = subscriptionIdOf(invoice);
    if (!stripeSubscriptionId) {
      this.logger.log(
        'Invoice payment succeeded without subscription ID (one-off payment).',
      );
      return;
    }
    // The first invoice belongs to the checkout, which activates the plan.
    if (invoice.billing_reason === 'subscription_create') return;

    const sub = await this.findByStripeId(stripeSubscriptionId);
    if (!sub) {
      this.logger.warn(
        `No subscription found matching Stripe sub ID: ${stripeSubscriptionId}`,
      );
      return;
    }
    if (sub.status !== 'ACTIVE' && sub.status !== 'PAST_DUE') {
      // The plan has ended here but the card was still charged.
      this.logger.error(
        `Stripe charged ${invoice.id} for ${sub.status} subscription ${sub.id}; stopping it. The payment needs a refund.`,
      );
      await queueProviderCancellation(
        this.prisma,
        sub.tenantId,
        [{ provider: 'STRIPE', id: stripeSubscriptionId }],
        `Charged after the plan was ${sub.status}`,
      );
      return;
    }

    const now = new Date();
    const period = await this.readPeriod(stripeSubscriptionId);
    await this.prisma.$transaction(async (tx) => {
      // The invoice id is the idempotency key across webhook redeliveries.
      const { count } = await tx.transaction.createMany({
        data: [
          {
            tenantId: sub.tenantId,
            planId: scheduledPlanFor(sub, now),
            billingInterval: sub.billingInterval || 'monthly',
            transactionRef: `STRIPE-INV-${invoice.id}`,
            amount: invoice.amount_paid || 0,
            currency: (invoice.currency || 'USD').toUpperCase(),
            status: 'COMPLETE',
            rawProviderResponse: {
              provider: 'STRIPE',
              invoiceId: invoice.id,
              stripeSubscriptionId,
              autoRenewal: true,
            },
          },
        ],
        skipDuplicates: true,
      });
      if (count === 0) return;
      await applyDuePlanChange(tx, sub, now);
      const current = await tx.subscription.findUniqueOrThrow({
        where: { id: sub.id },
      });
      await activatePaidSubscription(tx, {
        tenantId: current.tenantId,
        planId: current.planId,
        billingInterval: current.billingInterval,
        provider: 'STRIPE',
        kind: 'renewal',
        period,
        now,
        metadata: { stripeSubscriptionId, lastInvoiceId: invoice.id },
      });
    });
    await this.refreshQuota(sub.tenantId);
    this.logger.log(`Stripe renewal applied for tenant ${sub.tenantId}`);
  }

  private async handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
    const stripeSubscriptionId = subscriptionIdOf(invoice);
    if (!stripeSubscriptionId) return;
    const sub = await this.findByStripeId(stripeSubscriptionId);
    if (!sub) return;
    // Notices can arrive late or out of order: by now it may be paid.
    const current =
      await this.client().subscriptions.retrieve(stripeSubscriptionId);
    if (current.status === 'active' || current.status === 'trialing') return;
    const { count } = await this.prisma.subscription.updateMany({
      where: { id: sub.id, status: 'ACTIVE' },
      data: { status: 'PAST_DUE' },
    });
    if (count > 0) {
      this.logger.warn(
        `Marked subscription ${sub.id} as PAST_DUE after failed Stripe recurring payment.`,
      );
    }
  }

  private async handleSubscriptionDeleted(stripeSub: Stripe.Subscription) {
    const sub = await this.findByStripeId(stripeSub.id);
    if (!sub) return;
    await this.prisma.subscription.updateMany({
      where: { id: sub.id, status: { not: 'CANCELLED' } },
      data: { status: 'CANCELLED', endedAt: new Date(), nextBillingDate: null },
    });
    this.logger.log(
      `Subscription ${sub.id} marked as CANCELLED following Stripe cancellation.`,
    );
  }

  /** Keeps the "will not renew" flag equal to Stripe's, whoever changed it. */
  private async handleSubscriptionUpdated(stripeSub: Stripe.Subscription) {
    const sub = await this.findByStripeId(stripeSub.id);
    if (!sub || sub.status !== 'ACTIVE') return;
    const ending = Boolean(stripeSub.cancel_at_period_end);
    if (sub.cancelAtPeriodEnd === ending) return;
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        cancelAtPeriodEnd: ending,
        cancellationDate: ending ? new Date() : null,
      },
    });
  }

  // ── Changing a running subscription ───────────────────────────────────────
  // Every method below throws unless Stripe confirmed the change.

  private client(): Stripe {
    if (!this.stripe) {
      throw new ServiceUnavailableException('Stripe is not configured');
    }
    return this.stripe;
  }

  async cancelAtPeriodEnd(id: string): Promise<void> {
    const stripe = this.client();
    try {
      await stripe.subscriptions.update(id, { cancel_at_period_end: true });
    } catch (e) {
      await this.assertAlreadyCancelled(id, e);
    }
  }

  async cancelNow(id: string): Promise<void> {
    const stripe = this.client();
    try {
      await stripe.subscriptions.cancel(id);
    } catch (e) {
      await this.assertAlreadyCancelled(id, e);
    }
  }

  /** Cancelling something already cancelled is a success; all else is not. */
  private async assertAlreadyCancelled(id: string, cause: unknown) {
    const current = await this.client()
      .subscriptions.retrieve(id)
      .catch(() => null);
    if (
      current?.status !== 'canceled' &&
      current?.status !== 'incomplete_expired'
    ) {
      throw cause;
    }
  }

  async undoCancelAtPeriodEnd(id: string): Promise<void> {
    const updated = await this.client().subscriptions.update(id, {
      cancel_at_period_end: false,
    });
    if (updated.cancel_at_period_end || updated.status === 'canceled') {
      throw new BadRequestException('Stripe did not restart the subscription');
    }
  }

  /**
   * Bills the new price from the next invoice on. Nothing is charged or
   * credited now, so the current period stays exactly as it was paid for.
   */
  async changePriceAtRenewal(
    id: string,
    plan: { name: string },
    billingInterval: string,
    currency: string,
    amount: number,
  ): Promise<{ effectiveAt?: Date; previousPriceId: string }> {
    const stripe = this.client();
    const current = await stripe.subscriptions.retrieve(id);
    const item = current.items.data[0];
    if (!item) {
      throw new BadRequestException(
        'Stripe subscription has no price to change',
      );
    }
    const price = await stripe.prices.create({
      currency: currency.toLowerCase(),
      unit_amount: amount,
      recurring: { interval: billingInterval === 'yearly' ? 'year' : 'month' },
      product_data: { name: `Qmova ${plan.name} Platform Plan` },
    });
    await stripe.subscriptions.update(id, {
      items: [{ id: item.id, price: price.id }],
      proration_behavior: 'none',
    });
    return {
      effectiveAt: periodOf(current)?.end,
      previousPriceId: item.price.id,
    };
  }

  async restorePrice(id: string, priceId: string): Promise<void> {
    const stripe = this.client();
    const current = await stripe.subscriptions.retrieve(id);
    const item = current.items.data[0];
    if (!item) {
      throw new BadRequestException(
        'Stripe subscription has no price to change',
      );
    }
    await stripe.subscriptions.update(id, {
      items: [{ id: item.id, price: priceId }],
      proration_behavior: 'none',
    });
  }
}

type SubscriptionRow = { planId: string; metadata: unknown };

/** The plan a renewal pays for, counting a downgrade that is due now. */
function scheduledPlanFor(sub: SubscriptionRow, now: Date): string {
  const change = scheduledChangeOf(sub.metadata);
  return change &&
    change.fromPlanId === sub.planId &&
    new Date(change.effectiveAt) <= now
    ? change.planId
    : sub.planId;
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function idOf(ref: string | { id: string } | null | undefined) {
  return typeof ref === 'string' ? ref : ref?.id;
}

type Ref = string | { id: string } | null | undefined;

/** The subscription id has moved between Stripe API versions; read them all. */
function subscriptionIdOf(invoice: Stripe.Invoice): string | undefined {
  const raw = invoice as unknown as {
    subscription?: Ref;
    parent?: { subscription_details?: { subscription?: Ref } | null } | null;
    lines?: { data?: { subscription?: Ref }[] };
  };
  return (
    idOf(raw.subscription) ??
    idOf(raw.parent?.subscription_details?.subscription) ??
    idOf(raw.lines?.data?.[0]?.subscription)
  );
}

/** Same for the period, which newer API versions keep on the item. */
function periodOf(
  sub: Stripe.Subscription,
): { start: Date; end: Date } | undefined {
  type Period = {
    current_period_start?: number;
    current_period_end?: number;
  };
  const top = sub as unknown as Period & { items?: { data?: Period[] } };
  const p = top.current_period_end ? top : top.items?.data?.[0];
  if (!p?.current_period_start || !p.current_period_end) return undefined;
  return {
    start: new Date(p.current_period_start * 1000),
    end: new Date(p.current_period_end * 1000),
  };
}
