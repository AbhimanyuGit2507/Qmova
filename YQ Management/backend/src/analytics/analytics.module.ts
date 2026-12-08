import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { BranchRollupController } from './branch-rollup.controller';
import { BranchRollupService } from './branch-rollup.service';
import { PrismaModule } from '../prisma/prisma.module';
import { SubscriptionModule } from '../subscription/subscription.module';

@Module({
  imports: [PrismaModule, SubscriptionModule],
  controllers: [AnalyticsController, BranchRollupController],
  providers: [AnalyticsService, BranchRollupService],
  exports: [AnalyticsService, BranchRollupService],
})
export class AnalyticsModule {}
