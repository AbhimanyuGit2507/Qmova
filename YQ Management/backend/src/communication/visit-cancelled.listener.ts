import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CommunicationService } from './communication.service';
import { CommunicationEvent } from './events/communication-events.enum';
import { DomainEvents, VisitCancelledEvent } from '../events/domain-events';

/** Multi-channel customer messaging when a visit is cancelled. */
@Injectable()
export class VisitCancelledListener {
  private readonly logger = new Logger(VisitCancelledListener.name);

  constructor(private readonly communication: CommunicationService) {}

  @OnEvent(DomainEvents.VisitCancelled)
  async onCancelled(e: VisitCancelledEvent): Promise<void> {
    try {
      await this.communication.publish(CommunicationEvent.QUEUE_CANCELLED, {
        tenantId: e.tenantId,
        visitId: e.visitId,
        oldState: e.oldState,
        newState: 'CANCELLED',
        customerPhone: e.customerPhone,
        customerName: e.customerName,
        queueName: e.queueName,
        cancelReason: e.cancelReason,
        ...(e.refundApplicable !== undefined
          ? { refundApplicable: e.refundApplicable }
          : {}),
      });
    } catch (err) {
      this.logger.warn(
        `Cancellation communication failed for visit ${e.visitId}: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
