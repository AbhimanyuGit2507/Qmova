import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { StripeSubscriptionService } from './stripe-subscription.service';
import { SubscriptionModule } from '../subscription/subscription.module';

@Module({
  imports: [SubscriptionModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, StripeSubscriptionService],
  exports: [PaymentsService, StripeSubscriptionService],
})
export class PaymentsModule {}
