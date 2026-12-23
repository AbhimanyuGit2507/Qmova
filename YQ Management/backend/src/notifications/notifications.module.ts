import { Global, Module, forwardRef } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { WebPushService } from './web-push.service';
import { NotificationOrchestratorService } from './notification-orchestrator.service';
import { CommunicationConfigResolverService } from './communication-config-resolver.service';
import { BullModule } from '@nestjs/bullmq';
import { WhatsappProcessor } from './whatsapp.processor';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { AppointmentBookedListener } from './appointment-booked.listener';
import { StageNotificationListener } from './stage-notification.listener';
import { ReminderGuardService } from './reminder-guard.service';

@Global()
@Module({
  imports: [
    BullModule.registerQueue({
      name: 'whatsapp',
    }),
    forwardRef(() => WhatsappModule),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    WebPushService,
    NotificationOrchestratorService,
    CommunicationConfigResolverService,
    ReminderGuardService,
    WhatsappProcessor,
    AppointmentBookedListener,
    StageNotificationListener,
  ],
  exports: [
    NotificationsService,
    WebPushService,
    NotificationOrchestratorService,
    CommunicationConfigResolverService,
  ],
})
export class NotificationsModule {}
