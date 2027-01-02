import { Body, Controller, Headers, Post, Req } from '@nestjs/common';
import {
  isPlatformReference,
  PaystackBillingService,
} from '../payments/paystack-billing.service';
import { TenantPaymentsService } from '../tenant-payments/tenant-payments.service';
import type { ProviderPayload } from '../common/checked-body';

/**
 * Paystack sends every event of an account to one address, while that account
 * takes both plan payments and booking payments. So both addresses that were
 * ever given out accept everything, and the reference says whose it is. The
 * service that gets it checks the signature.
 */
@Controller()
export class PaystackWebhookController {
  constructor(
    private readonly plans: PaystackBillingService,
    private readonly bookings: TenantPaymentsService,
  ) {}

  @Post(['payments/paystack/webhook', 'tenant-payments/webhook/paystack'])
  receive(
    @Headers('x-paystack-signature') signature: string | undefined,
    @Req() req: { rawBody?: Buffer },
    @Body() body: ProviderPayload,
  ) {
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(body ?? {}));
    return isPlatformReference(body?.data?.reference)
      ? this.plans.handleWebhook(raw, signature)
      : this.bookings.handlePaystackWebhook(signature, raw, body);
  }
}
