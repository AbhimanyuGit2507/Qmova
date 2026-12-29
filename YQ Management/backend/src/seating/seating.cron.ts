import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { ERASE_DAYS_AFTER } from './seating.limits';

/** Allergies and phone numbers of guests are not kept when the event is long over. */
@Injectable()
export class SeatingCron {
  private readonly logger = new Logger(SeatingCron.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  @SingleInstance('SeatingCron.eraseDetails', 3600)
  async eraseDetails() {
    try {
      const { count } = await this.prisma.seatingGuest.updateMany({
        where: {
          plan: {
            eventDate: {
              lt: new Date(Date.now() - ERASE_DAYS_AFTER * 86_400_000),
            },
          },
          OR: [{ diet: { not: null } }, { phone: { not: null } }],
        },
        data: { diet: null, phone: null },
      });
      if (count) this.logger.log(`Erased the details of ${count} guests.`);
    } catch (err) {
      this.logger.error('Guest details were not erased', err);
    }
  }
}
