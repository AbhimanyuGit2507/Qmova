import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { InOrder } from '../common/in-order';
import { NotificationsService } from './notifications.service';
import { Logger } from '@nestjs/common';

/** Many businesses at a time; the messages of one go out one by one, in order. */
@Processor('whatsapp', {
  concurrency: 20,
  // A restart can interrupt the same message more than once; do not drop it.
  maxStalledCount: 3,
})
export class WhatsappProcessor extends WorkerHost {
  private readonly logger = new Logger(WhatsappProcessor.name);
  private readonly perBusiness = new InOrder();

  constructor(private readonly notificationsService: NotificationsService) {
    super();
  }

  process(job: Job<any, any, string>): Promise<any> {
    this.logger.log(`Processing whatsapp job ${job.id}`);
    const { to, body, tenantId, messageId } = job.data;
    return this.perBusiness.run(String(tenantId), () =>
      this.notificationsService.executeWhatsAppMessage(
        to,
        body,
        tenantId,
        messageId,
      ),
    );
  }
}
