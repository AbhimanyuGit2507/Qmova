import { Module, forwardRef } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionCron } from './subscription.cron';
import { SubscriptionProviderGateway } from './subscription-provider.gateway';
import { RazorpayService } from '../payments/razorpay.service';
import { StripeSubscriptionService } from '../payments/stripe-subscription.service';
import { PrismaModule } from '../prisma/prisma.module';
import { BillingModule } from '../billing/billing.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { CommunicationModule } from '../communication/communication.module';

import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => BillingModule),
    PermissionsModule,
    CommunicationModule,
    EmailModule,
  ],
  controllers: [SubscriptionController],
  providers: [
    SubscriptionService,
    SubscriptionCron,
    SubscriptionProviderGateway,
    StripeSubscriptionService,
    RazorpayService,
  ],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
