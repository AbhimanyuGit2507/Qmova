import { Module, forwardRef } from '@nestjs/common';
import { VisitService } from './visit.service';
import { VisitQueryService } from './visit-query.service';
import { VisitPublicService } from './visit-public.service';
import { VisitClinicalService } from './visit-clinical.service';
import { VisitIntakeService } from './visit-intake.service';
import { VisitLifecycleService } from './visit-lifecycle.service';
import { VisitController } from './visit.controller';
import { ClinicalController } from './clinical.controller';
import { VisitCron } from './visit.cron';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { PublicVisitController } from './public-visit.controller';
import { AppointmentModule } from '../appointment/appointment.module';
import { TokenController } from './token.controller';
import { CommunicationModule } from '../communication/communication.module';
import { ServiceModule } from '../service/service.module';
import { BlockOffModule } from '../block-off/block-off.module';
import { VisitStepModule } from '../visit-step/visit-step.module';

@Module({
  imports: [
    forwardRef(() => WhatsappModule),
    forwardRef(() => SubscriptionModule),
    forwardRef(() => AppointmentModule),
    forwardRef(() => CommunicationModule),
    forwardRef(() => ServiceModule),
    forwardRef(() => BlockOffModule),
    VisitStepModule,
  ],
  providers: [
    VisitService,
    VisitQueryService,
    VisitPublicService,
    VisitClinicalService,
    VisitIntakeService,
    VisitLifecycleService,
    VisitCron,
  ],
  controllers: [
    VisitController,
    ClinicalController,
    PublicVisitController,
    TokenController,
  ],
  exports: [VisitService],
})
export class VisitModule {}
