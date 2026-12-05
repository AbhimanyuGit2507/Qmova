import { Module, forwardRef } from '@nestjs/common';
import { AppointmentService } from './appointment.service';
import { AppointmentReminderCron } from './appointment-reminder.cron';
import { AppointmentController } from './appointment.controller';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { RedisModule } from '../redis/redis.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AppointmentVisitListener } from './appointment-visit.listener';

@Module({
  imports: [forwardRef(() => WhatsappModule), RedisModule, NotificationsModule],
  providers: [
    AppointmentService,
    AppointmentReminderCron,
    AppointmentVisitListener,
  ],
  controllers: [AppointmentController],
  exports: [AppointmentService],
})
export class AppointmentModule {}
