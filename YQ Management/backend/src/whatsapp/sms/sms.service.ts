import { Injectable } from '@nestjs/common';
import { encryptFields } from '../../crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizePhoneZA } from '../../utils/phone.util';
import type { SmsProvider, SmsSendResult } from './sms-provider';
import { TwilioSmsProvider } from './twilio-sms.provider';

/** SMS stays off unless SMS_PROVIDER names a supplier with complete settings. */
@Injectable()
export class SmsService {
  private readonly providers: Record<string, SmsProvider>;

  constructor(
    private readonly prisma: PrismaService,
    twilio: TwilioSmsProvider,
  ) {
    this.providers = { twilio };
  }

  get provider(): SmsProvider | null {
    const chosen =
      this.providers[(process.env.SMS_PROVIDER || '').trim().toLowerCase()];
    return chosen?.isConfigured() ? chosen : null;
  }

  isEnabled(): boolean {
    return this.provider !== null;
  }

  async send(options: {
    tenantId: string;
    to: string;
    body: string;
    eventType?: string;
    ticketId?: string;
    secret?: boolean;
  }): Promise<SmsSendResult> {
    const provider = this.provider;
    if (!provider) return { success: false, error: 'SMS is not set up.' };
    const to = normalizePhoneZA(options.to);
    const row = await this.prisma.outboundMessage.create({
      data: encryptFields('OutboundMessage', {
        tenantId: options.tenantId,
        channel: 'SMS',
        provider: provider.name,
        recipient: to,
        eventType: options.eventType,
        ticketId: options.ticketId,
        body: options.secret ? null : options.body,
      }),
      select: { id: true },
    });
    const result = await provider.send({
      to,
      body: options.body,
      reference: row.id,
    });
    await this.prisma.outboundMessage.update({
      where: { id: row.id },
      data: result.success
        ? {
            status: 'SENT',
            sentAt: new Date(),
            providerMessageId: result.providerMessageId,
          }
        : {
            status: 'FAILED',
            failedAt: new Date(),
            errorCode: result.errorCode,
            errorReason: result.error,
          },
    });
    return result;
  }
}
