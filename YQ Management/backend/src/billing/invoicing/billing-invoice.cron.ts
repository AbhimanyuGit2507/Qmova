import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SingleInstance } from '../../common/cron/single-instance.decorator';
import { BillingInvoiceService } from './billing-invoice.service';
import { sellerFromEnv } from './seller.config';

@Injectable()
export class BillingInvoiceCron implements OnModuleInit {
  private readonly logger = new Logger(BillingInvoiceCron.name);

  constructor(private readonly invoices: BillingInvoiceService) {}

  onModuleInit() {
    const { missing } = sellerFromEnv();
    if (missing.length > 0) {
      this.logger.warn(
        `Subscription tax invoices are off until these are set: ${missing.join(', ')}`,
      );
    }
  }

  @Cron('0 40 * * * *')
  @SingleInstance('BillingInvoiceCron.issueMissing', 1500)
  async issueMissing() {
    const issued = await this.invoices.issueMissing();
    if (issued > 0) this.logger.log(`Issued ${issued} invoice(s)`);
  }
}
