import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { OnboardingModule } from '../onboarding/onboarding.module';
import { AppointmentModule } from '../appointment/appointment.module';
import { ServiceModule } from '../service/service.module';
import { CustomerModule } from '../customer/customer.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { CopilotController } from './copilot.controller';
import { CopilotService } from './copilot.service';
import { DraftsService } from './drafts/drafts.service';

@Module({
  imports: [
    PrismaModule,
    ConfigModule,
    OnboardingModule,
    AnalyticsModule,
    AppointmentModule,
    ServiceModule,
    CustomerModule,
  ],
  controllers: [CopilotController],
  providers: [CopilotService, DraftsService],
  exports: [CopilotService, DraftsService],
})
export class CopilotModule {}
