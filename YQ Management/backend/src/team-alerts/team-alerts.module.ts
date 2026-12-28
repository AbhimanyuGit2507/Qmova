import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { PrismaModule } from '../prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { ReportService } from './report.service';
import {
  StopAlertController,
  TeamAlertsController,
} from './team-alerts.controller';
import { TeamAlertsCron } from './team-alerts.cron';
import { TeamAlertsListener } from './team-alerts.listener';
import { TeamAlertsService } from './team-alerts.service';

@Module({
  imports: [PrismaModule, RedisModule, AnalyticsModule],
  controllers: [StopAlertController, TeamAlertsController],
  providers: [
    ReportService,
    TeamAlertsService,
    TeamAlertsListener,
    TeamAlertsCron,
  ],
  exports: [TeamAlertsService],
})
export class TeamAlertsModule {}
