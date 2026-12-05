import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { StripeSubscriptionService } from './stripe-subscription.service';
import { RazorpayService } from './razorpay.service';
import { PaystackBillingService } from './paystack-billing.service';
import { ZaRecurringBillingCron } from './za-recurring-billing.cron';
import { SubscriptionModule } from '../subscription/subscription.module';

@Module({
  imports: [SubscriptionModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    StripeSubscriptionService,
    RazorpayService,
    PaystackBillingService,
    ZaRecurringBillingCron,
  ],
  exports: [
    PaymentsService,
    StripeSubscriptionService,
    RazorpayService,
    PaystackBillingService,
  ],
})
export class PaymentsModule {}
