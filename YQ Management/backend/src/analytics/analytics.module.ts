import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { BranchRollupController } from './branch-rollup.controller';
import { BranchRollupService } from './branch-rollup.service';
import { PrismaModule } from '../prisma/prisma.module';
import { CommunicationModule } from '../communication/communication.module';
import { WeeklyReportService } from './weekly-report.service';
import { SubscriptionModule } from '../subscription/subscription.module';

@Module({
  imports: [PrismaModule, SubscriptionModule, CommunicationModule],
  controllers: [AnalyticsController, BranchRollupController],
  providers: [AnalyticsService, WeeklyReportService, BranchRollupService],
  exports: [AnalyticsService, BranchRollupService, WeeklyReportService],
})
export class AnalyticsModule {}
