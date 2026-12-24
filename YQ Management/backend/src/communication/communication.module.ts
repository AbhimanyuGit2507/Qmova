import { Module, Global, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CommunicationLogService } from './logging/communication-log.service';
import { AwsSesEmailProvider } from './providers/aws-ses.provider';
import { CommunicationController } from './communication.controller';
import { MessageWordingService } from './message-wording.service';
import { VisitNotificationService } from './visit-notification.service';

@Global()
@Module({
  imports: [
    PrismaModule,
    forwardRef(() => WhatsappModule),
    forwardRef(() => NotificationsModule),
  ],
  providers: [
    CommunicationLogService,
    MessageWordingService,
    VisitNotificationService,
    AwsSesEmailProvider,
    {
      provide: 'EmailProvider',
      useClass: AwsSesEmailProvider,
    },
  ],
  controllers: [CommunicationController],
  exports: [CommunicationLogService, VisitNotificationService, 'EmailProvider'],
})
export class CommunicationModule {}
