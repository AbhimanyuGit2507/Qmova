import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StripeSubscriptionService } from './stripe-subscription.service';
import { RazorpayService } from './razorpay.service';
import { PaystackBillingService } from './paystack-billing.service';
import { resolvePlanAmountMinor } from './plan-pricing';
import {
  activatePaidSubscription,
  normalizeInterval,
  renewsAutomatically,
} from '../subscription/subscription-lifecycle';
import { rebalanceQuota } from '../subscription/quota';
import * as crypto from 'crypto';
import { verifyOzowNotificationHash } from './providers/ozow-hash.util';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  // These should ideally come from ConfigService / Environment variables
  private readonly siteCode = process.env.OZOW_SITE_CODE || '';
  private readonly privateKey = process.env.OZOW_PRIVATE_KEY || '';
  private readonly apiKey = process.env.OZOW_API_KEY || '';
  private readonly baseUrl =
    process.env.BACKEND_URL ||
    (process.env.NODE_ENV === 'production'
      ? `${process.env.BACKEND_URL || 'https://api.qmova.yqbuddy.com'}`
      : 'http://localhost:3000');
  private readonly frontendUrl =
    process.env.FRONTEND_URL ||
    (process.env.NODE_ENV === 'production'
      ? `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}`
      : 'http://localhost:3001');

  private getOzowCheckoutUrl() {
    return 'https://pay.ozow.com/';
  }

  constructor(
    private prisma: PrismaService,
    private stripeSubscriptionService: StripeSubscriptionService,
    private razorpayService: RazorpayService,
    private paystackBillingService: PaystackBillingService,
  ) {}

  detectGeo(req: any) {
    const rawCountry =
      req?.headers?.['cf-ipcountry'] ||
      req?.headers?.['x-country-code'] ||
      req?.headers?.['x-vercel-ip-country'] ||
      req?.headers?.['cloudfront-viewer-country'] ||
      req?.query?.country;

    const countryCode = (
      typeof rawCountry === 'string' ? rawCountry.toUpperCase() : 'ZA'
    ).trim();
    const isSouthAfrica = countryCode === 'ZA';

    if (countryCode === 'IN') {
      return {
        countryCode,
        isSouthAfrica: false,
        provider: 'RAZORPAY',
        currency: 'INR',
        currencySymbol: '₹',
        recurring: true,
      };
    }

    return {
      countryCode,
      isSouthAfrica,
      provider: isSouthAfrica ? 'OZOW' : 'STRIPE',
      currency: isSouthAfrica ? 'ZAR' : 'USD',
      currencySymbol: isSouthAfrica ? 'R' : '$',
      recurring: !isSouthAfrica,
    };
  }

  async generatePaymentLink(
    tenantId: string,
    planId: string,
    requestedInterval: string,
    provider?: string,
    countryCode?: string,
    currency?: string,
    mode?: string,
  ) {
    const billingInterval = normalizeInterval(requestedInterval);
    if (!billingInterval) {
      throw new BadRequestException('Choose monthly or yearly billing');
    }
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan || !plan.active || plan.type === 'TRIAL' || plan.price <= 0) {
      throw new BadRequestException('That plan cannot be bought');
    }
    await this.assertNotPayingTwice(tenantId, planId, billingInterval);

    if (
      provider === 'RAZORPAY' ||
      (!provider && countryCode?.toUpperCase() === 'IN')
    ) {
      return this.razorpayService.createCheckout(
        tenantId,
        planId,
        billingInterval,
        currency || 'INR',
        mode === 'order' ? 'order' : 'subscription',
      );
    }
    if (provider === 'PAYSTACK') {
      return this.paystackBillingService.createCheckout(
        tenantId,
        planId,
        billingInterval,
        currency || 'ZAR',
      );
    }
    // If explicitly requested Stripe OR international (non-ZA and not forced to Ozow)
    const isInternational = countryCode && countryCode.toUpperCase() !== 'ZA';
    if (provider === 'STRIPE' || (isInternational && provider !== 'OZOW')) {
      return this.stripeSubscriptionService.createSubscriptionSession(
        tenantId,
        planId,
        billingInterval,
        undefined,
        currency,
      );
    }
    // Ozow only moves rand. The price book wins, as on the pricing page.
    let finalAmountInCents = await resolvePlanAmountMinor(
      this.prisma,
      plan,
      billingInterval,
      'ZAR',
    );
    // Old plans were saved in whole rand (e.g. 499); amounts are cents now.
    if (finalAmountInCents < 1000) finalAmountInCents *= 100;

    // Ozow expects decimal formatted currency (e.g. "4999.00")
    const formattedAmount = (finalAmountInCents / 100).toFixed(2);
    const txRef = `TXN-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // 1. Create a pending transaction storing amount in CENTS
    const transaction = await this.prisma.transaction.create({
      data: {
        tenantId,
        planId,
        billingInterval,
        transactionRef: txRef,
        amount: finalAmountInCents,
        currency: 'ZAR',
      },
    });

    // 2. Build the Ozow Payload with explicit transactionRef in query parameters
    const payload = {
      siteCode: this.siteCode,
      countryCode: 'ZA',
      currencyCode: 'ZAR',
      amount: formattedAmount,
      transactionReference: transaction.transactionRef,
      bankReference: `QMOVA-${transaction.transactionRef.substring(4, 12)}`,
      cancelUrl: `${this.frontendUrl}/dashboard/settings/billing?status=cancelled&ref=${transaction.transactionRef}`,
      errorUrl: `${this.frontendUrl}/dashboard/settings/billing?status=error&ref=${transaction.transactionRef}`,
      successUrl: `${this.frontendUrl}/dashboard/settings/billing?status=success&ref=${transaction.transactionRef}`,
      notifyUrl: `${this.baseUrl}/payments/webhook`,
      isTest:
        process.env.OZOW_IS_TEST !== undefined
          ? process.env.OZOW_IS_TEST
          : process.env.NODE_ENV === 'production'
            ? 'false'
            : 'true',
    };

    // 3. Generate SHA512 Hash
    const stringToHash =
      `${payload.siteCode}${payload.countryCode}${payload.currencyCode}${payload.amount}${payload.transactionReference}${payload.bankReference}${payload.cancelUrl}${payload.errorUrl}${payload.successUrl}${payload.notifyUrl}${payload.isTest}${this.privateKey}`.toLowerCase();
    const hashCheck = crypto
      .createHash('sha512')
      .update(stringToHash)
      .digest('hex');

    // 4. Request direct hosted checkout session from Ozow API (returns https://pay.ozow.com/<id>/Secure)
    let directCheckoutUrl = 'https://pay.ozow.com/';
    try {
      const ozowRes = await fetch('https://api.ozow.com/postpaymentrequest', {
        signal: AbortSignal.timeout(20_000),
        method: 'POST',
        headers: {
          ApiKey: this.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          SiteCode: payload.siteCode,
          CountryCode: payload.countryCode,
          CurrencyCode: payload.currencyCode,
          Amount: payload.amount,
          TransactionReference: payload.transactionReference,
          BankReference: payload.bankReference,
          CancelUrl: payload.cancelUrl,
          ErrorUrl: payload.errorUrl,
          SuccessUrl: payload.successUrl,
          NotifyUrl: payload.notifyUrl,
          IsTest: payload.isTest === 'true',
          HashCheck: hashCheck,
        }),
      });
      const ozowData = await ozowRes.json();
      if (ozowData && ozowData.url) {
        directCheckoutUrl = ozowData.url;
      }
    } catch (err: any) {
      this.logger.warn(
        `Could not obtain direct Ozow checkout URL: ${err.message}`,
      );
    }

    return {
      ...payload,
      hashCheck,
      url: directCheckoutUrl,
      paymentUrl: directCheckoutUrl,
      checkoutUrl: directCheckoutUrl,
    };
  }

  /** A second checkout for a plan that already renews by card charges twice. */
  private async assertNotPayingTwice(
    tenantId: string,
    planId: string,
    billingInterval: string,
  ) {
    const sub = await this.prisma.subscription.findUnique({
      where: { tenantId },
    });
    if (
      sub?.status === 'ACTIVE' &&
      sub.planId === planId &&
      !sub.cancelAtPeriodEnd &&
      sub.currentPeriodEnd > new Date() &&
      normalizeInterval(sub.billingInterval) === billingInterval &&
      renewsAutomatically(sub.metadata)
    ) {
      throw new BadRequestException(
        'You are already on this plan and it renews automatically',
      );
    }
  }

  async generateTestPaymentLink(
    amount: number = 10.0,
    isTestMode: boolean = false,
  ) {
    const formattedAmount = Number(amount).toFixed(2);
    const txRef = `TEST-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const payload = {
      siteCode: this.siteCode || 'YQB-YQB-001',
      countryCode: 'ZA',
      currencyCode: 'ZAR',
      amount: formattedAmount,
      transactionReference: txRef,
      bankReference: `QMOVA-TEST-${txRef.substring(5, 11)}`,
      cancelUrl: `${this.frontendUrl}/super-admin/system-control?payment_status=cancelled`,
      errorUrl: `${this.frontendUrl}/super-admin/system-control?payment_status=error`,
      successUrl: `${this.frontendUrl}/super-admin/system-control?payment_status=success`,
      notifyUrl: `${this.baseUrl}/payments/webhook`,
      isTest: isTestMode
        ? 'true'
        : process.env.OZOW_IS_TEST !== undefined
          ? process.env.OZOW_IS_TEST
          : process.env.NODE_ENV === 'production'
            ? 'false'
            : 'true',
    };

    const stringToHash =
      `${payload.siteCode}${payload.countryCode}${payload.currencyCode}${payload.amount}${payload.transactionReference}${payload.bankReference}${payload.cancelUrl}${payload.errorUrl}${payload.successUrl}${payload.notifyUrl}${payload.isTest}${this.privateKey}`.toLowerCase();
    const hashCheck = crypto
      .createHash('sha512')
      .update(stringToHash)
      .digest('hex');

    let directCheckoutUrl = 'https://pay.ozow.com/';
    try {
      const ozowRes = await fetch('https://api.ozow.com/postpaymentrequest', {
        signal: AbortSignal.timeout(20_000),
        method: 'POST',
        headers: {
          ApiKey: this.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          SiteCode: payload.siteCode,
          CountryCode: payload.countryCode,
          CurrencyCode: payload.currencyCode,
          Amount: payload.amount,
          TransactionReference: payload.transactionReference,
          BankReference: payload.bankReference,
          CancelUrl: payload.cancelUrl,
          ErrorUrl: payload.errorUrl,
          SuccessUrl: payload.successUrl,
          NotifyUrl: payload.notifyUrl,
          IsTest: payload.isTest === 'true',
          HashCheck: hashCheck,
        }),
      });
      const ozowData = await ozowRes.json();
      if (ozowData && ozowData.url) {
        directCheckoutUrl = ozowData.url;
      }
    } catch (err: any) {
      this.logger.warn(
        `Could not obtain direct Ozow checkout URL: ${err.message}`,
      );
    }

    return {
      ...payload,
      hashCheck,
      url: directCheckoutUrl,
      paymentUrl: directCheckoutUrl,
      checkoutUrl: directCheckoutUrl,
    };
  }

  async handleWebhook(body: any, headers: any) {
    const transactionReference =
      body.TransactionReference || body.transactionReference;
    const status = body.Status || body.status;
    const hashCheck = body.HashCheck || body.hashCheck;

    // SECURITY: Verify the Ozow HashCheck against the merchant private key.
    // Fail closed: an unverifiable notification must never activate a plan.
    if (!hashCheck || !verifyOzowNotificationHash(body, this.privateKey)) {
      this.logger.warn(
        `Rejected Ozow notification with invalid HashCheck (ref: ${transactionReference || 'n/a'})`,
      );
      throw new BadRequestException('Invalid HashCheck');
    }

    if (!transactionReference) {
      throw new BadRequestException('Missing TransactionReference');
    }

    const transaction = await this.prisma.transaction.findUnique({
      where: { transactionRef: transactionReference },
    });

    if (!transaction) {
      this.logger.error(`Transaction not found: ${transactionReference}`);
      return { success: false };
    }

    if (transaction.status === 'COMPLETE') {
      this.logger.log(`Transaction ${transactionReference} already settled`);
      return { success: true };
    }

    const statusLower = (status || '').toString().toLowerCase();
    if (statusLower === 'pending' || statusLower === 'pendinginvestigation') {
      return { success: true };
    }
    const newStatus = ['complete', 'success', 'successful'].includes(
      statusLower,
    )
      ? 'COMPLETE'
      : statusLower === 'cancelled' || statusLower === 'abandoned'
        ? 'CANCELLED'
        : 'FAILED';

    // The signed amount must match what we asked the customer to pay.
    if (newStatus === 'COMPLETE') {
      const paidCents = Math.round(
        parseFloat(String(body.Amount ?? body.amount ?? 'NaN')) * 100,
      );
      if (!Number.isFinite(paidCents) || paidCents !== transaction.amount) {
        this.logger.error(
          `Ozow amount mismatch for ${transactionReference}: paid ${paidCents} vs expected ${transaction.amount}`,
        );
        throw new BadRequestException('Amount mismatch');
      }
    }

    if (newStatus !== 'COMPLETE') {
      await this.prisma.transaction.updateMany({
        where: { id: transaction.id, status: 'PENDING' },
        data: { status: newStatus },
      });
      return { success: true };
    }

    // Money that arrives after the payment was given up on (bank transfers can
    // be slow) still counts, so any status but COMPLETE may settle here.
    const { tenantId, planId } = transaction;
    const activated = await this.prisma.$transaction(async (db) => {
      const { count } = await db.transaction.updateMany({
        where: { id: transaction.id, status: { not: 'COMPLETE' } },
        data: { status: 'COMPLETE' },
      });
      if (count === 0 || !tenantId || !planId) return false;
      await activatePaidSubscription(db, {
        tenantId,
        planId,
        billingInterval: transaction.billingInterval || 'monthly',
        provider: 'OZOW',
        kind: 'purchase',
        stackOnCurrentPeriod: true,
        metadata: { currency: transaction.currency },
      });
      return true;
    });
    if (activated && tenantId) {
      try {
        await rebalanceQuota(this.prisma, tenantId);
      } catch (e) {
        this.logger.error(
          `Quota refresh failed for ${tenantId}: ${(e as Error).message}`,
        );
      }
      this.logger.log(`Subscription activated for workspace ${tenantId}`);
    }
    return { success: true };
  }

  async handleRazorpayWebhook(
    rawBody: Buffer | string,
    signature: string | undefined,
    eventId?: string,
  ) {
    return this.razorpayService.handleWebhook(rawBody, signature, eventId);
  }

  confirmPaystackPayment(tenantId: string, reference: string) {
    return this.paystackBillingService.verifyReference(tenantId, reference);
  }

  async handleStripeWebhook(rawBody: any, signature: string) {
    return this.stripeSubscriptionService.handleWebhook(rawBody, signature);
  }

  async cancelTransaction(
    tenantId: string,
    transactionRef?: string,
    transactionId?: string,
  ) {
    const where: any = { tenantId, status: 'PENDING' };
    if (transactionRef) {
      where.transactionRef = transactionRef;
    } else if (transactionId) {
      where.id = transactionId;
    }

    const tx = await this.prisma.transaction.findFirst({
      where,
      orderBy: { createdAt: 'desc' },
    });

    if (tx) {
      this.logger.log(
        `Marking pending transaction ${tx.transactionRef} as CANCELLED for tenant ${tenantId}`,
      );
      return this.prisma.transaction.update({
        where: { id: tx.id },
        data: { status: 'CANCELLED' },
      });
    }

    return null;
  }

  async getTransactionHistory(tenantId: string, offset = 0, limit = 20) {
    // Automatically transition stale pending transactions older than 30 minutes to EXPIRED
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
    await this.prisma.transaction.updateMany({
      where: {
        tenantId,
        status: 'PENDING',
        createdAt: { lt: thirtyMinutesAgo },
      },
      data: {
        status: 'EXPIRED',
      },
    });

    const transactions = await this.prisma.transaction.findMany({
      where: { tenantId },
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });
    const total = await this.prisma.transaction.count({
      where: { tenantId },
    });
    return { transactions, total, offset, limit };
  }
}
