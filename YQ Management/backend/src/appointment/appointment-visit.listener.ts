import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AppointmentService } from './appointment.service';
import { DomainEvents, VisitCompletedEvent } from '../events/domain-events';

/** Reacts to visit events on the appointment side without VisitModule importing it. */
@Injectable()
export class AppointmentVisitListener {
  private readonly logger = new Logger(AppointmentVisitListener.name);

  constructor(private readonly appointments: AppointmentService) {}

  /** Non-critical: refreshes the rolling average actual duration for the service. */
  @OnEvent(DomainEvents.VisitCompleted)
  async onVisitCompleted(e: VisitCompletedEvent): Promise<void> {
    try {
      await this.appointments.updateAvgActualDuration(e.serviceId, e.tenantId);
    } catch (err) {
      this.logger.warn(
        `Avg duration update failed for service ${e.serviceId}: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
