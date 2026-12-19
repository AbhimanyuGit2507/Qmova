import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationOrchestratorService } from './notification-orchestrator.service';
import {
  DomainEvents,
  StageRuleNotificationEvent,
} from '../events/domain-events';

@Injectable()
export class StageNotificationListener {
  private readonly logger = new Logger(StageNotificationListener.name);

  constructor(private readonly orchestrator: NotificationOrchestratorService) {}

  @OnEvent(DomainEvents.StageRuleNotification)
  async onStageRuleNotification(e: StageRuleNotificationEvent): Promise<void> {
    try {
      await this.orchestrator.dispatch(
        e.tenantId,
        'STAGE_TRANSITION',
        e.ticket,
        {
          title: e.title,
          message: e.message,
          skipTemplateOverride: true,
        },
      );
    } catch (err) {
      this.logger.warn(
        `Stage rule notification failed for visit ${e.ticket.id}: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
