import { Module } from '@nestjs/common';
import { AppointmentModule } from '../appointment/appointment.module';
import { AppointmentSeriesController } from './appointment-series.controller';
import { AppointmentSeriesService } from './appointment-series.service';
import { BookingRulesModule } from './booking-rules.module';
import { WaitlistController } from './waitlist.controller';
import { WaitlistService } from './waitlist.service';

/**
 * Waitlist entries/acceptance and recurring series. These create
 * appointments, so they depend on AppointmentModule (which itself depends
 * on BookingRulesModule, not on this one).
 */
@Module({
  imports: [AppointmentModule, BookingRulesModule],
  controllers: [WaitlistController, AppointmentSeriesController],
  providers: [WaitlistService, AppointmentSeriesService],
  exports: [WaitlistService, AppointmentSeriesService],
})
export class BookingSchedulingModule {}
