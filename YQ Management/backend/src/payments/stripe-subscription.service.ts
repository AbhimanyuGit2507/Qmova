import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  claimWebhookEvent,
  releaseWebhookEvent,
} from '../webhooks/processed-webhook.util';
import { EmailService } from '../email/email.service';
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

  private addBillingPeriod(startDate: Date, billingInterval: string): Date {
    const periodDays = billingInterval === 'yearly' ? 365 : 30;
    return new Date(startDate.getTime() + periodDays * 24 * 60 * 60 * 1000);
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

    const email =
      customerEmail ||
      tenant.users?.[0]?.email ||
      `admin@${tenant.subdomain || 'tenant'}.qmova.com`;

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
        case 'checkout.session.completed': {
          const session = event.data.object as Stripe.Checkout.Session;
          if (session.mode === 'subscription') {
            await this.handleCheckoutSessionCompleted(session);
          }
          break;
        }

        // 2. Automated Recurring Payment Succeeded -> Extend Billing Period (Auto-Renew)
        case 'invoice.payment_succeeded': {
          const invoice = event.data.object as Stripe.Invoice;
          await this.handleInvoicePaymentSucceeded(invoice);
          break;
        }

        // 3. Automated Recurring Payment Failed -> Mark Past Due
        case 'invoice.payment_failed': {
          const invoice = event.data.object as Stripe.Invoice;
          await this.handleInvoicePaymentFailed(invoice);
          break;
        }

        // 4. Subscription Cancelled or Terminated -> Update Subscription
        case 'customer.subscription.deleted': {
          const sub = event.data.object as Stripe.Subscription;
          await this.handleSubscriptionDeleted(sub);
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

  private async handleCheckoutSessionCompleted(
    session: Stripe.Checkout.Session,
  ) {
    const tenantId = session.metadata?.tenantId;
    const planId = session.metadata?.planId;
    const billingInterval = session.metadata?.billingInterval || 'monthly';
    const transactionRef = session.metadata?.transactionRef;
    const stripeSubscriptionId =
      typeof session.subscription === 'string'
        ? session.subscription
        : session.subscription?.id;
    const stripeCustomerId =
      typeof session.customer === 'string'
        ? session.customer
        : session.customer?.id;

    if (!tenantId || !planId) {
      this.logger.warn(
        'Stripe checkout session missing tenantId or planId metadata',
      );
      return;
    }

    // 1. Update pending transaction to COMPLETE
    if (transactionRef) {
      await this.prisma.transaction.updateMany({
        where: { transactionRef },
        data: {
          status: 'COMPLETE',
          rawProviderResponse: {
            sessionId: session.id,
            subscriptionId: stripeSubscriptionId,
            customerId: stripeCustomerId,
            provider: 'STRIPE',
          },
        },
      });
    }

    // 2. Compute subscription period
    const currentPeriodEnd = this.addBillingPeriod(new Date(), billingInterval);

    const existingSub = await this.prisma.subscription.findUnique({
      where: { tenantId },
    });

    const isUpgrade = existingSub && existingSub.planId !== planId;
    const meta: Record<string, any> = (existingSub?.metadata as any) || {};

    meta.stripeSubscriptionId = stripeSubscriptionId;
    meta.stripeCustomerId = stripeCustomerId;
    meta.provider = 'STRIPE';
    meta.recurring = true;
    meta.currency = (session?.currency || 'usd').toUpperCase();

    if (isUpgrade) {
      meta.upgradedFrom = existingSub.planId;
      meta.upgradedAt = new Date().toISOString();
    } else {
      meta.activatedAt = new Date().toISOString();
    }

    // 3. Upsert active subscription
    await this.prisma.subscription.upsert({
      where: { tenantId },
      update: {
        planId,
        status: 'ACTIVE',
        billingInterval,
        currentPeriodStart: new Date(),
        currentPeriodEnd,
        nextBillingDate: currentPeriodEnd,
        trialStartDate: null,
        trialEndDate: null,
        metadata: meta,
      },
      create: {
        tenantId,
        planId,
        status: 'ACTIVE',
        billingInterval,
        currentPeriodStart: new Date(),
        currentPeriodEnd,
        nextBillingDate: currentPeriodEnd,
        trialStartDate: null,
        trialEndDate: null,
        metadata: meta,
      },
    });

    // 4. Send Confirmation Email via AWS SES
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
      await this.emailService.sendSubscriptionActivatedEmail(
        targetEmail,
        plan.name,
      );
    }

    this.logger.log(
      `Stripe recurring subscription activated for tenant ${tenantId} (${plan?.name})`,
    );
  }

  /**
   * Automated monthly or annual recurring payment renewal via Stripe Invoice
   */
  private async handleInvoicePaymentSucceeded(invoice: Stripe.Invoice) {
    const rawInvoice = invoice as any;
    const stripeSubscriptionId =
      typeof rawInvoice.subscription === 'string'
        ? rawInvoice.subscription
        : rawInvoice.subscription?.id ||
          rawInvoice.lines?.data?.[0]?.subscription;
    const stripeCustomerId =
      typeof invoice.customer === 'string'
        ? invoice.customer
        : (invoice.customer as any)?.id;

    if (!stripeSubscriptionId) {
      this.logger.log(
        'Invoice payment succeeded without subscription ID (one-off payment).',
      );
      return;
    }

    // Locate matching tenant subscription
    const subscriptions = await this.prisma.subscription.findMany({
      where: {
        status: { in: ['ACTIVE', 'PAST_DUE'] },
      },
    });

    const matchingSub = subscriptions.find((s) => {
      const meta = (s.metadata as any) || {};
      return (
        meta.stripeSubscriptionId === stripeSubscriptionId ||
        meta.stripeCustomerId === stripeCustomerId
      );
    });

    if (!matchingSub) {
      this.logger.warn(
        `No subscription found matching Stripe sub ID: ${stripeSubscriptionId}`,
      );
      return;
    }

    const interval = matchingSub.billingInterval || 'monthly';
    const newPeriodEnd = this.addBillingPeriod(new Date(), interval);
    const meta: Record<string, any> = (matchingSub.metadata as any) || {};
    meta.lastRenewedAt = new Date().toISOString();
    meta.lastInvoiceId = invoice.id;

    // Extend subscription period automatically
    await this.prisma.subscription.update({
      where: { id: matchingSub.id },
      data: {
        status: 'ACTIVE',
        currentPeriodEnd: newPeriodEnd,
        nextBillingDate: newPeriodEnd,
        metadata: meta,
      },
    });

    // Create completed Transaction entry for audit & invoice history
    await this.prisma.transaction.create({
      data: {
        tenantId: matchingSub.tenantId,
        planId: matchingSub.planId,
        billingInterval: interval,
        transactionRef: `STRIPE-RENEW-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        amount: invoice.amount_paid || 0,
        currency: (invoice.currency || 'USD').toUpperCase(),
        status: 'COMPLETE',
        rawProviderResponse: {
          invoiceId: invoice.id,
          stripeSubscriptionId,
          autoRenewal: true,
        },
      },
    });

    this.logger.log(
      `Recurring subscription successfully renewed via Stripe for tenant ${matchingSub.tenantId} through ${newPeriodEnd.toISOString()}`,
    );
  }

  private async handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
    const rawInvoice = invoice as any;
    const stripeSubscriptionId =
      typeof rawInvoice.subscription === 'string'
        ? rawInvoice.subscription
        : rawInvoice.subscription?.id ||
          rawInvoice.lines?.data?.[0]?.subscription;

    if (!stripeSubscriptionId) return;

    const subscriptions = await this.prisma.subscription.findMany();
    const matchingSub = subscriptions.find((s) => {
      const meta = (s.metadata as any) || {};
      return meta.stripeSubscriptionId === stripeSubscriptionId;
    });

    if (matchingSub) {
      await this.prisma.subscription.update({
        where: { id: matchingSub.id },
        data: { status: 'PAST_DUE' },
      });
      this.logger.warn(
        `Marked subscription ${matchingSub.id} as PAST_DUE after failed Stripe recurring payment.`,
      );
    }
  }

  private async handleSubscriptionDeleted(sub: Stripe.Subscription) {
    const subscriptions = await this.prisma.subscription.findMany();
    const matchingSub = subscriptions.find((s) => {
      const meta = (s.metadata as any) || {};
      return meta.stripeSubscriptionId === sub.id;
    });

    if (matchingSub) {
      await this.prisma.subscription.update({
        where: { id: matchingSub.id },
        data: {
          status: 'CANCELLED',
          endedAt: new Date(),
        },
      });
      this.logger.log(
        `Subscription ${matchingSub.id} marked as CANCELLED following Stripe cancellation.`,
      );
    }
  }
}
