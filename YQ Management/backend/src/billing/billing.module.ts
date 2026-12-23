import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { BillingController } from './billing.controller';
import { PlansService } from '../plans/plans.service';
import { PaymentsService } from '../payments/payments.service';
import { StripeSubscriptionService } from '../payments/stripe-subscription.service';
import { RazorpayService } from '../payments/razorpay.service';
import { PaystackBillingService } from '../payments/paystack-billing.service';
import { InvoiceService } from '../invoice/invoice.service';
import { UsageService } from '../usage/usage.service';
import { BillingInvoiceController } from './invoicing/billing-invoice.controller';
import { BillingInvoiceCron } from './invoicing/billing-invoice.cron';
import { BillingInvoiceService } from './invoicing/billing-invoice.service';
import { EnterpriseInquiryController } from './enterprise-inquiry.controller';
import { EnterpriseInquiryService } from './enterprise-inquiry.service';
import { EmailModule } from '../email/email.module';
import { SystemLogModule } from '../system-log/system-log.module';
import { SubscriptionModule } from '../subscription/subscription.module';

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => AuthModule),
    PermissionsModule,
    SystemLogModule,
    EmailModule,
    forwardRef(() => SubscriptionModule),
  ],
  controllers: [
    BillingController,
    BillingInvoiceController,
    EnterpriseInquiryController,
  ],
  providers: [
    PlansService,

    PaymentsService,
    StripeSubscriptionService,
    RazorpayService,
    PaystackBillingService,
    InvoiceService,
    UsageService,
    EnterpriseInquiryService,
    BillingInvoiceService,
    BillingInvoiceCron,
  ],
  exports: [PlansService, PaymentsService, InvoiceService, UsageService],
})
export class BillingModule {}
