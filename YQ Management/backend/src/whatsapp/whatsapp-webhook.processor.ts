import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';

@Processor('whatsapp-webhooks')
export class WhatsappWebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WhatsappWebhookProcessor.name);

  constructor(private readonly whatsappService: WhatsappService) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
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
