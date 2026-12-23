import { Module, forwardRef } from '@nestjs/common';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappService } from './whatsapp.service';
import { WhatsappEvolutionClient } from './whatsapp-evolution.client';
import { WhatsappMetaService } from './whatsapp-meta.service';
import { WhatsappMessagingService } from './whatsapp-messaging.service';
import { WhatsappConnectionService } from './whatsapp-connection.service';
import { WhatsAppGatewayService } from './whatsapp-gateway.service';
import { MetaAccountService } from './meta-account.service';
import { MetaTemplateService } from './meta-template.service';
import { MessagingConsentService } from './messaging-consent.service';
import { OutboundMessageService } from './outbound-message.service';
import { SmsService } from './sms/sms.service';
import { TwilioSmsProvider } from './sms/twilio-sms.provider';
import { PrismaModule } from '../prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { WhatsappLogger } from './whatsapp.logger';

import { SubscriptionModule } from '../subscription/subscription.module';
import { ServiceModule } from '../service/service.module';
import { AppointmentModule } from '../appointment/appointment.module';
import { VisitModule } from '../visit/visit.module';
import { TenantPaymentsModule } from '../tenant-payments/tenant-payments.module';

import { BullModule } from '@nestjs/bullmq';
import { WhatsappWebhookProcessor } from './whatsapp-webhook.processor';
import { CommunicationModule } from '../communication/communication.module';
import { AiModule } from '../ai/ai.module';
import { WhatsappAiService } from './whatsapp-ai.service';
import { WhatsappEventsListener } from './whatsapp-events.listener';

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    forwardRef(() => SubscriptionModule),
    forwardRef(() => ServiceModule),
    forwardRef(() => AppointmentModule),
    forwardRef(() => CommunicationModule),
    forwardRef(() => VisitModule),
    forwardRef(() => TenantPaymentsModule),
    AiModule,
    BullModule.registerQueue({
      name: 'whatsapp-webhooks',
    }),
  ],
  controllers: [WhatsappController],
  providers: [
    WhatsappService,
    WhatsappEvolutionClient,
    WhatsappMetaService,
    WhatsappMessagingService,
    WhatsappConnectionService,
    WhatsAppGatewayService,
    MetaAccountService,
    MetaTemplateService,
    MessagingConsentService,
    OutboundMessageService,
    SmsService,
    TwilioSmsProvider,
    WhatsappLogger,
    WhatsappWebhookProcessor,
    WhatsappAiService,
    WhatsappEventsListener,
  ],
  exports: [
    WhatsappService,
    WhatsAppGatewayService,
    WhatsappLogger,
    WhatsappAiService,
  ],
})
export class WhatsappModule {}
