import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SingleInstance } from '../../../common/cron/single-instance.decorator';
import { GoogleCalendarWatchService } from './google-calendar-watch.service';

@Injectable()
export class GoogleCalendarWatchCron {
  private readonly logger = new Logger(GoogleCalendarWatchCron.name);

  constructor(private readonly watches: GoogleCalendarWatchService) {}

  /** Renews push channels before they expire, repairs missing ones, schedules safety-net syncs. */
  @Cron('0 */10 * * * *')
  @SingleInstance('GoogleCalendarWatchCron.tick', 540)
  async tick() {
    try {
      await this.watches.tick();
    } catch (err: any) {
      this.logger.error(
        `Google calendar watch maintenance failed: ${err.message}`,
      );
    }
  }
}
