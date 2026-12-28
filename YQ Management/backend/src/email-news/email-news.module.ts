import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { TeamAlertsModule } from '../team-alerts/team-alerts.module';
import { CampaignsService } from './campaigns.service';
import { ContactsService } from './contacts.service';
import {
  EmailNewsController,
  PublicNewsController,
} from './email-news.controller';
import { NewsEventsService } from './news-events.service';
import { NewsMailer } from './news-mailer';
import { NewsWorker } from './news-worker';
import { PlatformEmailController } from './platform-email.controller';

/** News by email from businesses to their customers, and from Qmova to businesses. */
@Module({
  imports: [PrismaModule, AuditModule, SubscriptionModule, TeamAlertsModule],
  controllers: [
    PublicNewsController,
    EmailNewsController,
    PlatformEmailController,
  ],
  providers: [
    CampaignsService,
    ContactsService,
    NewsEventsService,
    NewsMailer,
    NewsWorker,
  ],
})
export class EmailNewsModule {}
