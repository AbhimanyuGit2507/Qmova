import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';

@Injectable()
export class AppointmentReminderCron {
  private readonly logger = new Logger(AppointmentReminderCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsappService: WhatsappService,
    @Optional()
    private readonly orchestrator?: NotificationOrchestratorService,
  ) {}

  @Cron('0 */15 * * * *')
  @SingleInstance('AppointmentReminderCron.handleReminders', 870)
  async handleReminders() {
    this.logger.log('Running appointment reminder check...');
    try {
      const now = new Date();
      const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const in24HoursAnd15Mins = new Date(in24Hours.getTime() + 15 * 60 * 1000);

      const upcomingAppointments = await this.prisma.appointment.findMany({
        where: {
          status: 'SCHEDULED',
          scheduledStart: {
            gte: now,
            lte: in24HoursAnd15Mins,
          },
          reminderStatus: null,
          visits: { none: {} },
        },
        include: {
          customer: true,
          tenant: true,
          service: true,
          staff: true,
          location: true,
        },
      });

      for (const apt of upcomingAppointments) {
        if (!apt.customer?.phone && !apt.customer?.email) continue;

        const timeString = apt.scheduledStart.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        const dateString = apt.scheduledStart.toLocaleDateString();

        const message = `Reminder: You have an appointment for ${apt.service.name} at ${timeString} on ${dateString}. Please arrive 5 minutes early.`;

        try {
          if (this.orchestrator) {
            await this.orchestrator.dispatch(
              apt.tenantId,
              'APPOINTMENT_REMINDER_24H',
              {
                id: apt.id,
                displayId: apt.id.slice(0, 8).toUpperCase(),
                customerName: apt.customer?.name || 'Valued Patient',
                customerPhone: apt.customer?.phone || undefined,
                customerEmail: apt.customer?.email || undefined,
                serviceName: apt.service?.name,
                staffName: apt.staff?.name,
                locationName: apt.location?.name,
                locationAddress: (apt.location as any)?.address,
                scheduledTime: apt.scheduledStart,
              },
              {
                title: `Reminder: Appointment Tomorrow for ${apt.service?.name}`,
                message,
              },
            );
          } else if (
            apt.customer?.phone &&
            apt.tenant.whatsappConnected &&
            apt.tenant.whatsappInstanceId
          ) {
            await this.whatsappService.testMessage(
              apt.tenantId,
              apt.customer.phone,
              message,
            );
          }

          await this.prisma.appointment.update({
            where: { id: apt.id },
            data: { reminderStatus: 'SENT_24H' },
          });

          this.logger.log(
            `Sent reminder for appointment ${apt.id} to ${apt.customer.email || apt.customer.phone}`,
          );
        } catch (err: any) {
          this.logger.warn(
            `Failed to send reminder for appointment ${apt.id}: ${err.message}`,
          );
        }
      }
    } catch (error) {
      this.logger.error('Failed to run appointment reminder check', error);
    }
  }
}
