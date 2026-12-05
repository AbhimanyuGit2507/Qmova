import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { GoogleController } from './google.controller';
import { GoogleService } from './google.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { AppointmentLifecycleModule } from '../../appointment/appointment-lifecycle.bus';
import { GOOGLE_CALENDAR_QUEUE } from './calendar/google-calendar.constants';
import {
  DefaultGoogleCalendarClientFactory,
  GOOGLE_CALENDAR_CLIENT_FACTORY,
} from './calendar/google-calendar.client';
import { GoogleCalendarOutboundService } from './calendar/google-calendar-outbound.service';
import { GoogleCalendarInboundService } from './calendar/google-calendar-inbound.service';
import { GoogleCalendarWatchService } from './calendar/google-calendar-watch.service';
import { GoogleCalendarSyncProcessor } from './calendar/google-calendar-sync.processor';
import { GoogleCalendarWebhookController } from './calendar/google-calendar-webhook.controller';
import { GoogleCalendarWatchCron } from './calendar/google-calendar-watch.cron';

@Module({
  imports: [
    PrismaModule,
    AppointmentLifecycleModule,
    BullModule.registerQueue({ name: GOOGLE_CALENDAR_QUEUE }),
  ],
  controllers: [GoogleController, GoogleCalendarWebhookController],
  providers: [
    GoogleService,
    {
      provide: GOOGLE_CALENDAR_CLIENT_FACTORY,
      useClass: DefaultGoogleCalendarClientFactory,
    },
    GoogleCalendarOutboundService,
    GoogleCalendarInboundService,
    GoogleCalendarWatchService,
    GoogleCalendarSyncProcessor,
    GoogleCalendarWatchCron,
  ],
  exports: [GoogleService],
})
export class GoogleModule {}
