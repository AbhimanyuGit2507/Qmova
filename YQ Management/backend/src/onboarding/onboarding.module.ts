import { Module } from '@nestjs/common';
import { OnboardingController } from './onboarding.controller';
import { OnboardingService } from './onboarding.service';
import { SampleDataService } from './sample-data.service';
import { PrismaModule } from '../prisma/prisma.module';
import { ServiceFlowModule } from '../service-flow/service-flow.module';
import { ServiceModule } from '../service/service.module';
import { QueueModule } from '../queue/queue.module';
import { SeatingModule } from '../seating/seating.module';
import { SetupService } from './setup/setup.service';
import { LocationModule } from '../location/location.module';

@Module({
  imports: [
    PrismaModule,
    ServiceFlowModule,
    ServiceModule,
    QueueModule,
    LocationModule,
    SeatingModule,
  ],
  controllers: [OnboardingController],
  providers: [OnboardingService, SetupService, SampleDataService],
  exports: [OnboardingService],
})
export class OnboardingModule {}
