import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { OnboardingModule } from '../onboarding/onboarding.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { CopilotController } from './copilot.controller';
import { CopilotService } from './copilot.service';
import { DraftsService } from './drafts/drafts.service';

@Module({
  imports: [PrismaModule, ConfigModule, OnboardingModule, AnalyticsModule],
  controllers: [CopilotController],
  providers: [CopilotService, DraftsService],
  exports: [CopilotService, DraftsService],
})
export class CopilotModule {}
