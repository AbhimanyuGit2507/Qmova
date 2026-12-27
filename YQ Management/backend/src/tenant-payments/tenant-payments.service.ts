import {
  BILL_INCLUDE,
  billOf,
  taxWithin,
  type BillableVisit,
  type TaxSettings,
} from '../invoice/visit-bill';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  Logger,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  claimWebhookEvent,
  releaseWebhookEvent,
} from '../webhooks/processed-webhook.util';
import { VisitStepService } from '../visit-step/visit-step.service';
import { InvoiceService } from '../invoice/invoice.service';
import { OnEvent } from '@nestjs/event-emitter';
import {
  DomainEvents,
  PaymentRefundedEvent,
  VisitPaidEvent,
} from '../events/domain-events';
import { RealtimeBus } from '../events/realtime.bus';
import { RedisService } from '../redis/redis.service';
import { normalizePhoneZA } from '../utils/phone.util';
import { formatMoney } from '../utils/money';
import { ticketUrl } from '../utils/portal-url';
import { PaystackService, SOUTH_AFRICAN_BANKS } from './paystack.service';
import { TakeRateService } from './take-rate.service';
import { payLink, paymentFor, REPLACED } from './pay-link';
import { BranchScopedUser, scopeWhere } from '../membership/branch-scope.util';
import { safeReturnOrigin } from './return-origin';
import { systemEmail } from '../config/public-identity';
import { BookingRefundService } from './booking-refund.service';
import {
  confirmPaidVisit,
  isSlotGone,
  PAYMENT_ABANDONED,
} from './confirm-paid-visit';
import { isToDecide, REFUND_TO_DECIDE } from '../visit/customer-cancel';
import { raiseRecoveryAlert } from '../communication/csat-recovery';
import type {
  BookingPayment,
  Prisma,
  PaymentMethod,
  TenantPaymentAccount,
} from '@prisma/client';
import type { RefundPaymentDto } from './dto/refund.dto';
import type { ConnectBankDto } from './dto/payout-account.dto';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import Stripe from 'stripe';

const PAID_TOO_LATE =
  'Your payment arrived after this time was given away. Your money is being refunded. Please book another time.';

/** What is still owed. The amount the page sent only counts when nothing is priced. */
function amountToCharge(visit: BillableVisit, requested: number): number {
  const bill = billOf(visit);
  if (bill.total > 0 && bill.balanceDue === 0) {
    throw new BadRequestException('This visit is already paid.');
  }
  return bill.balanceDue || requested;
}

function isConnected(
  account: TenantPaymentAccount,
  provider: 'stripe' | 'paystack',
): boolean {
  return Boolean(
    provider === 'stripe'
      ? account.connectedAccountId
      : account.paystackSubaccountCode,
  );
}

/**
 * Stripe says whether it is ready. That only counts while Stripe is the one in
 * use, and never switches payments back on after the owner paused them.
 */
function followStripe(account: TenantPaymentAccount, status: string) {
  return account.provider === 'paystack' || account.accountStatus === 'DISABLED'
    ? {}
    : { accountStatus: status };
}

/** Paid on a page: a card payment through Paystack has no method of its own. */
const ONLINE = 'ONLINE';
const ONLINE_METHODS: PaymentMethod[] = [
  'STRIPE_ONLINE',
  'STRIPE_QR',
  'STRIPE_LINK',
];

@Injectable()
export class TenantPaymentsService {
  private readonly logger = new Logger(TenantPaymentsService.name);
  private stripe: Stripe;

  constructor(
    private readonly prisma: PrismaService,
    private readonly visitStepService: VisitStepService,
    private readonly invoiceService: InvoiceService,
    private readonly redisService: RedisService,
    private readonly paystackService: PaystackService,
    private readonly takeRateService: TakeRateService,
    private readonly realtime: RealtimeBus,
    private readonly refunds: BookingRefundService,
    @Optional()
    private readonly notificationOrchestrator?: NotificationOrchestratorService,
  ) {
    const stripeSecret = process.env.STRIPE_SECRET_KEY;
    if (stripeSecret) {
      this.stripe = new Stripe(stripeSecret, {
        apiVersion: '2025-01-27.acacia' as any,
      });
    } else {
      this.logger.warn('STRIPE_SECRET_KEY not set. Payments will not work.');
    }
  }

  // ── Onboarding ─────────────────────────────────────────────────────────────

  async createConnectAccount(tenantId: string) {
    if (!this.stripe) {
      throw new BadRequestException(
        'Stripe is not available on Qmova yet. Please contact support.',
      );
    }

    let account = await this.prisma.tenantPaymentAccount.findUnique({
      where: { tenantId },
    });

    if (!account) {
      account = await this.prisma.tenantPaymentAccount.create({
        data: { tenantId, provider: 'stripe' },
      });
    }

    if (account.connectedAccountId) {
      try {
        return await this.createAccountLink(account.connectedAccountId);
      } catch (err: any) {
        this.logger.warn(
          `Existing account ${account.connectedAccountId} failed for current Stripe mode: ${err.message}. Creating a new account.`,
        );
      }
    }

    // Create a new Express account on Stripe
    const stripeAccount = await this.stripe.accounts.create({
      type: 'express',
      capabilities: {
        card_payments: { requested: true },
        transfers: { requested: true },
      },
      metadata: { tenantId },
    });

    await this.prisma.tenantPaymentAccount.update({
      where: { tenantId },
      data: {
        connectedAccountId: stripeAccount.id,
        // A bank that is already connected keeps taking payments meanwhile.
        ...(isConnected(account, 'paystack')
          ? {}
          : { provider: 'stripe', accountStatus: 'ONBOARDING' }),
      },
    });

    return this.createAccountLink(stripeAccount.id);
  }

  /** Disconnects Stripe. A connected South African bank takes over. */
  async resetConnectAccount(tenantId: string) {
    return this.disconnect(tenantId, 'paystack', {
      connectedAccountId: null,
      chargesEnabled: false,
      payoutsEnabled: false,
      detailsSubmitted: false,
    });
  }

  private async disconnect(
    tenantId: string,
    other: 'stripe' | 'paystack',
    cleared: Prisma.TenantPaymentAccountUpdateInput,
  ) {
    const account = await this.prisma.tenantPaymentAccount.findUnique({
      where: { tenantId },
    });
    if (account) {
      const otherConnected = isConnected(account, other);
      await this.prisma.tenantPaymentAccount.update({
        where: { tenantId },
        data: {
          ...cleared,
          ...(otherConnected
            ? { provider: other }
            : { accountStatus: 'NOT_CONNECTED' }),
        },
      });
    }
    return { success: true };
  }

  // ── Paystack Direct Bank Payout Onboarding ─────────────────────────────────

  async listSouthAfricanBanks() {
    return this.paystackService.getSouthAfricanBanks();
  }

  async connectPaystackBank(tenantId: string, dto: ConnectBankDto) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');

    const businessName = dto.accountName || tenant.name || 'Tenant Business';
    const subaccount = await this.paystackService.createSubaccount({
      businessName,
      bankCode: dto.bankCode,
      accountNumber: dto.accountNumber,
      description: `Qmova Payouts for ${businessName}`,
    });

    const connected = {
      provider: 'paystack',
      accountStatus: 'ENABLED',
      paystackSubaccountCode: subaccount.subaccountCode,
      paystackBankCode: dto.bankCode,
      paystackBankName: dto.bankName,
      paystackAccountNumber: dto.accountNumber,
      paystackAccountName: subaccount.accountName || dto.accountName,
      onboardingCompletedAt: new Date(),
    };
    await this.prisma.tenantPaymentAccount.upsert({
      where: { tenantId },
      create: { tenantId, ...connected },
      update: connected,
    });

