import { Controller, Post, Body, Headers, Logger } from '@nestjs/common';
import { WebhookProcessService } from '../webhooks/webhook-process.service';

/**
 * Ozow billing notifications.
 *
 * SECURITY: these handlers previously fell back to an unverified handler
 * whenever signature verification failed, which let anyone forge a
 * "payment complete" notification. Verification failures now propagate as
 * errors (Ozow retries notifications on non-2xx responses).
 */
@Controller('billing')
export class BillingWebhookController {
  private readonly logger = new Logger(BillingWebhookController.name);

  constructor(private readonly webhookProcessService: WebhookProcessService) {}

  @Post('webhook')
  async handleBillingWebhook(@Body() body: any, @Headers() headers: any) {
    this.logger.log('Received billing platform webhook on /billing/webhook');
    return this.webhookProcessService.processPaymentWebhook(body, headers);
  }

  @Post('payments/webhooks/ozow')
  async handleOzowProviderWebhook(
    @Body() body: any,
    @Headers() headers: any,
  ) {
    this.logger.log(
      'Received Ozow billing webhook on /billing/payments/webhooks/ozow',
    );
    return this.webhookProcessService.processPaymentWebhook(body, headers);
  }
}
