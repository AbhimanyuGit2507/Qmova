import {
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
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { RealtimeBus } from '../events/realtime.bus';
import { RedisService } from '../redis/redis.service';
import { normalizePhoneZA } from '../utils/phone.util';
import { PaystackService, SOUTH_AFRICAN_BANKS } from './paystack.service';
import { TakeRateService } from './take-rate.service';
import { safeReturnOrigin } from './return-origin';
import { systemEmail } from '../config/public-identity';
import { BookingRefundService } from './booking-refund.service';
import { confirmPaidVisit, isSlotGone } from './confirm-paid-visit';
import { raiseRecoveryAlert } from '../communication/csat-recovery';
import type { BookingPayment, Prisma } from '@prisma/client';
import type { RefundPaymentDto } from './dto/refund.dto';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import Stripe from 'stripe';

const PAID_TOO_LATE =
  'Your payment arrived after this time was given away. Your money is being refunded. Please book another time.';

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
    @Inject(forwardRef(() => WhatsappService))
    private readonly whatsappService: WhatsappService,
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
        'Stripe is not configured on this server. Please add STRIPE_SECRET_KEY to your environment variables.',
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
        accountStatus: 'ONBOARDING',
      },
    });

    return this.createAccountLink(stripeAccount.id);
  }

  async resetConnectAccount(tenantId: string) {
    await this.prisma.tenantPaymentAccount.updateMany({
      where: { tenantId },
      data: {
        connectedAccountId: null,
        accountStatus: 'NOT_CONNECTED',
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
      },
    });
    return { success: true };
  }

  // ── Paystack Direct Bank Payout Onboarding ─────────────────────────────────

  async listSouthAfricanBanks() {
    return this.paystackService.getSouthAfricanBanks();
  }

  async verifyBankAccount(dto: { accountNumber: string; bankCode: string }) {
    return this.paystackService.verifyBankAccount(
      dto.accountNumber,
      dto.bankCode,
    );
  }

  async connectPaystackBank(
    tenantId: string,
    dto: {
      bankCode: string;
      bankName: string;
      accountNumber: string;
      accountName: string;
    },
  ) {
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

    const updated = await this.prisma.tenantPaymentAccount.upsert({
      where: { tenantId },
      create: {
        tenantId,
        provider: 'paystack',
        accountStatus: 'ENABLED',
        connectedAccountId: subaccount.subaccountCode,
        paystackSubaccountCode: subaccount.subaccountCode,
        paystackBankCode: dto.bankCode,
        paystackBankName: dto.bankName,
        paystackAccountNumber: dto.accountNumber,
        paystackAccountName: subaccount.accountName || dto.accountName,
        chargesEnabled: true,
        payoutsEnabled: true,
        detailsSubmitted: true,
        onboardingCompletedAt: new Date(),
        currency: 'ZAR',
      },
      update: {
        provider: 'paystack',
        accountStatus: 'ENABLED',
        connectedAccountId: subaccount.subaccountCode,
        paystackSubaccountCode: subaccount.subaccountCode,
        paystackBankCode: dto.bankCode,
        paystackBankName: dto.bankName,
        paystackAccountNumber: dto.accountNumber,
        paystackAccountName: subaccount.accountName || dto.accountName,
        chargesEnabled: true,
        payoutsEnabled: true,
        detailsSubmitted: true,
        onboardingCompletedAt: new Date(),
        currency: 'ZAR',
      },
    });

    return {
      success: true,
      subaccountCode: subaccount.subaccountCode,
      bankName: dto.bankName,
      accountNumberMasked: `•••• ${dto.accountNumber.slice(-4)}`,
      accountName: subaccount.accountName,
    };
  }

  async resetPaystackAccount(tenantId: string) {
    await this.prisma.tenantPaymentAccount.updateMany({
      where: { tenantId },
      data: {
        paystackSubaccountCode: null,
        paystackBankCode: null,
        paystackBankName: null,
        paystackAccountNumber: null,
        paystackAccountName: null,
        connectedAccountId: null,
        accountStatus: 'NOT_CONNECTED',
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
      },
    });
    return { success: true };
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
    if (!account) {
      await this.prisma.tenantPaymentAccount.create({
        data: {
          tenantId,
          provider,
          accountStatus: 'ENABLED',
        },
      });
      return { success: true, provider };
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
    const isOnlinePaymentsEnabled = account.accountStatus === 'ENABLED';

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
            accountStatus:
              account.accountStatus === 'DISABLED' ? 'DISABLED' : stripeStatus,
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
        : stripeChargesEnabled);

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
    let finalAmount = Math.round(amount);
    let visit: any = null;
    let appt: any = null;

    // Server-side amount validation & tenant ownership check
    if (metadata.visitId) {
      visit = await this.prisma.visit.findUnique({
        where: { id: metadata.visitId },
        include: {
          customer: true,
          service: true,
          visitInvoice: true,
          visitSteps: { include: { templateStep: true } },
          tenant: { select: { taxConfig: true } },
        },
      });
      if (!visit || visit.tenantId !== tenantId) {
        throw new BadRequestException('Invalid visit or tenant mismatch');
      }

      // 1. If paying for a specific SEF journey step with configured stepPrice
      if (metadata.visitStepId) {
        const targetStep = visit.visitSteps?.find(
          (s: any) => s.id === metadata.visitStepId,
        );
        if (targetStep?.templateStep?.stepPrice) {
          finalAmount = targetStep.templateStep.stepPrice;
        } else if (visit.visitInvoice?.total && visit.visitInvoice.total > 0) {
          finalAmount = visit.visitInvoice.total;
        }
      } else if (visit.visitInvoice?.total && visit.visitInvoice.total > 0) {
        // 2. If an invoice with custom billable items was already compiled
        finalAmount = visit.visitInvoice.total;
      } else if (visit.service?.basePrice || visit.metadata?.menuTotal) {
        // 3. Upfront booking prepayment: base price in cents multiplied by total guests + menu items + exclusive tax
        const partySize = 1 + (visit.accompanyingGuests || 0);
        const base = Math.round((visit.service?.basePrice || 0) * partySize);
        const menuTotal = Math.round(Number(visit.metadata?.menuTotal || 0));
        const rawSubtotal = base + menuTotal;
        const taxCfg = visit.tenant?.taxConfig as
          | { defaultTaxRatePercent?: number; taxInclusive?: boolean }
          | null
          | undefined;
        const taxRate =
          taxCfg?.defaultTaxRatePercent !== undefined
            ? Number(taxCfg.defaultTaxRatePercent) || 0
            : 0;
        const taxInclusive = Boolean(taxCfg?.taxInclusive);
        finalAmount =
          taxRate > 0 && !taxInclusive
            ? rawSubtotal + Math.round(rawSubtotal * (taxRate / 100))
            : rawSubtotal;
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

    const account = await this.prisma.tenantPaymentAccount.findUnique({
      where: { tenantId },
    });

    if (
      !account ||
      (!account.connectedAccountId && !account.paystackSubaccountCode) ||
      account.accountStatus !== 'ENABLED'
    ) {
      throw new BadRequestException(
        'Tenant is not fully onboarded to receive payments.',
      );
    }

    // Platform fee: the tenant's take-rate (bps + fixed + cap) when set,
    // otherwise the legacy per-account percent/fixed (default 5%).
    const { fee: applicationFeeAmount, net: tenantNetAmount } =
      await this.takeRateService.feeFor(tenantId, finalAmount, {
        percent: account.platformFeePercent ?? 5.0,
        fixed: account.platformFeeFixed ?? 0,
      });

    // Determine currency from account config, default to ZAR
    const currency = (account.currency || 'zar').toLowerCase();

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
          'Tenant is not fully onboarded to receive direct bank payouts.',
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
            refundReason: 'Superseded by new payment intent',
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
          platformFeeAmount: applicationFeeAmount,
          tenantNetAmount: tenantNetAmount,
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
        'Stripe is not configured on this server. Payments are currently disabled.',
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
    };
  }

  async getPayment(paymentId: string) {
    const payment = await this.prisma.bookingPayment.findUnique({
      where: { id: paymentId },
      include: {
        paymentAccount: true,
        visit: {
          include: {
            customer: true,
          },
        },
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

  /**
   * PUBLIC (unauthenticated) view of a payment, used by customer pay links.
   * Returns only what the checkout page needs — never bank details of the
   * tenant's payout account or unrelated customer data.
   */
  async getPublicPayment(paymentId: string) {
    const payment = await this.getPayment(paymentId);
    const customer = payment.visit?.customer || payment.appointment?.customer;
    const supersededBy = (payment.metadata as any)?.supersededByPaymentId;
    return {
      id: payment.id,
      tenantId: payment.tenantId,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      isSettled: payment.status === 'SUCCEEDED' || !!supersededBy,
      // Only an open payment can be paid; cancelled, failed or refunded links
      // must not show a card form.
      isPayable:
        (payment.status === 'PENDING' || payment.status === 'FAILED') &&
        !supersededBy,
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
      sendWhatsAppReceipt?: boolean;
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
      sendWhatsAppReceipt?: boolean;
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

      // Generate Invoice and mark it PAID
      try {
        const invoice = await this.invoiceService.generateVisitInvoice(
          updated.visitId,
        );
        if (invoice && invoice.status !== 'PAID') {
          await this.prisma.visitInvoice.update({
            where: { id: invoice.id },
            data: { status: 'PAID', paidAt: new Date() },
          });
        }
      } catch (invErr: any) {
        this.logger.warn(
          `Invoice generation on payment completion failed: ${invErr.message}`,
        );
      }
    }

    // Send WhatsApp receipt if requested/enabled
    if (extra.sendWhatsAppReceipt !== false) {
      await this.sendPaymentWhatsAppReceipt(updated.id, extra.description);
    }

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
      return await this.prisma.$transaction(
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
      sendWhatsAppReceipt?: boolean;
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

    const payment = await this.prisma.bookingPayment.create({
      data: {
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
      },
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

    // Generate Invoice and mark it PAID
    try {
      const invoice = await this.invoiceService.generateVisitInvoice(visit.id);
      if (invoice && invoice.status !== 'PAID') {
        await this.prisma.visitInvoice.update({
          where: { id: invoice.id },
          data: { status: 'PAID', paidAt: new Date() },
        });
      }
    } catch (invErr: any) {
      this.logger.warn(
        `Invoice generation on manual payment failed: ${invErr.message}`,
      );
    }

    const allPayments = await this.prisma.bookingPayment.findMany({
      where: { visitId: visit.id, status: 'SUCCEEDED' },
      select: { amount: true, refundedAmount: true },
    });
    const totalPaid = allPayments.reduce(
      (sum, p) => sum + p.amount - p.refundedAmount,
      0,
    );
    const servicePrice = visit.service?.basePrice || 0;
    const isComplimentary = amount === 0;
    const newBalance = isComplimentary
      ? 0
      : Math.max(0, servicePrice - totalPaid);

    await this.prisma.visit.update({
      where: { id: visit.id },
      data: { balanceDue: newBalance },
    });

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

    // Broadcast real-time WebSocket events for instant UI reactivity
    this.realtime.broadcastTenantUpdate(tenantId, 'VISIT_UPDATED', {
      visitId: visit.id,
    });
    this.realtime.broadcastTenantUpdate(tenantId, 'PAYMENT_RECORDED', {
      payment,
      visitId: visit.id,
    });

    // Send WhatsApp receipt if requested/enabled
    if (extra.sendWhatsAppReceipt !== false) {
      await this.sendPaymentWhatsAppReceipt(payment.id, description);
    }

    return payment;
  }

  async sendPaymentWhatsAppReceipt(paymentId: string, customNotes?: string) {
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

      if (!payment) return;

      const tenant = payment.tenant;
      const customer = payment.visit?.customer || payment.appointment?.customer;
      const rawPhone = customer?.phone || null;

      if (!rawPhone && !customer?.email) {
        this.logger.log(
          `No phone or email for payment ${paymentId}, skipping receipt`,
        );
        return;
      }

      let cleanPhone = (rawPhone || '').replace(/\D/g, '');
      if (cleanPhone.startsWith('0') && cleanPhone.length === 10) {
        cleanPhone = '27' + cleanPhone.slice(1);
      }

      const serviceName =
        payment.visit?.service?.name ||
        payment.appointment?.service?.name ||
        'Service';
      const customerName = customer?.name || 'Customer';
      const currency = payment.currency || 'ZAR';
      const formattedAmount = (payment.amount / 100).toFixed(2);

      const methodLabels: Record<string, string> = {
        CARD_TERMINAL: 'Card Machine (POS)',
        CASH: 'Cash',
        EFT: 'EFT / Bank Transfer',
        STRIPE_ONLINE: 'Online Card (Stripe)',
        OTHER: 'Counter / Manual',
      };
      const methodLabel =
        methodLabels[payment.method || payment.stripePaymentMethodType || ''] ||
        payment.method ||
        payment.stripePaymentMethodType ||
        'Payment';

      const ticketNumber =
        payment.visit?.displayId ||
        (payment.visitId ? `#TKT-${payment.visitId.substring(0, 4)}` : '');
      const locationName = payment.visit?.location?.name || tenant.name;
      const refOrProof =
        payment.proofUrl ||
        (payment.description &&
        payment.description !== 'Manual Payment at Counter'
          ? payment.description
          : null);

      const appBaseUrl =
        process.env.NEXT_PUBLIC_APP_URL ||
        process.env.APP_URL ||
        'http://localhost:3001';
      const statusUrl = payment.visit?.accessToken
        ? `${appBaseUrl}/customer/status/${payment.visit.accessToken}`
        : null;

      const timeStr = new Date().toLocaleString('en-ZA', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });

      const messageLines = [
        `*🧾 PAYMENT RECEIPT*`,
        `*${tenant.name.toUpperCase()}*`,
        ``,
        `Dear *${customerName}*,`,
        `Your payment has been successfully recorded.`,
        ``,
        `───────────────────────`,
        ...(ticketNumber ? [`📋 *Ticket:* ${ticketNumber}`] : []),
        `🏥 *Service:* ${serviceName}`,
        `💰 *Amount Paid:* ${currency} ${formattedAmount}`,
        `💳 *Method:* ${methodLabel}`,
        `🏢 *Location:* ${locationName}`,
        `📅 *Date:* ${timeStr}`,
        ...(refOrProof ? [`🧾 *Ref / Slip:* ${refOrProof}`] : []),
        ...(customNotes && customNotes !== 'Manual Payment at Counter'
          ? [`📝 *Notes:* ${customNotes}`]
          : []),
        `───────────────────────`,
        ...(statusUrl
          ? [``, `🔗 *Live Queue & Stage Tracker:*`, statusUrl]
          : []),
        ``,
        `Thank you for your visit!`,
      ];

      const messageText = messageLines.join('\n');

      // Send omnichannel receipt / invoice alert via Orchestrator when available (respects OP_15 + Email + WhatsApp templates)
      let sendResult: any = null;
      if (this.notificationOrchestrator && payment.visit) {
        const commCfg = (tenant.communicationConfig as any) || {};
        const autoSendWorkspace = commCfg.autoSendInvoice !== false;
        if (autoSendWorkspace) {
          await this.notificationOrchestrator
            .dispatch(
              tenant.id,
              'INVOICE_RECEIPT',
              {
                id: payment.visit.id,
                accessToken: payment.visit.accessToken ?? undefined,
                displayId: ticketNumber || undefined,
                customerName,
                customerPhone: rawPhone || undefined,
                customerEmail: customer?.email || undefined,
                serviceId: payment.visit.serviceId ?? undefined,
                serviceName,
                locationId: payment.visit.locationId ?? undefined,
                locationName,
                locationTimezone: payment.visit.location?.timezone ?? undefined,
                trackingUrl: statusUrl ?? undefined,
                amountPaid: `${currency} ${formattedAmount}`,
              },
              {
                title: `Payment Receipt — ${tenant.name}`,
                message: messageText,
              },
            )
            .catch(() => null);
        }
      } else if (cleanPhone) {
        // Fallback direct WhatsApp send
        sendResult = await this.whatsappService
          .sendToTenant(tenant.id, cleanPhone, messageText)
          .catch((err) => {
            this.logger.warn(
              `Failed to send payment receipt WhatsApp to ${cleanPhone}: ${err.message}`,
            );
            return null;
          });
      }

      // Also persist message in Conversation & Message history for the inbox & chat panel
      if (rawPhone) {
        try {
          const conversation = await this.prisma.customerConversation.upsert({
            where: {
              tenantId_customerPhone: {
                tenantId: tenant.id,
                customerPhone: rawPhone,
              },
            },
            update: { lastMessageAt: new Date(), status: 'OPEN' },
            create: {
              tenantId: tenant.id,
              customerPhone: rawPhone,
              status: 'OPEN',
              unreadCount: 0,
            },
          });

          const loggedMsg = await this.prisma.message.create({
            data: {
              tenantId: tenant.id,
              customerPhone: rawPhone,
              conversationId: conversation.id,
              visitId: payment.visitId || null,
              body: messageText,
              sender: 'SYSTEM',
              isRead: true,
              whatsappId: sendResult?.providerId || null,
            },
          });

          this.realtime.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
            phone: rawPhone,
            conversationId: conversation.id,
            message: loggedMsg,
          });

          if (payment.visit?.queueId) {
            this.realtime.broadcastQueueUpdate(
              payment.visit.queueId,
              'NEW_MESSAGE',
              {
                message: loggedMsg,
              },
            );
          }
        } catch (logErr: any) {
          this.logger.warn(
            `Failed to log payment WhatsApp message to DB: ${logErr.message}`,
          );
        }
      }
    } catch (err: any) {
      this.logger.error(`Error in sendPaymentWhatsAppReceipt: ${err.message}`);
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
   * Comprehensive list of booking payment records for the tenant, with full service, location,
   * customer, visitInvoice, staff recorder details, and aggregates.
   */
  async listPayments(
    tenantId: string,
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
    const where: any = { tenantId };

    if (query.status && query.status !== 'all') {
      where.status = query.status;
    } else {
      // By default, exclude CANCELLED (abandoned checkouts) so tenant only sees real transactions & active receivables
      where.status = { notIn: ['CANCELLED'] };
    }

    if (query.method && query.method !== 'all') {
      where.method = query.method;
    }

    // Location filter
    if (query.locationId && query.locationId !== 'all') {
      where.OR = [
        { visit: { locationId: query.locationId } },
        { appointment: { locationId: query.locationId } },
      ];
    }

    // Service filter
    if (query.serviceId && query.serviceId !== 'all') {
      const serviceCondition = [
        { visit: { serviceId: query.serviceId } },
        { appointment: { serviceId: query.serviceId } },
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: serviceCondition }];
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

    const [payments, totalCount, tenant] = await Promise.all([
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
        const methodKey = p.method || 'OTHER';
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

        // Estimated tax if invoice exists or tax config applies
        if (p.visit?.visitInvoice?.totalTax) {
          totalTaxAmount += p.amount
            ? Math.round((p.visit.visitInvoice.totalTax * kept) / p.amount)
            : p.visit.visitInvoice.totalTax;
        } else if (tenant?.taxConfig) {
          const cfg = tenant.taxConfig as any;
          const rate = Number(cfg.defaultTaxRatePercent) || 0;
          if (rate > 0) {
            const tax = cfg.taxInclusive
              ? kept - kept / (1 + rate / 100)
              : (kept * rate) / 100;
            totalTaxAmount += Math.round(tax);
          }
        }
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
          method: p.method || 'OTHER',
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
        accountStatus: isFullyEnabled ? 'ENABLED' : 'RESTRICTED',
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