    return {
      success: true,
      subaccountCode: subaccount.subaccountCode,
      bankName: dto.bankName,
      accountNumberMasked: `•••• ${dto.accountNumber.slice(-4)}`,
      accountName: subaccount.accountName,
    };
  }

  /** Disconnects the South African bank. A connected Stripe takes over. */
  async resetPaystackAccount(tenantId: string) {
    return this.disconnect(tenantId, 'stripe', {
      paystackSubaccountCode: null,
      paystackBankCode: null,
      paystackBankName: null,
      paystackAccountNumber: null,
      paystackAccountName: null,
    });
  }

  private async createAccountLink(accountId: string) {
    let baseUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    const isLive = process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_');

    // Stripe live mode strictly requires an HTTPS public domain for redirect URLs.
    if (
      this.stripe &&
      isLive &&
      (baseUrl.includes('localhost') ||
        baseUrl.includes('127.0.0.1') ||
        !baseUrl.startsWith('https://'))
    ) {
      baseUrl =
        process.env.STRIPE_CONNECT_RETURN_URL_BASE ||
        'https://qmova.yqbuddy.com';
    }

    const accountLink = await this.stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${baseUrl}/dashboard/settings/payments?stripe=refresh`,
      return_url: `${baseUrl}/dashboard/settings/payments?stripe=return`,
      type: 'account_onboarding',
    });
    return { url: accountLink.url };
  }

  async toggleOnlinePayments(tenantId: string, enabled: boolean) {
    const account = await this.prisma.tenantPaymentAccount.findUnique({
      where: { tenantId },
    });
    if (!account) {
      if (enabled) {
        await this.prisma.tenantPaymentAccount.create({
          data: {
            tenantId,
            provider: 'paystack',
            accountStatus: 'ENABLED',
          },
        });
      }
      return { success: true, isOnlinePaymentsEnabled: enabled };
    }

    const newStatus = enabled ? 'ENABLED' : 'DISABLED';
    await this.prisma.tenantPaymentAccount.update({
      where: { tenantId },
      data: { accountStatus: newStatus },
    });

    return {
      success: true,
      isOnlinePaymentsEnabled: enabled,
      status: newStatus,
    };
  }

  async setActiveProvider(tenantId: string, provider: 'stripe' | 'paystack') {
    const account = await this.prisma.tenantPaymentAccount.findUnique({
      where: { tenantId },
    });
    if (!account || !isConnected(account, provider)) {
      throw new BadRequestException(
        'Connect this account first, then choose it for online payments.',
      );
    }
    await this.prisma.tenantPaymentAccount.update({
      where: { tenantId },
      data: { provider },
    });
    return { success: true, provider };
  }

  async getAccountStatus(tenantId: string) {
    const isTestMode =
      !process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_') &&
      !process.env.PAYSTACK_SECRET_KEY?.startsWith('sk_live_');
    const account = await this.prisma.tenantPaymentAccount.findUnique({
      where: { tenantId },
    });
    if (!account) {
      return {
        status: 'NOT_CONNECTED',
        isTestMode,
        provider: 'paystack',
        isOnlinePaymentsEnabled: false,
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
        stripe: {
          connected: false,
          accountId: null,
          chargesEnabled: false,
          payoutsEnabled: false,
          status: 'NOT_CONNECTED',
        },
        paystack: {
          connected: false,
          subaccountCode: null,
          bankName: null,
          bankCode: null,
          accountNumberMasked: null,
          accountName: null,
          status: 'NOT_CONNECTED',
        },
      };
    }

    const isPaystackConfigured = Boolean(account.paystackSubaccountCode);
    const isStripeConfigured = Boolean(account.connectedAccountId);
    // Stripe may still want details; the owner's own switch is on all the same.
    const isOnlinePaymentsEnabled = !['DISABLED', 'NOT_CONNECTED'].includes(
      account.accountStatus,
    );

    let stripeStatus = isStripeConfigured ? 'CONNECTED' : 'NOT_CONNECTED';
    let stripeChargesEnabled = account.chargesEnabled;
    let stripePayoutsEnabled = account.payoutsEnabled;

    if (this.stripe && account.connectedAccountId) {
      try {
        const stripeAccount = await this.stripe.accounts.retrieve(
          account.connectedAccountId,
        );
        stripeChargesEnabled = stripeAccount.charges_enabled;
        stripePayoutsEnabled = stripeAccount.payouts_enabled;
        stripeStatus =
          stripeChargesEnabled && stripePayoutsEnabled
            ? 'ENABLED'
            : 'RESTRICTED';

        await this.prisma.tenantPaymentAccount.update({
          where: { tenantId },
          data: {
            chargesEnabled: stripeAccount.charges_enabled,
            payoutsEnabled: stripeAccount.payouts_enabled,
            detailsSubmitted: stripeAccount.details_submitted,
            ...followStripe(account, stripeStatus),
          },
        });
      } catch (err: any) {
        this.logger.warn(
          `Failed to retrieve Stripe account ${account.connectedAccountId}: ${err.message}`,
        );
        if (
          err?.code === 'resource_missing' ||
          err?.message?.includes('No such account') ||
          err?.statusCode === 404
        ) {
          stripeStatus = 'NOT_CONNECTED';
          stripeChargesEnabled = false;
          stripePayoutsEnabled = false;
        }
      }
    }

    const currentProvider =
      account.provider || (isStripeConfigured ? 'stripe' : 'paystack');

    const effectiveChargesEnabled =
      isOnlinePaymentsEnabled &&
      (currentProvider === 'paystack'
        ? isPaystackConfigured
        : isStripeConfigured && stripeChargesEnabled);

    const effectivePayoutsEnabled =
      isOnlinePaymentsEnabled &&
      (currentProvider === 'paystack'
        ? isPaystackConfigured
        : stripePayoutsEnabled);

    return {
      provider: currentProvider,
      status: account.accountStatus,
      isOnlinePaymentsEnabled,
      isTestMode,
      accountId:
        currentProvider === 'paystack'
          ? account.paystackSubaccountCode
          : account.connectedAccountId,
      chargesEnabled: effectiveChargesEnabled,
      payoutsEnabled: effectivePayoutsEnabled,
      detailsSubmitted: account.detailsSubmitted,
      stripe: {
        connected: isStripeConfigured,
        accountId: account.connectedAccountId,
        chargesEnabled: stripeChargesEnabled,
        payoutsEnabled: stripePayoutsEnabled,
        status: stripeStatus,
      },
      paystack: {
        connected: isPaystackConfigured,
        subaccountCode: account.paystackSubaccountCode,
        bankName: account.paystackBankName,
        bankCode: account.paystackBankCode,
        accountNumberMasked: account.paystackAccountNumber
          ? `•••• ${account.paystackAccountNumber.slice(-4)}`
          : null,
        accountName: account.paystackAccountName,
        status: isPaystackConfigured ? 'ENABLED' : 'NOT_CONNECTED',
      },
    };
  }

  // ── Payment Processing ────────────────────────────────────────────────────

  /**
   * Creates a PaymentIntent for a specific booking/visit step.
   * Uses "Direct Charges" pattern: The tenant is the Merchant of Record,
   * Qmova collects an application_fee_amount.
   */
  async createPaymentIntent(
    tenantId: string,
    amount: number, // In cents (e.g., ZAR cents)
    metadata: {
      visitId?: string;
      visitStepId?: string;
      appointmentId?: string;
      description?: string;
      customerEmail?: string;
      customerName?: string;
      customerPhone?: string;
      returnOrigin?: string;
    },
  ) {
    if (!tenantId || !(metadata.visitId || metadata.appointmentId)) {
      throw new BadRequestException('Choose what is being paid.');
    }
    let finalAmount = Math.round(amount);
    let visit: any = null;
    let appt: any = null;

    // Server-side amount validation & tenant ownership check
    if (metadata.visitId) {
      visit = await this.prisma.visit.findUnique({
        where: { id: metadata.visitId },
        include: {
          customer: true,
          visitSteps: { include: { templateStep: true } },
          ...BILL_INCLUDE,
        },
      });
      if (!visit || visit.tenantId !== tenantId) {
        throw new BadRequestException('Invalid visit or tenant mismatch');
      }
      if (visit.currentState === 'CANCELLED') {
        throw new BadRequestException('This booking was cancelled.');
      }

      // 1. If paying for a specific SEF journey step with configured stepPrice
      if (metadata.visitStepId) {
        const targetStep = visit.visitSteps?.find(
          (s: any) => s.id === metadata.visitStepId,
        );
        if (targetStep?.templateStep?.stepPrice) {
          finalAmount = targetStep.templateStep.stepPrice;
        } else {
          finalAmount = amountToCharge(visit, finalAmount);
        }
      } else {
        finalAmount = amountToCharge(visit, finalAmount);
      }
    } else if (metadata.appointmentId) {
      appt = await this.prisma.appointment.findUnique({
        where: { id: metadata.appointmentId },
        include: { service: true, customer: true },
      });
      if (!appt || appt.tenantId !== tenantId) {
        throw new BadRequestException('Invalid appointment or tenant mismatch');
      }
      if (appt.service?.basePrice) {
        finalAmount = Math.round(appt.service.basePrice);
      }
    }

    if (visit) metadata.description ||= paymentFor(visit);

    const account = await this.prisma.tenantPaymentAccount.findUnique({
      where: { tenantId },
    });

    if (
      !account ||
      (!account.connectedAccountId && !account.paystackSubaccountCode) ||
      account.accountStatus !== 'ENABLED'
    ) {
      throw new BadRequestException(
        'This business cannot take online payments right now. Please pay at the desk.',
      );
    }

    // The money the price is in, never a guess: 50 dollars is not 50 rand.
    const currency = (
      (visit ?? appt)?.service?.priceCurrency || account.currency
    ).toLowerCase();

    // ── Paystack Direct Bank Payout Branch ────────────────────────────────────
    if (
      account.provider === 'paystack' ||
      (account.paystackSubaccountCode && !account.connectedAccountId)
    ) {
      if (
        !account.paystackSubaccountCode ||
        account.accountStatus !== 'ENABLED'
      ) {
        throw new BadRequestException(
          'This business cannot take online payments yet. Please pay at the desk.',
        );
      }
      if (currency !== 'zar') {
        throw new BadRequestException(
          'Online payments here are in rand only. Please pay at the desk.',
        );
      }

      // 10/10 High Entropy Collision-Proof Reference
      const reference = `qmova_${Date.now()}_${Math.random().toString(36).substring(2, 9)}_${Math.floor(Math.random() * 1000)}`;
      const portal = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { customPortalDomain: true, customPortalDomainStatus: true },
      });
      const returnOrigin = safeReturnOrigin(metadata.returnOrigin, portal);
      const callbackTarget =
        visit?.accessToken ||
        metadata.visitId ||
        metadata.appointmentId ||
        'payment';
      const callbackUrl = `${returnOrigin}/customer/status/${callbackTarget}?paystack_ref=${reference}`;

      // Cancel any older PENDING booking payments for this visit to prevent ghost attempts
      if (metadata.visitId) {
        await this.prisma.bookingPayment.updateMany({
          where: {
            visitId: metadata.visitId,
            status: 'PENDING',
          },
          data: {
            status: 'CANCELLED',
            refundReason: REPLACED,
          },
        });
      }

      const resolvedEmail =
        metadata.customerEmail && metadata.customerEmail.includes('@')
          ? metadata.customerEmail.trim()
          : visit?.customer?.email && visit.customer.email.includes('@')
            ? visit.customer.email.trim()
            : appt?.customer?.email && appt.customer.email.includes('@')
              ? appt.customer.email.trim()
              : null;

      // Paystack needs some address; without the customer's, use our own.
      const customerEmailForPaystack = resolvedEmail || systemEmail();

      const paystackRes = await this.paystackService.initializeTransaction({
        email: customerEmailForPaystack,
        amountInCents: finalAmount,
        subaccountCode: account.paystackSubaccountCode,
        reference,
        callbackUrl,
        metadata: {
          tenantId,
          visitId: metadata.visitId,
          visitStepId: metadata.visitStepId,
          appointmentId: metadata.appointmentId,
          customerName: metadata.customerName,
          customerPhone: metadata.customerPhone,
        },
      });

      const bookingPayment = await this.prisma.bookingPayment.create({
        data: {
          tenantId,
          tenantPaymentAccountId: account.id,
          appointmentId: metadata.appointmentId,
          visitId: metadata.visitId,
          visitStepId: metadata.visitStepId,
          amount: finalAmount,
          // No Qmova fee is taken on Paystack payments, so none is recorded.
          platformFeeAmount: 0,
          tenantNetAmount: finalAmount,
          currency: currency.toUpperCase(),
          paystackReference: reference,
          paystackAccessCode: paystackRes.accessCode,
          paystackAuthorizationUrl: paystackRes.authorizationUrl,
          status: 'PENDING',
          description: metadata.description,
        },
      });

      return {
        provider: 'paystack',
        reference,
        accessCode: paystackRes.accessCode,
        authorizationUrl: paystackRes.authorizationUrl,
        publicKey: this.paystackService.publicKey,
        paymentId: bookingPayment.id,
        amount: finalAmount,
        currency: currency.toUpperCase(),
      };
    }

    if (!this.stripe) {
      throw new BadRequestException(
        'This business cannot take online payments right now. Please pay at the desk.',
      );
    }

    // Minimum charge amount validation for Stripe (prevents Stripe 500 rejection)
    // Stripe requires non-settlement currencies to convert to at least 30 GBP pence (~R8.00 / $0.50 / €0.50)
    const minAmountsInCents: Record<string, number> = {
      zar: 800, // R8.00 (~35p) safely meets Stripe 30 pence requirement
      gbp: 30, // 30p
      usd: 50, // $0.50
      eur: 50, // €0.50
    };
    const minRequired = minAmountsInCents[currency] || 50;
    if (finalAmount < minRequired) {
      const displayCurr = currency.toUpperCase();
      const formattedMin = (minRequired / 100).toFixed(2);
      const formattedCurr = (finalAmount / 100).toFixed(2);
      throw new BadRequestException(
        `Amount ${displayCurr} ${formattedCurr} is below the online card processing threshold of ${displayCurr} ${formattedMin}.`,
      );
    }

    // Platform fee: the tenant's take-rate (bps + fixed + cap) when set,
    // otherwise the legacy per-account percent/fixed (default 5%).
    const { fee: applicationFeeAmount, net: tenantNetAmount } =
      await this.takeRateService.feeFor(tenantId, finalAmount, {
        percent: account.platformFeePercent ?? 5.0,
        fixed: account.platformFeeFixed ?? 0,
      });

    // Create Stripe PaymentIntent directly on the connected account
    let paymentIntent: any;
    try {
      const stripeParams: any = {
        amount: finalAmount,
        currency,
        automatic_payment_methods: { enabled: true },
        application_fee_amount: applicationFeeAmount,
        metadata: {
          ...metadata,
          tenantId,
        },
        description: metadata.description || 'Qmova Booking Payment',
      };

      // Pay links no longer expose the customer's email to the browser, so
      // fall back to the email stored on the booking for the receipt.
      const receiptEmail =
        metadata.customerEmail && metadata.customerEmail.includes('@')
          ? metadata.customerEmail.trim()
          : [visit?.customer?.email, appt?.customer?.email].find(
              (e: any) => typeof e === 'string' && e.includes('@'),
            );
      if (receiptEmail) {
        stripeParams.receipt_email = receiptEmail.trim();
      }

      paymentIntent = await this.stripe.paymentIntents.create(stripeParams, {
        stripeAccount: account.connectedAccountId || undefined, // DIRECT CHARGE
      });
    } catch (stripeErr: any) {
      this.logger.error(
        `Stripe createPaymentIntent failed: ${stripeErr.message}`,
        stripeErr.stack,
      );
      throw new BadRequestException(
        stripeErr.raw?.message ||
          stripeErr.message ||
          'Failed to initialize Stripe payment. Please check payment gateway configuration.',
      );
    }

    // Record the payment intent in our DB (amounts in integer cents)
    const bookingPayment = await this.prisma.bookingPayment.create({
      data: {
        tenantId,
        tenantPaymentAccountId: account.id,
        appointmentId: metadata.appointmentId,
        visitId: metadata.visitId,
        visitStepId: metadata.visitStepId,
        amount: finalAmount, // Store in integer cents
        platformFeeAmount: applicationFeeAmount,
        tenantNetAmount: tenantNetAmount,
        currency: currency.toUpperCase(),
        stripePaymentIntentId: paymentIntent.id,
        status: 'PENDING',
        description: metadata.description,
      },
    });

    const publishableKey =
      process.env.STRIPE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

    if (!publishableKey) {
      throw new BadRequestException(
        'Stripe publishable key is not configured on the server. Please set STRIPE_PUBLISHABLE_KEY in environment variables.',
      );
    }

    return {
      clientSecret: paymentIntent.client_secret,
      paymentId: bookingPayment.id,
      publishableKey,
      amount: finalAmount,
      currency: currency.toUpperCase(),
    };
  }

  async getPayment(paymentId: string) {
    const payment = await this.prisma.bookingPayment.findUnique({
      where: { id: paymentId },
      include: {
        paymentAccount: true,
        visit: { include: { customer: true, ...BILL_INCLUDE } },
        visitStep: { select: { status: true } },
        appointment: {
          include: {
            customer: true,
          },
        },
      },
    });
    if (!payment) throw new BadRequestException('Payment not found');
    return payment;
  }

  async payLink(
    user: BranchScopedUser & { tenantId: string },
    visitId: string,
    visitStepId?: string,
  ) {
    await this.invoiceService.assertVisitInScope(user, user.tenantId, visitId);
    return payLink(this.prisma, user.tenantId, visitId, visitStepId);
  }

  /**
   * PUBLIC (unauthenticated) view of a payment, used by customer pay links.
   * Returns only what the checkout page needs — never bank details of the
   * tenant's payout account or unrelated customer data.
   */
  async getPublicPayment(paymentId: string) {
    const payment = await this.getPayment(paymentId);
    const customer = payment.visit?.customer || payment.appointment?.customer;
    const supersededBy = (payment.metadata as any)?.supersededByPaymentId;
    const { visit } = payment;
    // Every try at paying makes a new payment, so a link that was opened
    // before stands for what is owed now, not for its own first try.
    const open =
      !supersededBy &&
      (payment.status === 'PENDING' ||
        payment.status === 'FAILED' ||
        (payment.status === 'CANCELLED' && payment.refundReason === REPLACED));
    const bill =
      open && visit && !payment.visitStepId ? billOf(visit) : undefined;
    const paidSince =
      payment.visitStep?.status === 'DONE' ||
      Boolean(bill?.total && !bill.balanceDue);
    return {
      id: payment.id,
      tenantId: payment.tenantId,
      amount: bill?.balanceDue || payment.amount,
      currency: payment.currency,
      status: payment.status,
      isSettled:
        payment.status === 'SUCCEEDED' || !!supersededBy || (open && paidSince),
      // A link that was cancelled or refunded must not show a card form.
      isPayable: open && !paidSince && visit?.currentState !== 'CANCELLED',
      /** The place is only kept for a short while. */
      isHeld: visit?.currentState === 'PENDING_PAYMENT',
      /** They took too long and the place was given up. */
      ranOut: visit?.cancelReason === PAYMENT_ABANDONED,
      description: payment.description,
      visitId: payment.visitId,
      visitStepId: payment.visitStepId,
      tenantPaymentAccount: payment.paymentAccount
        ? {
            connectedAccountId: payment.paymentAccount.connectedAccountId,
            provider: payment.paymentAccount.provider,
          }
        : null,
      // Name only: anyone holding the link can read this response, so the
      // customer's email and phone stay on the server. Checkout uses the
      // stored contact details when it creates the Stripe/Paystack payment.
      customer: customer ? { name: customer.name } : null,
    };
  }

  /**
   * PUBLIC completion endpoint. A customer can only move a payment to
   * SUCCEEDED when the payment provider confirms it. Manual methods
   * (cash, EFT, terminal) must be recorded by authenticated staff.
   *
   * `settledByPaymentId` supports pay links: the checkout creates a new
   * provider-backed payment; once that one is verified SUCCEEDED, the
   * original link payment is closed as superseded (not double-counted).
   */
  async completePaymentPublic(
    paymentId: string,
    opts: { settledByPaymentId?: string } = {},
  ) {
    const payment = await this.prisma.bookingPayment.findUnique({
      where: { id: paymentId },
    });
    if (!payment) throw new BadRequestException('Payment not found');
    if (payment.status === 'SUCCEEDED')
      return { id: payment.id, status: payment.status };

    if (opts.settledByPaymentId && opts.settledByPaymentId !== paymentId) {
      const settling = await this.prisma.bookingPayment.findUnique({
        where: { id: opts.settledByPaymentId },
      });
      const sameTarget =
        !!settling &&
        settling.tenantId === payment.tenantId &&
        (settling.visitId ?? null) === (payment.visitId ?? null) &&
        (settling.visitStepId ?? null) === (payment.visitStepId ?? null);
      if (
        !settling ||
        settling.status !== 'SUCCEEDED' ||
        !sameTarget ||
        settling.amount < payment.amount
      ) {
        throw new BadRequestException(
          'Settling payment is not verified for this payment',
        );
      }
      const updated = await this.prisma.bookingPayment.update({
        where: { id: paymentId },
        data: {
          status: 'CANCELLED',
          metadata: {
            ...((payment.metadata as any) || {}),
            supersededByPaymentId: settling.id,
          },
        },
      });
      return { id: updated.id, status: 'SUCCEEDED', supersededBy: settling.id };
    }

    if (payment.stripePaymentIntentId) {
      // completePayment verifies the intent with Stripe for non-manual methods.
      const done = await this.completePayment(paymentId, 'CARD');
      if (done.refundedAmount >= done.amount) {
        throw new BadRequestException(PAID_TOO_LATE);
      }
      return { id: done.id, status: done.status };
    }

    if (payment.paystackReference) {
      const result = await this.verifyPublicPaystackPayment(
        payment.paystackReference,
      );
      if (!result.isSuccessful) {
        throw new BadRequestException(
          result.status === 'REFUNDED'
            ? PAID_TOO_LATE
            : 'Payment has not been confirmed',
        );
      }
      return { id: payment.id, status: 'SUCCEEDED' };
    }

    throw new UnauthorizedException(
      'This payment must be confirmed by staff at the counter',
    );
  }

  /**
   * Staff completion (authenticated). Enforces that the payment belongs to
   * the caller's tenant and records the acting user.
   */
  async completePaymentAsStaff(
    tenantId: string,
    userId: string,
    paymentId: string,
    method?: string,
    extra: {
      proofUrl?: string;
      description?: string;
      sendReceipt?: boolean;
    } = {},
  ) {
    const payment = await this.prisma.bookingPayment.findUnique({
      where: { id: paymentId },
      select: { tenantId: true },
    });
    if (!payment || payment.tenantId !== tenantId) {
      throw new NotFoundException('Payment not found');
    }
    return this.completePayment(paymentId, method, {
      ...extra,
      staffId: userId,
    });
  }

  async completePayment(
    paymentId: string,
    method?: string,
    extra: {
      proofUrl?: string;
      description?: string;
      staffId?: string;
      sendReceipt?: boolean;
    } = {},
  ) {
    const payment = await this.prisma.bookingPayment.findUnique({
      where: { id: paymentId },
      include: { paymentAccount: true },
    });
    if (!payment) throw new BadRequestException('Payment not found');
    // A late or repeated "paid" notice must not bring back refunded money.
    if (
      payment.status === 'SUCCEEDED' ||
      payment.status === 'REFUNDED' ||
      payment.status === 'PARTIALLY_REFUNDED'
    ) {
      return payment;
    }

    const manualMethods = [
      'CASH',
      'CARD_TERMINAL',
      'EFT',
      'OTHER',
      'OFFLINE_CASH',
      'MANUAL',
      'COUNTER',
    ];
    const isManualMethod = manualMethods.includes((method || '').toUpperCase());

    if (
      !isManualMethod &&
      payment.stripePaymentIntentId &&
      payment.paymentAccount?.connectedAccountId
    ) {
      // Verify with Stripe for online card payments
      const intent = await this.stripe.paymentIntents.retrieve(
        payment.stripePaymentIntentId,
        undefined,
        { stripeAccount: payment.paymentAccount.connectedAccountId },
      );
      if (intent.status !== 'succeeded') {
        throw new BadRequestException(
          `Payment intent is not succeeded. Status: ${intent.status}`,
        );
      }
    } else if (
      isManualMethod &&
      payment.stripePaymentIntentId &&
      payment.paymentAccount?.connectedAccountId
    ) {
      // If customer paid manually in person, cancel the unused Stripe payment intent so it doesn't stay open
      try {
        await this.stripe.paymentIntents.cancel(
          payment.stripePaymentIntentId,
          { cancellation_reason: 'abandoned' },
          { stripeAccount: payment.paymentAccount.connectedAccountId },
        );
      } catch (err: any) {
        this.logger.warn(
          `Could not cancel Stripe payment intent ${payment.stripePaymentIntentId}: ${err?.message}`,
        );
      }
    }

    const standardAllowedMethods = ['CASH', 'CARD_TERMINAL', 'EFT', 'OTHER'];
    const normalizedMethod =
      method && standardAllowedMethods.includes(method.toUpperCase())
        ? (method.toUpperCase() as any)
        : method?.toUpperCase() === 'OFFLINE_CASH'
          ? 'CASH'
          : payment.method;

    const settled = await this.settlePayment(
      payment,
      {
        status: 'SUCCEEDED',
        ...(method ? { stripePaymentMethodType: method } : {}),
        ...(normalizedMethod ? { method: normalizedMethod } : {}),
        ...(extra.proofUrl ? { proofUrl: extra.proofUrl } : {}),
        ...(extra.description ? { description: extra.description } : {}),
        ...(extra.staffId ? { recordedByStaffId: extra.staffId } : {}),
      },
      !isManualMethod,
    );
    const updated = await this.prisma.bookingPayment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    if (!settled) return updated;

    if (updated.visitStepId) {
      // If this was an in-service payment, complete the step using advanceStep to trigger transitions
      const step = await this.prisma.visitStep.findUnique({
        where: { id: updated.visitStepId },
      });
      if (step && step.status !== 'DONE' && step.status !== 'SKIPPED') {
        if (step.status === 'PENDING') {
          await this.visitStepService.activateStep(
            step.tenantId,
            step.id,
            'SYSTEM',
          );
        }
        await this.visitStepService.advanceStep(
          step.tenantId,
          step.id,
          'SYSTEM',
          {
            outcome: 'SUCCESS',
            staffNotes: 'Payment succeeded',
          },
        );
      }
    } else if (updated.visitId) {
      // It's an upfront booking payment: the visit was confirmed with it. Wake
      // the outbox so notifications and WebSocket events go out in real time.
      this.redisService.client
        .publish('outbox_events', 'WAKE_UP')
        .catch((err: any) =>
          this.logger.warn(
            `Failed to wake up outbox via Redis: ${err.message}`,
          ),
        );

      await this.refreshBill(updated.visitId);
    }

    await this.sendReceipt(updated.id, extra.sendReceipt);

    // Reset any active WhatsApp chat session for this customer so they cleanly return to step 0
    try {
      const targetCustomer =
        (updated.visitId
          ? (
              await this.prisma.visit.findUnique({
                where: { id: updated.visitId },
                include: { customer: true },
              })
            )?.customer
          : null) ||
        (updated.appointmentId
          ? (
              await this.prisma.appointment.findUnique({
                where: { id: updated.appointmentId },
                include: { customer: true },
              })
            )?.customer
          : null);

      if (targetCustomer?.phone) {
        const normalized = normalizePhoneZA(targetCustomer.phone);
        await this.prisma.chatSession.updateMany({
          where: { tenantId: payment.tenantId, phone: normalized },
          data: { step: 0, context: {}, lastActive: new Date() },
        });
      }
    } catch (sessionErr: any) {
      this.logger.warn(
        `Failed to reset chat session on payment completion: ${sessionErr.message}`,
      );
    }

    return updated;
  }

  /**
   * Marks a payment paid and confirms the visit it was for, or neither. False
   * when another notice got there first, or when the time was given away before
   * the money arrived: then the customer is refunded.
   */
  private async settlePayment(
    payment: Pick<
      BookingPayment,
      'id' | 'tenantId' | 'visitId' | 'visitStepId'
    >,
    paid: Prisma.BookingPaymentUncheckedUpdateManyInput,
    online: boolean,
  ): Promise<boolean> {
    const open = {
      id: payment.id,
      status: {
        notIn: ['SUCCEEDED', 'REFUNDED', 'PARTIALLY_REFUNDED'],
      },
    } satisfies Prisma.BookingPaymentWhereInput;
    const { visitId } = payment;
    if (!visitId || payment.visitStepId) {
      const { count } = await this.prisma.bookingPayment.updateMany({
        where: open,
        data: paid,
      });
      return count > 0;
    }
    try {
      const settled = await this.prisma.$transaction(
        async (tx) => {
          const { count } = await tx.bookingPayment.updateMany({
            where: open,
            data: paid,
          });
          if (count > 0) await confirmPaidVisit(tx, visitId, online);
          return count > 0;
        },
        { timeout: 15_000 },
      );
      if (settled) await this.realtime.visitPaid(visitId, payment.tenantId);
      return settled;
    } catch (e) {
      if (!isSlotGone(e)) throw e;
    }
    const { count } = await this.prisma.bookingPayment.updateMany({
      where: open,
      data: paid,
    });
    if (count > 0) await this.refundLatePayment(payment, visitId);
    return false;
  }

  /** The money is in either way: a problem with the invoice must not undo it. */
  private async refreshBill(visitId: string) {
    try {
      await this.invoiceService.refreshBill(visitId);
    } catch (err: any) {
      this.logger.error(
        `Could not update the invoice of visit ${visitId}: ${err.message}`,
      );
    }
  }

  private async refundLatePayment(
    payment: Pick<BookingPayment, 'id' | 'tenantId'>,
    visitId: string,
  ) {
    let body =
      'This customer paid after their booking time was given away. The payment is being refunded. Please contact them to book another time.';
    try {
      await this.refunds.refund(payment.tenantId, payment.id, {
        reason: 'The time was taken before the payment arrived',
      });
    } catch (e: any) {
      this.logger.error(
        `Late payment ${payment.id} could not be refunded: ${e?.message}`,
      );
      body =
        'This customer paid after their booking time was given away, and the refund did not go through. Please refund them under Payments and contact them to book another time.';
    }
    try {
      const visit = await this.prisma.visit.findUnique({
        where: { id: visitId },
        select: { customer: { select: { phone: true } } },
      });
      await raiseRecoveryAlert(
        this.prisma,
        {
          tenantId: payment.tenantId,
          customerPhone: visit?.customer?.phone ?? '',
          visitId,
          body,
        },
        this.realtime,
      );
    } catch (e: any) {
      this.logger.error(`Late payment alert failed: ${e?.message}`);
    }
  }

  /** Closes an unpaid checkout. False when it can no longer be closed. */
  async cancelStripePaymentIntent(
    paymentIntentId: string,
    connectedAccountId?: string | null,
  ): Promise<boolean> {
    if (!this.stripe) return false;
    try {
      await this.stripe.paymentIntents.cancel(
        paymentIntentId,
        { cancellation_reason: 'abandoned' },
        connectedAccountId ? { stripeAccount: connectedAccountId } : undefined,
      );
      return true;
    } catch (err: any) {
      this.logger.warn(
        `Could not cancel Stripe payment intent ${paymentIntentId}: ${err?.message}`,
      );
      return false;
    }
  }

  async recordManualPayment(
    tenantId: string,
    visitId: string,
    amount: number,
    method: string,
    description?: string,
    extra: {
      source?: 'CHECKIN' | 'CHECKOUT';
      staffId?: string;
      proofUrl?: string;
      sendReceipt?: boolean;
    } = {},
  ) {
    const allowedMethods = ['CASH', 'CARD_TERMINAL', 'EFT', 'OTHER'];
    const normalizedMethod = allowedMethods.includes(
      (method || '').toUpperCase(),
    )
      ? (method.toUpperCase() as any)
      : 'OTHER';
    if (typeof amount !== 'number' || isNaN(amount) || amount < 0) {
      throw new BadRequestException(
        'Amount must be a valid non-negative number',
      );
    }
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        service: true,
        visitSteps: {
          include: { templateStep: true },
          orderBy: { stepOrder: 'asc' },
        },
      },
    });
    if (!visit || visit.tenantId !== tenantId) {
      throw new BadRequestException('Visit not found');
    }

    // Check if visit has a PAYMENT step awaiting completion
    const paymentStep = visit.visitSteps?.find(
      (s: any) =>
        s.type === 'PAYMENT' &&
        s.status !== 'DONE' &&
        s.status !== 'SKIPPED' &&
        !s.isSkipped,
    );

    const data = {
      tenantId,
      visitId,
      visitStepId: paymentStep?.id || null,
      amount,
      platformFeeAmount: 0,
      tenantNetAmount: amount,
      currency: visit.service?.priceCurrency || 'ZAR',
      status: 'SUCCEEDED',
      stripePaymentMethodType: method,
      method: normalizedMethod,
      source:
        extra.source ??
        (visit.currentState === 'PENDING_PAYMENT' ? 'CHECKIN' : 'CHECKOUT'),
      recordedByStaffId: extra.staffId,
      proofUrl: extra.proofUrl,
      description:
        description ||
        (amount === 0
          ? 'Complimentary / Free Service'
          : 'Manual Payment at Counter'),
    } satisfies Prisma.BookingPaymentUncheckedCreateInput;
    // One at a time per visit: the same payment pressed on two screens counts once.
    const payment = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Visit" WHERE id = ${visitId} FOR UPDATE`;
      if (amount > 0) await this.assertStillToPay(tx, data);
      return tx.bookingPayment.create({ data });
    });

    // Advance payment visit step in journey builder flow if present
    if (paymentStep) {
      try {
        if (paymentStep.status === 'PENDING') {
          await this.visitStepService.activateStep(
            tenantId,
            paymentStep.id,
            extra.staffId || 'SYSTEM',
          );
        }
        await this.visitStepService.advanceStep(
          tenantId,
          paymentStep.id,
          extra.staffId || 'SYSTEM',
          {
            outcome: 'SUCCESS',
            staffNotes:
              description ||
              `Counter payment completed via ${normalizedMethod}`,
          },
        );
        await this.prisma.visitStep.update({
          where: { id: paymentStep.id },
          data: {
            amountCharged: amount,
            paymentRef: extra.proofUrl || description || normalizedMethod,
            paymentStatus: 'PAID',
          },
        });
      } catch (stepErr: any) {
        this.logger.warn(
          `Failed to advance payment step ${paymentStep.id}: ${stepErr.message}`,
        );
      }
    }

    await this.refreshBill(visit.id);

    if (visit.currentState === 'PENDING_PAYMENT') {
      let newState = 'WAITING';
      if (visit.scheduledTime) {
        newState = visit.service.requireManualCheckIn ? 'CREATED' : 'SCHEDULED';
      }
      await this.prisma.visit.update({
        where: { id: visit.id },
        data: { currentState: newState as any },
      });
      await this.prisma.outboxEvent.create({
        data: {
          type: 'VISIT_UPDATED',
          payload: { visitId: visit.id },
          status: 'PENDING',
        },
      });
    }

    await this.realtime.visitPaid(visit.id, tenantId, extra.staffId);

    // Broadcast real-time WebSocket events for instant UI reactivity
    this.realtime.broadcastTenantUpdate(tenantId, 'VISIT_UPDATED', {
      visitId: visit.id,
      locationId: visit.locationId,
    });
    this.realtime.broadcastTenantUpdate(tenantId, 'PAYMENT_RECORDED', {
      payment,
      visitId: visit.id,
      locationId: visit.locationId,
    });

    await this.sendReceipt(payment.id, extra.sendReceipt);

    return payment;
  }

  /** Refuses a payment that is on record already. */
  private async assertStillToPay(
    tx: Prisma.TransactionClient,
    payment: {
      visitId: string;
      visitStepId: string | null;
      amount: number;
      method: PaymentMethod;
    },
  ) {
    const same = await tx.bookingPayment.findFirst({
      where: {
        visitId: payment.visitId,
        amount: payment.amount,
        method: payment.method,
        status: 'SUCCEEDED',
        createdAt: { gt: new Date(Date.now() - 10_000) },
      },
      select: { id: true },
    });
    if (same) throw new ConflictException('This payment is already recorded.');
    if (payment.visitStepId) return;
    const { total, balanceDue } = billOf(
      await tx.visit.findUniqueOrThrow({
        where: { id: payment.visitId },
        include: BILL_INCLUDE,
      }),
    );
    if (total > 0 && balanceDue <= 0)
      throw new ConflictException('This visit is already paid in full.');
  }

  @OnEvent(DomainEvents.VisitPaid)
  async onVisitPaid({ receipt }: VisitPaidEvent): Promise<void> {
    if (receipt) await this.sendReceipt(receipt.paymentId, receipt.asked);
  }

  @OnEvent(DomainEvents.PaymentRefunded)
  async onRefunded({ paymentId, amount }: PaymentRefundedEvent) {
    await this.tellCustomer('PAYMENT_REFUNDED', paymentId, amount);
  }

  /** `asked` is the tick at the desk; without it the business setting decides. */
  async sendReceipt(paymentId: string, asked?: boolean) {
    if (asked === false) return;
    await this.tellCustomer('INVOICE_RECEIPT', paymentId, undefined, asked);
  }

  /** A message about one payment. Never fails: the money already moved. */
  private async tellCustomer(
    message: 'INVOICE_RECEIPT' | 'PAYMENT_REFUNDED' | 'PAYMENT_KEPT',
    paymentId: string,
    amount?: number,
    asked?: boolean,
  ) {
    try {
      const payment = await this.prisma.bookingPayment.findUnique({
        where: { id: paymentId },
        include: {
          visit: {
            include: {
              customer: true,
              service: true,
              queue: true,
              tenant: true,
              location: true,
            },
          },
          appointment: {
            include: {
              customer: true,
              service: true,
              tenant: true,
            },
          },
          tenant: true,
        },
      });

      if (!payment || payment.amount <= 0) return;

      const tenant = payment.tenant;
      const settings = tenant.communicationConfig as {
        autoSendInvoice?: boolean;
      } | null;
      if (
        message === 'INVOICE_RECEIPT' &&
        !asked &&
        settings?.autoSendInvoice === false
      ) {
        return;
      }
      const customer = payment.visit?.customer || payment.appointment?.customer;
      const rawPhone = customer?.phone || null;

      if (!rawPhone && !customer?.email) {
        this.logger.log(
          `${message}: no phone or email for payment ${paymentId}`,
        );
        return;
      }

      // Email and WhatsApp, as chosen on the Messages page.
      const { visit, appointment } = payment;
      await this.notificationOrchestrator?.dispatch(tenant.id, message, {
        id: visit?.id ?? appointment!.id,
        accessToken: visit?.accessToken ?? undefined,
        displayId: visit?.displayId ?? undefined,
        customerName: customer?.name || undefined,
        customerPhone: rawPhone || undefined,
        customerEmail: customer?.email || undefined,
        serviceId: (visit ?? appointment)?.serviceId ?? undefined,
        serviceName: (visit ?? appointment)?.service?.name,
        locationId: (visit ?? appointment)?.locationId ?? undefined,
        locationName: visit?.location?.name,
        locationTimezone: visit?.location?.timezone ?? undefined,
        trackingUrl: visit?.accessToken ? ticketUrl(visit) : undefined,
        amountPaid: formatMoney(amount ?? payment.amount, payment.currency),
      });
    } catch (err: any) {
      this.logger.error(
        `${message} for payment ${paymentId} not sent: ${err.message}`,
      );
    }
  }

  async refundPayment(
    tenantId: string,
    paymentId: string,
    dto: RefundPaymentDto = {},
    userId?: string,
  ) {
    return this.refunds.refund(tenantId, paymentId, dto, userId);
  }

  /**
   * Settles a refund question without a refund, and tells the customer.
   * Asking twice changes nothing.
   */
  async keepPayment(tenantId: string, paymentId: string, userId?: string) {
    const payment = await this.prisma.bookingPayment.findFirst({
      where: { id: paymentId, tenantId },
      select: {
        status: true,
        amount: true,
        refundedAmount: true,
        visit: { select: { id: true, currentState: true, metadata: true } },
      },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    const { visit } = payment;
    if (visit?.currentState !== 'CANCELLED') {
      throw new BadRequestException('This visit is not cancelled.');
    }
    if (payment.refundedAmount > 0) {
      throw new ConflictException('This payment was already refunded.');
    }
    if (!isToDecide(payment)) return { success: true };
    const was = (visit.metadata ?? {}) as Prisma.JsonObject;
    const settled = await this.prisma.$transaction(async (tx) => {
      // Takes the payment first, as a refund does: only one of them comes first.
      const { count: unrefunded } = await tx.bookingPayment.updateMany({
        where: { id: paymentId, refundedAmount: 0 },
        data: { updatedAt: new Date() },
      });
      if (unrefunded === 0) {
        throw new ConflictException('This payment was already refunded.');
      }
      const { count } = await tx.visit.updateMany({
        where: { id: visit.id, OR: REFUND_TO_DECIDE.visit.OR },
        data: {
          metadata: {
            ...was,
            cancellation: {
              ...((was.cancellation as Prisma.JsonObject | undefined) ?? {}),
              refundRequested: false,
              refundApplicable: false,
              paymentKept: {
                at: new Date().toISOString(),
                by: userId ?? null,
              },
            },
          },
        },
      });
      return count > 0;
    });
    if (settled) await this.tellCustomer('PAYMENT_KEPT', paymentId);
    return { success: true };
  }

  /**
   * Comprehensive list of booking payment records for the tenant, with full service, location,
   * customer, visitInvoice, staff recorder details, and aggregates.
   */
  async listPayments(
    user: BranchScopedUser & { tenantId: string },
    query: {
      locationId?: string;
      serviceId?: string;
      status?: string;
      method?: string;
      timeframe?: string;
      startDate?: string;
      endDate?: string;
      search?: string;
      limit?: number;
      offset?: number;
    },
  ) {
    const { tenantId } = user;
    const where: any = { tenantId };

    if (query.status === 'TO_DECIDE') {
      where.AND = [REFUND_TO_DECIDE];
    } else if (query.status && query.status !== 'all') {
      where.status = query.status;
    } else {
      // By default, exclude CANCELLED (abandoned checkouts) so tenant only sees real transactions & active receivables
      where.status = { notIn: ['CANCELLED'] };
    }

    if (query.method === ONLINE) {
      where.AND = [
        ...(where.AND ?? []),
        { OR: [{ method: null }, { method: { in: ONLINE_METHODS } }] },
      ];
    } else if (query.method && query.method !== 'all') {
      where.method = query.method;
    }

    // Location filter
    const { locationId: here } = scopeWhere(
      user,
      query.locationId && query.locationId !== 'all'
        ? { locationId: query.locationId }
        : {},
    );
    if (here) {
      where.OR = [
        { visit: { locationId: here } },
        { appointment: { locationId: here } },
      ];
    }

    // Service filter
    if (query.serviceId && query.serviceId !== 'all') {
      const serviceCondition = [
        { visit: { serviceId: query.serviceId } },
        { appointment: { serviceId: query.serviceId } },
      ];
      if (where.OR) {
        where.AND = [
          ...(where.AND ?? []),
          { OR: where.OR },
          { OR: serviceCondition },
        ];
        delete where.OR;
      } else {
        where.OR = serviceCondition;
      }
    }

    // Date range filter
    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = new Date(query.startDate);
      if (query.endDate) where.createdAt.lte = new Date(query.endDate);
    } else if (query.timeframe && query.timeframe !== 'all') {
      const now = new Date();
      if (query.timeframe === 'today') {
        const start = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
        );
        where.createdAt = { gte: start };
      } else if (query.timeframe === '7d' || query.timeframe === 'week') {
        const past = new Date(now.getTime() - 7 * 86400000);
        where.createdAt = { gte: past };
      } else if (query.timeframe === '30d' || query.timeframe === 'month') {
        const past = new Date(now.getTime() - 30 * 86400000);
        where.createdAt = { gte: past };
      } else if (query.timeframe === 'year') {
        const past = new Date(now.getTime() - 365 * 86400000);
        where.createdAt = { gte: past };
      }
    }

    // Search filter across customer name, phone, email, description, stripe intent, receipt
    if (query.search && query.search.trim()) {
      const s = query.search.trim();
      const searchConditions = [
        { description: { contains: s, mode: 'insensitive' } },
        { stripePaymentIntentId: { contains: s, mode: 'insensitive' } },
        { visit: { customer: { name: { contains: s, mode: 'insensitive' } } } },
        {
          visit: { customer: { phone: { contains: s, mode: 'insensitive' } } },
        },
        {
          visit: { customer: { email: { contains: s, mode: 'insensitive' } } },
        },
        { visit: { displayId: { contains: s, mode: 'insensitive' } } },
        {
          visit: {
            visitInvoice: {
              invoiceNumber: { contains: s, mode: 'insensitive' },
            },
          },
        },
        {
          appointment: {
            customer: { name: { contains: s, mode: 'insensitive' } },
          },
        },
        {
          appointment: {
            customer: { phone: { contains: s, mode: 'insensitive' } },
          },
        },
      ];

      if (where.AND) {
        where.AND.push({ OR: searchConditions });
      } else if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchConditions }];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    const limit = Math.min(Number(query.limit) || 100, 500);
    const offset = Number(query.offset) || 0;

    const [payments, totalCount, tenant, toDecide] = await Promise.all([
      this.prisma.bookingPayment.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { createdAt: 'desc' },
        include: {
          visit: {
            include: {
              customer: true,
              service: true,
              location: true,
              visitInvoice: true,
            },
          },
          appointment: {
            include: {
              customer: true,
              service: true,
              location: true,
            },
          },
        },
      }),
      this.prisma.bookingPayment.count({ where }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, name: true, taxConfig: true },
      }),
      // Whatever the filters show: nobody should miss a customer who is waiting.
      this.prisma.bookingPayment.count({
        where: {
          tenantId,
          AND: [
            REFUND_TO_DECIDE,
            ...(here ? [{ visit: { locationId: here } }] : []),
          ],
        },
      }),
    ]);

    // Compute robust metrics and breakdowns
    const allMatchingForMetrics = await this.prisma.bookingPayment.findMany({
      where,
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        refundedAmount: true,
        method: true,
        source: true,
        createdAt: true,
        visit: {
          select: {
            serviceId: true,
            locationId: true,
            service: { select: { id: true, name: true } },
            location: { select: { id: true, name: true } },
            visitInvoice: { select: { totalTax: true, subtotal: true } },
          },
        },
        appointment: {
          select: {
            serviceId: true,
            locationId: true,
            service: { select: { id: true, name: true } },
            location: { select: { id: true, name: true } },
          },
        },
      },
    });

    let totalRevenue = 0;
    let totalTaxAmount = 0;
    const taxRate =
      Number((tenant?.taxConfig as TaxSettings)?.defaultTaxRatePercent) || 0;
    let successfulCount = 0;
    let refundedCount = 0;
    let refundedAmount = 0;
    let pendingCount = 0;

    const locationBreakdownMap = new Map<
      string,
      { id: string; name: string; revenue: number; count: number }
    >();
    const serviceBreakdownMap = new Map<
      string,
      { id: string; name: string; revenue: number; count: number }
    >();
    const methodBreakdownMap = new Map<
      string,
      { method: string; revenue: number; count: number }
    >();

    for (const p of allMatchingForMetrics) {
      // Refunds made before amounts were tracked have REFUNDED with 0 recorded.
      const refunded =
        p.status === 'REFUNDED' && p.refundedAmount === 0
          ? p.amount
          : p.refundedAmount;
      if (refunded > 0) {
        refundedCount++;
        refundedAmount += refunded;
      }
      const kept = p.amount - refunded;
      const isSucceeded =
        p.status === 'SUCCEEDED' || p.status === 'PARTIALLY_REFUNDED';
      if (isSucceeded && (kept > 0 || refunded === 0)) {
        totalRevenue += kept;
        successfulCount++;

        // Location revenue aggregation
        const loc = p.visit?.location || p.appointment?.location;
        const locId = loc?.id || 'unknown';
        const locName = loc?.name || 'Unassigned Location';
        if (!locationBreakdownMap.has(locId)) {
          locationBreakdownMap.set(locId, {
            id: locId,
            name: locName,
            revenue: 0,
            count: 0,
          });
        }
        const locItem = locationBreakdownMap.get(locId)!;
        locItem.revenue += kept;
        locItem.count += 1;

        // Service revenue aggregation
        const svc = p.visit?.service || p.appointment?.service;
        const svcId = svc?.id || 'unknown';
        const svcName = svc?.name || 'General Service';
        if (!serviceBreakdownMap.has(svcId)) {
          serviceBreakdownMap.set(svcId, {
            id: svcId,
            name: svcName,
            revenue: 0,
            count: 0,
          });
        }
        const svcItem = serviceBreakdownMap.get(svcId)!;
        svcItem.revenue += kept;
        svcItem.count += 1;

        // Payment method breakdown
        const methodKey =
          !p.method || ONLINE_METHODS.includes(p.method) ? ONLINE : p.method;
        if (!methodBreakdownMap.has(methodKey)) {
          methodBreakdownMap.set(methodKey, {
            method: methodKey,
            revenue: 0,
            count: 0,
          });
        }
        const mItem = methodBreakdownMap.get(methodKey)!;
        mItem.revenue += kept;
        mItem.count += 1;

        totalTaxAmount += taxWithin(kept, p.visit?.visitInvoice, taxRate);
      } else if (p.status === 'PENDING') {
        pendingCount++;
      }
    }

    const locationBreakdown = Array.from(locationBreakdownMap.values()).sort(
      (a, b) => b.revenue - a.revenue,
    );
    const serviceBreakdown = Array.from(serviceBreakdownMap.values()).sort(
      (a, b) => b.revenue - a.revenue,
    );
    const methodBreakdown = Array.from(methodBreakdownMap.values()).sort(
      (a, b) => b.revenue - a.revenue,
    );

    return {
      payments: payments.map((p) => {
        const customer = p.visit?.customer || p.appointment?.customer || null;
        const service = p.visit?.service || p.appointment?.service || null;
        const location = p.visit?.location || p.appointment?.location || null;
        const invoice = p.visit?.visitInvoice || null;

        return {
          id: p.id,
          amount: p.amount,
          currency: p.currency || 'ZAR',
          status: p.status,
          refundedAmount: p.refundedAmount,
          toDecide: isToDecide(p),
          method: p.method || ONLINE,
          source: p.source,
          description: p.description,
          receiptUrl: p.receiptUrl,
          proofUrl: p.proofUrl,
          stripePaymentIntentId: p.stripePaymentIntentId,
          stripeChargeId: p.stripeChargeId,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          recordedByStaffId: p.recordedByStaffId,
          visitId: p.visitId,
          appointmentId: p.appointmentId,
          customer: customer
            ? {
                id: customer.id,
                name: customer.name,
                phone: customer.phone,
                email: customer.email,
              }
            : null,
          service: service
            ? {
                id: service.id,
                name: service.name,
                basePrice: service.basePrice,
              }
            : null,
          location: location
            ? {
                id: location.id,
                name: location.name,
              }
            : null,
          invoice: invoice
            ? {
                id: invoice.id,
                invoiceNumber: invoice.invoiceNumber,
                subtotal: invoice.subtotal,
                totalTax: invoice.totalTax,
                total: invoice.total,
                status: invoice.status,
                taxLines: invoice.taxLines,
              }
            : null,
        };
      }),
      pagination: {
        total: totalCount,
        limit,
        offset,
        hasMore: offset + payments.length < totalCount,
      },
      summary: {
        totalRevenue,
        totalTaxAmount,
        netRevenue: Math.max(0, totalRevenue - totalTaxAmount),
        successfulCount,
        refundedCount,
        refundedAmount,
        pendingCount,
        toDecide,
        currency: payments[0]?.currency || 'ZAR',
        locationBreakdown,
        serviceBreakdown,
        methodBreakdown,
      },
    };
  }

  /**
   * Verify and finalize a public Paystack payment after customer checkout
   */
  async verifyPublicPaystackPayment(reference: string) {
    let bookingPayment = await this.prisma.bookingPayment.findUnique({
      where: { paystackReference: reference },
      include: {
        paymentAccount: true,
      },
    });

    if (!bookingPayment) {
      // Fallback lookup: sometimes redirect returns access_code or trxref
      bookingPayment = await this.prisma.bookingPayment.findFirst({
        where: {
          OR: [
            { paystackReference: reference },
            { paystackAccessCode: reference },
          ],
        },
        include: { paymentAccount: true },
      });
    }

    if (!bookingPayment) {
      throw new NotFoundException('Booking payment with reference not found');
    }

    if (bookingPayment.status === 'SUCCEEDED') {
      return {
        isSuccessful: true,
        paymentId: bookingPayment.id,
        status: 'SUCCEEDED',
      };
    }

    const verificationRef = bookingPayment.paystackReference || reference;
    const verification =
      await this.paystackService.verifyTransaction(verificationRef);

    if (verification.isSuccessful) {
      if (
        Number(verification.amount) !== Number(bookingPayment.amount) ||
        String(verification.currency || '').toUpperCase() !==
          String(bookingPayment.currency || '').toUpperCase()
      ) {
        this.logger.error(
          `Paystack amount/currency mismatch for ${bookingPayment.id}: got ${verification.amount} ${verification.currency}, expected ${bookingPayment.amount} ${bookingPayment.currency}`,
        );
        throw new BadRequestException('Payment amount mismatch.');
      }

      const done = await this.completePayment(
        bookingPayment.id,
        'CARD_PRESENT',
        {
          description: `Paystack online payment (${verification.channel || 'card'})`,
        },
      );
      // Paid too late for the booked time: the money is on its way back.
      if (done.refundedAmount >= done.amount) {
        return {
          isSuccessful: false,
          paymentId: bookingPayment.id,
          status: 'REFUNDED',
        };
      }

      return {
        isSuccessful: true,
        paymentId: bookingPayment.id,
        status: 'SUCCEEDED',
      };
    }

    return {
      isSuccessful: false,
      paymentId: bookingPayment.id,
      status: 'FAILED',
    };
  }

  /**
   * Handle incoming Paystack webhooks with cryptographic HMAC SHA-512 signature verification.
   */
  async handlePaystackWebhook(
    signature?: string,
    rawBody?: Buffer,
    body?: any,
  ) {
    const paystackSecret =
      process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET;

    if (paystackSecret && signature && rawBody) {
      const hash = crypto
        .createHmac('sha512', paystackSecret)
        .update(rawBody)
        .digest('hex');

      const expected = Buffer.from(hash, 'utf8');
      const received = Buffer.from(String(signature), 'utf8');
      if (
        expected.length !== received.length ||
        !crypto.timingSafeEqual(expected, received)
      ) {
        this.logger.error(
          `Paystack webhook HMAC SHA-512 signature mismatch. Received: ${signature}`,
        );
        throw new UnauthorizedException('Invalid Paystack webhook signature');
      }
    } else if (process.env.NODE_ENV === 'production') {
      throw new UnauthorizedException(
        'Paystack webhook signature verification is mandatory in production.',
      );
    } else {
      this.logger.warn(
        'Paystack webhook received without cryptographic verification in non-production.',
      );
    }

    const payload =
      body || (rawBody ? JSON.parse(rawBody.toString('utf8')) : {});

    if (!payload || !payload.event) {
      return { received: true };
    }

    if (String(payload.event).startsWith('refund.')) {
      const reference = payload.data?.transaction_reference;
      if (reference) await this.refunds.onPaystackRefund(String(reference));
      return { received: true };
    }

    if (payload.event === 'charge.success') {
      const reference = payload.data?.reference;
      const eventId = payload.data?.id
        ? `${payload.event}:${payload.data.id}`
        : reference
          ? `${payload.event}:${reference}`
          : null;
      if (reference) {
        if (!(await claimWebhookEvent(this.prisma, 'paystack', eventId))) {
          this.logger.log(`Duplicate Paystack event ${eventId} ignored`);
          return { received: true };
        }
        try {
          await this.verifyPublicPaystackPayment(reference);
        } catch (err: any) {
          // Release so Paystack's retry is processed rather than skipped.
          await releaseWebhookEvent(this.prisma, 'paystack', eventId);
          this.logger.error(
            `Error processing Paystack webhook charge.success for ${reference}: ${err.message}`,
          );
          // Not one of our bookings: sending it again would not help.
          if (!(err instanceof NotFoundException)) throw err;
        }
      }
    }

    return { received: true };
  }

  /**
   * Retrieve Stripe PaymentIntent status directly from Stripe API to prevent sweeper race conditions.
   */
  async retrieveStripePaymentIntent(
    paymentIntentId: string,
    connectedAccountId?: string | null,
  ): Promise<Stripe.PaymentIntent | null> {
    if (!this.stripe || !paymentIntentId) return null;
    try {
      const opts = connectedAccountId
        ? { stripeAccount: connectedAccountId }
        : undefined;
      return await this.stripe.paymentIntents.retrieve(
        paymentIntentId,
        undefined,
        opts,
      );
    } catch (err: any) {
      this.logger.warn(
        `Failed to retrieve Stripe PaymentIntent ${paymentIntentId}: ${err.message}`,
      );
      return null;
    }
  }

  /**
   * Handle incoming Stripe webhooks (direct charges & connected accounts).
   */
  async handleStripeWebhook(signature: string, rawBody: Buffer) {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured on this server.');
    }

    const secrets = [
      process.env.STRIPE_CONNECT_WEBHOOK_SECRET,
      process.env.STRIPE_WEBHOOK_SECRET,
    ].filter(Boolean) as string[];

    let event: Stripe.Event | null = null;
    let lastError: any = null;

    if (secrets.length > 0 && signature) {
      for (const secret of secrets) {
        try {
          event = this.stripe.webhooks.constructEvent(
            rawBody,
            signature,
            secret,
          );
          if (event) break;
        } catch (err: any) {
          lastError = err;
        }
      }

      if (!event) {
        this.logger.error(
          `Stripe Webhook signature verification failed: ${lastError?.message}`,
        );
        throw new BadRequestException(
          `Webhook signature verification failed: ${lastError?.message}`,
        );
      }
    } else {
      if (process.env.NODE_ENV === 'production') {
        throw new BadRequestException(
          'Stripe webhook signature verification is mandatory in production. STRIPE_WEBHOOK_SECRET or signature is missing.',
        );
      }
      try {
        event = JSON.parse(rawBody.toString('utf8'));
      } catch {
        throw new BadRequestException('Invalid webhook body JSON');
      }
      this.logger.warn(
        'STRIPE_WEBHOOK_SECRET not configured; processed event without cryptographic verification in non-production environment.',
      );
    }

    if (!event) {
      throw new BadRequestException('Failed to process webhook event.');
    }

    this.logger.log(
      `Received Stripe webhook event: ${event.type} [${event.id}]`,
    );

    // Skip deliveries of an event that was already processed.
    const claimed = await claimWebhookEvent(
      this.prisma,
      'stripe-connect',
      event.id,
    );
    if (!claimed) {
      this.logger.log(`Duplicate Stripe event ${event.id} ignored`);
      return { received: true, duplicate: true };
    }

    try {
      switch (event.type) {
        case 'payment_intent.succeeded': {
          const paymentIntent = event.data.object;
          await this.handlePaymentIntentSucceeded(paymentIntent);
          break;
        }
        case 'payment_intent.payment_failed': {
          const paymentIntent = event.data.object;
          await this.handlePaymentIntentFailed(paymentIntent);
          break;
        }
        case 'refund.created':
        case 'refund.updated':
        case 'refund.failed':
        case 'charge.refund.updated': {
          await this.refunds.onStripeRefund(event.data.object);
          break;
        }
        case 'account.updated': {
          const account = event.data.object;
          await this.handleAccountUpdated(account);
          break;
        }
        default:
          this.logger.debug(`Unhandled Stripe event type: ${event.type}`);
      }
    } catch (err) {
      await releaseWebhookEvent(this.prisma, 'stripe-connect', event.id);
      throw err;
    }

    return { received: true };
  }

  private async handlePaymentIntentSucceeded(intent: Stripe.PaymentIntent) {
    const payment = await this.prisma.bookingPayment.findFirst({
      where: {
        OR: [
          { stripePaymentIntentId: intent.id },
          ...(intent.metadata?.paymentId
            ? [{ id: intent.metadata.paymentId }]
            : []),
        ],
      },
      include: { paymentAccount: true },
    });

    if (!payment) {
      this.logger.warn(
        `Webhook payment_intent.succeeded received for unknown intent: ${intent.id}`,
      );
      return;
    }

    if (payment.status === 'SUCCEEDED') {
      this.logger.log(
        `Payment ${payment.id} already marked SUCCEEDED. Idempotent skip.`,
      );
      return;
    }

    const method = intent.payment_method_types?.[0] || 'CARD';
    await this.completePayment(payment.id, method);
    this.logger.log(
      `Payment ${payment.id} successfully marked SUCCEEDED via webhook.`,
    );
  }

  private async handlePaymentIntentFailed(intent: Stripe.PaymentIntent) {
    const payment = await this.prisma.bookingPayment.findFirst({
      where: {
        OR: [
          { stripePaymentIntentId: intent.id },
          ...(intent.metadata?.paymentId
            ? [{ id: intent.metadata.paymentId }]
            : []),
        ],
      },
    });

    if (!payment) return;
    // Events can arrive out of order; a paid payment did not fail.
    if (!['PENDING', 'PENDING_COUNTER', 'PROCESSING'].includes(payment.status))
      return;

    await this.prisma.bookingPayment.update({
      where: { id: payment.id },
      data: {
        status: 'FAILED',
        description: intent.last_payment_error?.message || payment.description,
      },
    });

    this.logger.warn(
      `Payment ${payment.id} marked FAILED via webhook: ${intent.last_payment_error?.message}`,
    );
  }

  private async handleAccountUpdated(account: Stripe.Account) {
    const paymentAccount = await this.prisma.tenantPaymentAccount.findFirst({
      where: { connectedAccountId: account.id },
    });

    if (!paymentAccount) return;

    const isFullyEnabled = account.charges_enabled && account.payouts_enabled;

    await this.prisma.tenantPaymentAccount.update({
      where: { id: paymentAccount.id },
      data: {
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        detailsSubmitted: account.details_submitted,
        ...followStripe(
          paymentAccount,
          isFullyEnabled ? 'ENABLED' : 'RESTRICTED',
        ),
      },
    });

    if (isFullyEnabled) {
      this.registerPaymentMethodDomains(account.id).catch(() => {});
    }

    this.logger.log(
      `TenantPaymentAccount ${paymentAccount.id} updated via account.updated webhook. Charges: ${account.charges_enabled}, Payouts: ${account.payouts_enabled}`,
    );
  }

  /**
   * Registers active domains on a connected account so Apple Pay, Google Pay,
   * and wallet rails are active for Direct Charges.
   */
  async registerPaymentMethodDomains(
    connectedAccountId: string,
    subdomain?: string,
  ) {
    if (!this.stripe || !connectedAccountId) return;
    const baseDomain =
      process.env.NEXT_PUBLIC_DOMAIN_BASE || 'qmova.yqbuddy.com';
    const domainsToRegister = [baseDomain];
    if (subdomain && subdomain !== 'app' && subdomain !== 'api') {
      domainsToRegister.push(`${subdomain}.${baseDomain}`);
    }

    for (const domain of domainsToRegister) {
      try {
        await this.stripe.paymentMethodDomains.create(
          { domain_name: domain },
          { stripeAccount: connectedAccountId },
        );
        this.logger.log(
          `Registered payment method domain ${domain} for connected account ${connectedAccountId}`,
        );
      } catch (err: any) {
        if (
          err.raw?.code !== 'payment_method_domain_already_exists' &&
          !err.message?.includes('already exists')
        ) {
          this.logger.debug(
            `Payment method domain registration note for ${domain} (${connectedAccountId}): ${err.message}`,
          );
        }
      }
    }
  }
}
