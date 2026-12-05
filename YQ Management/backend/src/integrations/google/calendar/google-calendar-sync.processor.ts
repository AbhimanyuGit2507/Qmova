import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, UnrecoverableError } from 'bullmq';
import {
  GOOGLE_CALENDAR_QUEUE,
  INBOUND_JOB,
  InboundJobData,
  OUTBOUND_JOB,
  OutboundJobData,
} from './google-calendar.constants';
import { GoogleCalendarOutboundService } from './google-calendar-outbound.service';
import { GoogleCalendarInboundService } from './google-calendar-inbound.service';
import { isPermanentGoogleError } from './google-calendar-errors';

@Processor(GOOGLE_CALENDAR_QUEUE)
export class GoogleCalendarSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(GoogleCalendarSyncProcessor.name);

  constructor(
    private readonly outbound: GoogleCalendarOutboundService,
    private readonly inbound: GoogleCalendarInboundService,
  ) {
    super();
  }

  async process(job: Job<OutboundJobData | InboundJobData>): Promise<void> {
    try {
      if (job.name === OUTBOUND_JOB) {
        await this.outbound.process(job.data as OutboundJobData);
      } else if (job.name === INBOUND_JOB) {
        await this.inbound.syncWatch((job.data as InboundJobData).watchId);
      }
    } catch (err: any) {
      this.logger.warn(
        `Google calendar job ${job.name} ${job.id} failed (attempt ${job.attemptsMade + 1}): ${err?.message}`,
      );
      // Do not burn retries on errors that cannot succeed (revoked grant, 400, 403).
      if (isPermanentGoogleError(err)) {
        throw new UnrecoverableError(err?.message ?? 'Google calendar error');
      }
      throw err;
    }
  }
}
