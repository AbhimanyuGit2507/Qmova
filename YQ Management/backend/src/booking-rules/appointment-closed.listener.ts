import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BookingRulesHooksService } from './booking-rules-hooks.service';
import { AppointmentClosedEvent, DomainEvents } from '../events/domain-events';

/** Records the cancellation / no-show fee and offers the freed slot to the waitlist. */
@Injectable()
export class AppointmentClosedListener {
  private readonly logger = new Logger(AppointmentClosedListener.name);

  constructor(private readonly hooks: BookingRulesHooksService) {}

  @OnEvent(DomainEvents.AppointmentClosed)
  async onClosed(e: AppointmentClosedEvent): Promise<void> {
    try {
      await this.hooks.onAppointmentClosed(e.appointment, {
        previousStatus: e.previousStatus,
      });
    } catch (err) {
      this.logger.error(
        `Booking rules hook failed: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
