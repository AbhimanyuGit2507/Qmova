import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { InOrder } from '../common/in-order';
import { chatOf } from './webhook-order';

// Several chats at once: a slow reply in one must not hold up everybody else.
@Processor('whatsapp-webhooks', { concurrency: 10 })
export class WhatsappWebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WhatsappWebhookProcessor.name);
  private readonly perChat = new InOrder();

  constructor(private readonly whatsappService: WhatsappService) {
    super();
  }

  process(job: Job<any, any, string>): Promise<any> {
    return this.perChat.run(chatOf(job.data), () => this.handle(job));
  }

  private async handle(job: Job<any, any, string>): Promise<void> {
    const { provider, instanceName, body } = job.data;

    try {
      if (provider === 'META_CLOUD') {
        this.logger.debug('Processing Meta Cloud API webhook from queue');
        await this.whatsappService.handleMetaIncomingWebhook(body);
      } else {
        this.logger.debug(
          `Processing Evolution webhook for instance ${instanceName} from queue`,
        );
        await this.whatsappService.handleWebhook(instanceName, body);
      }
    } catch (err: any) {
      this.logger.error(
        `Failed to process webhook (provider=${provider || 'EVOLUTION'}, instance=${instanceName}): ${err?.message}`,
        err?.stack,
      );
      throw err; // Allow BullMQ to handle retries
    }
  }
}
