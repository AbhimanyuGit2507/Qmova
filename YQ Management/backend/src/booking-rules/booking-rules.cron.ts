import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { BookingRulesHooksService } from './booking-rules-hooks.service';
import { WaitlistOfferService } from './waitlist-offer.service';

@Injectable()
export class BookingRulesCron {
  private readonly logger = new Logger(BookingRulesCron.name);

  constructor(
    private readonly hooks: BookingRulesHooksService,
    private readonly offers: WaitlistOfferService,
  ) {}

  /** Expire overdue waitlist offers and pass their slots on. */
  @Cron('0 */2 * * * *')
  @SingleInstance('BookingRulesCron.expireOffers', 110)
  async expireOffers() {
    try {
      const expired = await this.offers.expireDue();
      if (expired > 0) {
        this.logger.log(`Expired ${expired} waitlist offer(s)`);
      }
    } catch (e) {
      this.logger.error(`Offer expiry failed: ${(e as Error).message}`);
    }
  }

  /** Catch cancellations that did not go through AppointmentService. */
  @Cron('0 */10 * * * *')
  @SingleInstance('BookingRulesCron.reconcile', 570)
  async reconcile() {
    try {
      const acted = await this.hooks.reconcileRecentlyClosed();
      if (acted > 0) {
        this.logger.log(`Reconciled ${acted} closed appointment(s)`);
      }
    } catch (e) {
      this.logger.error(`Reconcile failed: ${(e as Error).message}`);
    }
  }
}
