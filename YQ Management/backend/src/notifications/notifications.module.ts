import { Module, forwardRef } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { WebPushService } from './web-push.service';
import { NotificationOrchestratorService } from './notification-orchestrator.service';
import { CommunicationConfigResolverService } from './communication-config-resolver.service';
import { BullModule } from '@nestjs/bullmq';
import { WhatsappProcessor } from './whatsapp.processor';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { SmsModule } from '../sms/sms.module';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'whatsapp',
    }),
    forwardRef(() => WhatsappModule),
    SmsModule,
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    WebPushService,
    NotificationOrchestratorService,
    CommunicationConfigResolverService,
    WhatsappProcessor,
  ],
  exports: [
    NotificationsService,
    WebPushService,
    NotificationOrchestratorService,
    CommunicationConfigResolverService,
  ],
})
export class NotificationsModule {}
