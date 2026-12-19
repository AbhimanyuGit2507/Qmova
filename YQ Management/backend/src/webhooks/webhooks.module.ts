import { Module } from '@nestjs/common';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';
import { WebhookUrlValidator } from './webhook-url-validator.service';
import { PrismaModule } from '../prisma/prisma.module';
import { SubscriptionModule } from '../subscription/subscription.module';

@Module({
  imports: [PrismaModule, SubscriptionModule],
  controllers: [WebhooksController],
  providers: [WebhooksService, WebhookUrlValidator],
  exports: [WebhooksService, WebhookUrlValidator],
})
export class WebhooksModule {}
