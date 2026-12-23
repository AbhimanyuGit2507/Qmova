import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { WhatsappService } from '../whatsapp/whatsapp.service';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectQueue('whatsapp') private readonly whatsappQueue: Queue,
    @Inject(forwardRef(() => WhatsappService))
    private readonly whatsappService: WhatsappService,
  ) {}

  async sendWhatsAppMessage(
    to: string,
    body: string,
    tenantId?: string,
    messageId?: string,
  ) {
    await this.whatsappQueue.add(
      'sendMessage',
      { to, body, tenantId, messageId },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
      },
    );
  }

  async executeWhatsAppMessage(
    to: string,
    body: string,
    tenantId?: string,
    messageId?: string,
  ) {
    try {
      const cleanNumber = to.replace(/\D/g, '');
      if (!cleanNumber) {
        this.logger.warn(`Invalid phone number for WhatsApp message: ${to}`);
        return { success: false, error: 'Invalid phone number' };
      }

      if (!body || !body.trim()) {
        this.logger.warn(`Empty body for WhatsApp message to ${cleanNumber}`);
        return { success: false, error: 'Empty message body' };
      }

      if (!tenantId) {
        this.logger.warn('WhatsApp message skipped: no workspace given');
        return { success: false, error: 'No workspace given' };
      }
      // A stored message id means a person typed this in the inbox.
      const result = await this.whatsappService.sendToTenant(
        tenantId,
        cleanNumber,
        body.trim(),
        messageId ? { kind: 'staff_reply', eventType: 'STAFF_REPLY' } : {},
      );

      if (result.success) {
        this.logger.log(`Sent WhatsApp message to ${cleanNumber}`);
        if (messageId && result.providerId) {
          try {
            await this.whatsappService.updateMessageWhatsappId(
              messageId,
              result.providerId,
            );
          } catch (err) {
            this.logger.warn(
              `Failed to update whatsappId for message ${messageId}`,
            );
          }
        }
      } else {
        this.logger.error(
          `Failed to send WhatsApp message to ${cleanNumber}: ${result.reason || result.error}`,
        );
      }
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Unexpected error sending WhatsApp message to ${to}: ${message}`,
        error,
      );
      return { success: false, error: message };
    }
  }
}
