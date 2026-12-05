import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { BranchRollupController } from './branch-rollup.controller';
import { BranchRollupService } from './branch-rollup.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [AnalyticsController, BranchRollupController],
  providers: [AnalyticsService, BranchRollupService],
  exports: [AnalyticsService, BranchRollupService],
})
export class AnalyticsModule {}
