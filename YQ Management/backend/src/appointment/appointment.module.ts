import { Module, forwardRef } from '@nestjs/common';
import { AppointmentService } from './appointment.service';
import { AppointmentController } from './appointment.controller';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { RedisModule } from '../redis/redis.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AppointmentVisitListener } from './appointment-visit.listener';
import { BookingVisitService } from './booking-visit.service';
import { VisitStepModule } from '../visit-step/visit-step.module';
import { SubscriptionModule } from '../subscription/subscription.module';

@Module({
  imports: [
    forwardRef(() => WhatsappModule),
    forwardRef(() => VisitStepModule),
    forwardRef(() => SubscriptionModule),
    RedisModule,
    NotificationsModule,
  ],
  providers: [
    AppointmentService,
    BookingVisitService,
    AppointmentVisitListener,
  ],
  controllers: [AppointmentController],
  exports: [AppointmentService],
})
export class AppointmentModule {}
