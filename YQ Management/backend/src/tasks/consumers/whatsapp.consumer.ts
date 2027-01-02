import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { InOrder } from '../../common/in-order';
import {
  VisitNotificationService,
  VisitNotificationType,
} from '../../communication/visit-notification.service';

/** Many businesses at a time; the messages of one go out one by one, in order. */
@Processor('queue_whatsapp', {
  concurrency: 20,
  // A restart can interrupt the same message more than once; do not drop it.
  maxStalledCount: 3,
})
export class WhatsappConsumer extends WorkerHost {
  private readonly logger = new Logger(WhatsappConsumer.name);
  private readonly perBusiness = new InOrder();

  constructor(
    private readonly visitNotificationService: VisitNotificationService,
  ) {
    super();
  }

  process(job: Job<any, any, string>): Promise<any> {
    return this.perBusiness.run(String(job.data.payload?.tenantId), () =>
      this.send(job),
    );
  }

  private async send(job: Job<any, any, string>): Promise<void> {
    const { type, payload } = job.data;

    this.logger.debug(
      `Processing WhatsApp job ${job.id} for visit ${payload.visitId}, event ${type}`,
    );

    try {
      await this.visitNotificationService.notify(
        type as VisitNotificationType,
        {
          visitId: payload.visitId as string,
          tenantId: payload.tenantId as string,
          displayId: payload.displayId as string | undefined,
          ...payload,
        },
      );
      this.logger.debug(`Successfully processed WhatsApp job ${job.id}`);
    } catch (error: any) {
      this.logger.error(
        `Failed to process WhatsApp job ${job.id}: ${error.message}`,
        error.stack,
      );
      throw error; // Let BullMQ handle retries
    }
  }
}
