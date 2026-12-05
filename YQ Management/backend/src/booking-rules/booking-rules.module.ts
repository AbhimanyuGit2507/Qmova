import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingChargeController } from './booking-charge.controller';
import { BookingChargeService } from './booking-charge.service';
import { BookingRulesCron } from './booking-rules.cron';
import { AppointmentClosedListener } from './appointment-closed.listener';
import { BookingRulesHooksService } from './booking-rules-hooks.service';
import { CancellationPolicyController } from './cancellation-policy.controller';
import { CancellationPolicyService } from './cancellation-policy.service';
import { WaitlistOfferService } from './waitlist-offer.service';

/**
 * Money rules and waitlist offers. Deliberately does not import
 * AppointmentModule: it reacts to the AppointmentClosed domain event (see
 * AppointmentClosedListener), so the dependency only runs one way. Features that
 * need to create appointments live in BookingSchedulingModule.
 */
@Module({
  imports: [NotificationsModule],
  controllers: [CancellationPolicyController, BookingChargeController],
  providers: [
    CancellationPolicyService,
    BookingChargeService,
    WaitlistOfferService,
    BookingRulesHooksService,
    BookingRulesCron,
    AppointmentClosedListener,
  ],
  exports: [
    CancellationPolicyService,
    BookingChargeService,
    WaitlistOfferService,
    BookingRulesHooksService,
  ],
})
export class BookingRulesModule {}
