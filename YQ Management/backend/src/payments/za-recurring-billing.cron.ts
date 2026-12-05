import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { PaystackBillingService } from './paystack-billing.service';

@Injectable()
export class ZaRecurringBillingCron {
  private readonly logger = new Logger(ZaRecurringBillingCron.name);

  constructor(private readonly billing: PaystackBillingService) {}

  /** Charge due renewals and run dunning retries. Hourly; idempotent per reference. */
  @Cron('0 15 * * * *')
  @SingleInstance('ZaRecurringBillingCron.run', 1500)
  async run() {
    if (!this.billing.isConfigured) return;
    try {
      const s = await this.billing.runDueRenewals();
      if (s.due > 0) this.logger.log(`Renewals: ${JSON.stringify(s)}`);
    } catch (e) {
      this.logger.error(`Renewal run failed: ${(e as Error).message}`);
    }
  }
}
