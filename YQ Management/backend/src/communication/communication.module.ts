import { Module, Global, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../prisma/prisma.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CommunicationService } from './communication.service';
import { TemplateService } from './templates/template.service';
import { CommunicationLogService } from './logging/communication-log.service';
import { AwsSesEmailProvider } from './providers/aws-ses.provider';
import { CommunicationProcessor } from './communication.processor';
import { CommunicationController } from './communication.controller';
import { WhatsAppTemplateService } from './templates/whatsapp-template.service';
import { VisitNotificationService } from './visit-notification.service';
import { SmsModule } from '../sms/sms.module';

@Global()
@Module({
  imports: [
    PrismaModule,
    forwardRef(() => WhatsappModule),
    forwardRef(() => NotificationsModule),
    SmsModule,
    BullModule.registerQueue({
      name: 'communication',
    }),
  ],
  providers: [
    CommunicationService,
    TemplateService,
    CommunicationLogService,
    WhatsAppTemplateService,
    VisitNotificationService,
    AwsSesEmailProvider,
    CommunicationProcessor,
    {
      provide: 'EmailProvider',
      useClass: AwsSesEmailProvider,
    },
  ],
  controllers: [CommunicationController],
  exports: [
    CommunicationService,
    TemplateService,
    CommunicationLogService,
    WhatsAppTemplateService,
    VisitNotificationService,
    'EmailProvider',
  ],
})
export class CommunicationModule {}
