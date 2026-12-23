import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { TenantPaymentsModule } from '../tenant-payments/tenant-payments.module';
import { PaystackWebhookController } from './paystack-webhook.controller';

@Module({
  imports: [PaymentsModule, TenantPaymentsModule],
  controllers: [PaystackWebhookController],
})
export class PaystackWebhookModule {}
