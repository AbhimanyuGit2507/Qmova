import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import {
  DELIVER_JOB,
  DeliveryJob,
  WebhooksService,
} from '../../webhooks/webhooks.service';

interface TriggerJob {
  tenantId: string;
  type: string;
  payload: Record<string, unknown>;
}

// Several at once, so one slow address does not hold up everybody else's.
@Processor('queue_webhooks', { concurrency: 10 })
export class WebhookConsumer extends WorkerHost {
  private readonly logger = new Logger(WebhookConsumer.name);

  constructor(private readonly webhooksService: WebhooksService) {
    super();
  }

  // An error thrown here makes BullMQ retry the job.
  async process(job: Job<TriggerJob | DeliveryJob>): Promise<void> {
    if (job.name === DELIVER_JOB) {
      const attempt = job.attemptsMade + 1;
      await this.webhooksService.deliver(
        job.data as DeliveryJob,
        attempt,
        attempt >= (job.opts.attempts ?? 1),
      );
      return;
    }
    const { tenantId, type, payload } = job.data as TriggerJob;
    try {
      await this.webhooksService.triggerWebhooks(
        tenantId,
        type,
        payload,
        // Job ids restart when Redis is emptied; the time keeps them unique.
        `${job.id}:${job.timestamp}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to queue webhooks for job ${job.id}: ${(error as Error).message}`,
      );
      throw error;
    }
  }
}
