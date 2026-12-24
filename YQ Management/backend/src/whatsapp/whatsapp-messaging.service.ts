import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeBus } from '../events/realtime.bus';
import { WhatsappEvolutionClient } from './whatsapp-evolution.client';
import { maySendMessages, pickWhatsAppProvider } from './whatsapp-provider';

/** Transport for numbers linked by QR code. Only WhatsAppGatewayService may send through it. */
@Injectable()
export class WhatsappMessagingService {
  private readonly logger = new Logger(WhatsappMessagingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly evo: WhatsappEvolutionClient,
    private readonly realtime: RealtimeBus,
  ) {}

  async checkCanSendWhatsApp(
    instanceName: string,
  ): Promise<{ active: boolean; tenant: any }> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { whatsappInstanceId: instanceName },
      include: {
        subscriptions: true,
      },
    });

    if (!tenant) return { active: false, tenant: null };

    const isActive = maySendMessages(tenant);
    if (!isActive) {
      this.logger.warn(
        `Tenant ${tenant.id} subscription is inactive/expired. Blocking outbound WhatsApp message.`,
      );
    }

    return { active: isActive, tenant };
  }

  async sendListMessage(
    instanceName: string,
    number: string,
    listPayload: {
      title: string;
      description: string;
      buttonText: string;
      footerText?: string;
      sections: {
        title: string;
        rows: { title: string; description?: string; rowId: string }[];
      }[];
    },
  ) {
    const normalizedNumber = number.replace(/\D/g, '');
    this.logger.debug(
      `Sending list message on ${instanceName} to: ${normalizedNumber}`,
    );

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }

    const result = await this.evo.fetchEvo(
      `/message/sendList/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        ...listPayload,
      },
      25000,
    );

    if (result.error) {
      this.logger.error(
        `Failed to send List Message to ${normalizedNumber} on ${instanceName}: ${result.error.message}`,
      );
      return { success: false, error: result.error.message };
    }

    return { success: true, providerId: result.data?.key?.id };
  }

  /**
   * Simulate realistic WhatsApp typing presence ("typing...") via Evolution API.
   * Dispatches the presence indicator and waits for the delay before returning,
   * allowing bot responses to feel natural instead of immediate.
   */
  async sendPresence(
    instanceName: string,
    recipient: string,
    presence: 'composing' | 'available' | 'paused' = 'composing',
    delayMs: number = 1800,
  ) {
    if (!instanceName || !recipient) return;
    try {
      const normalizedNumber = recipient.replace(/\D/g, '');
      await this.evo.fetchEvo(
        `/chat/sendPresence/${instanceName}`,
        'POST',
        {
          number: normalizedNumber,
          presence,
          delay: delayMs,
        },
        5000,
        true,
      );
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    } catch (e: any) {
      this.logger.debug(
        `sendPresence failed for ${recipient} on ${instanceName}: ${e?.message}`,
      );
    }
  }

  async sendMessage(instanceName: string, number: string, text: string) {
    if (!instanceName || !number || !text) {
      this.logger.warn(
        `sendMessage called with invalid params: instance=${instanceName}, number=${number}`,
      );
      return { success: false, error: 'Invalid parameters' };
    }

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }
    const tenant = check.tenant;

    const normalizedNumber = number.replace(/\D/g, '');
    this.logger.debug(
      `Sending message on ${instanceName} to normalized number: ${normalizedNumber}`,
    );

    const result = await this.evo.fetchEvo(
      `/message/sendText/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        text,
        delay: 0,
        presence: 'composing',
      },
      25000,
    );

    if (result.error) {
      this.logger.error(
        `Failed to send WhatsApp message to ${normalizedNumber} on ${instanceName}: ${result.error.message}`,
      );
      if (tenant) {
        await this.evo.logTenantEvent(tenant.id, 'MESSAGE_SEND_FAILED', {
          number: normalizedNumber,
          error: result.error.message,
        });

        // AUTO-REPAIR: If error indicates instance is disconnected or broken
        if (
          result.status === 401 ||
          result.status === 404 ||
          result.status === 428 ||
          result.status === 408 ||
          result.status === 502 ||
          result.status === 503 ||
          result.error.message.includes('not connected')
        ) {
          this.logger.warn(
            `Auto-repair triggered for ${instanceName}. Marking as disconnected due to send failure.`,
          );
          await this.prisma.tenant.update({
            where: { id: tenant.id },
            data: { whatsappConnected: false },
          });
          await this.evo.logTenantEvent(tenant.id, 'DISCONNECTED', {
            reason:
              'Message dispatch failed. Instance likely silent-disconnected.',
          });
        }
      }
      let errorMsg = result.error.message;
      if (
        result.status === 408 ||
        result.status === 502 ||
        result.status === 503
      ) {
        errorMsg =
          'WhatsApp connection is temporarily unsynchronized. The system is auto-recovering the connection in the background. Please try again in 10-20 seconds.';
      }
      return { success: false, error: errorMsg };
    }

    this.logger.log(
      `Sent WhatsApp message to ${normalizedNumber} on ${instanceName}`,
    );
    if (tenant)
      await this.evo.logTenantEvent(tenant.id, 'MESSAGE_SENT', {
        number: normalizedNumber,
        providerId: result.data?.key?.id,
      });
    return { success: true, providerId: result.data?.key?.id };
  }

  async updateMessageWhatsappId(messageId: string, whatsappId: string) {
    try {
      await this.prisma.message.update({
        where: { id: messageId },
        data: { whatsappId },
      });
    } catch (e) {
      this.logger.warn(
        `Could not update whatsappId for message ${messageId}`,
        e,
      );
    }
  }

  async deleteMessage(tenantId: string, messageId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant) throw new Error('WhatsApp not connected');

    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });

    if (!message || message.tenantId !== tenantId) {
      throw new NotFoundException('Message not found');
    }

    // The official API cannot recall a sent message, so there we only remove our copy.
    if (
      message.whatsappId &&
      tenant.whatsappInstanceId &&
      pickWhatsAppProvider(tenant) === 'EVOLUTION'
    ) {
      try {
        const evoRes = await this.evo.fetchEvo(
          `/message/delete/${tenant.whatsappInstanceId}`,
          'POST',
          {
            remoteJid: `${message.customerPhone}@s.whatsapp.net`,
            messageId: message.whatsappId,
          },
        );
        if (evoRes.error) throw new Error(evoRes.error.message);
      } catch (e) {
        this.logger.warn(
          `Could not delete the message on WhatsApp: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }

    await this.prisma.message.delete({ where: { id: messageId } });

    // Notify dashboard
    this.realtime.broadcastTenantUpdate(tenantId, 'MESSAGE_DELETED', {
      messageId,
      phone: message.customerPhone,
    });

    return { success: true };
  }

  async sendMediaMessage(
    instanceName: string,
    number: string,
    base64: string,
    mediaType: string = 'image',
    caption: string = '',
    fileName?: string,
  ) {
    if (!instanceName || !number || !base64) {
      return { success: false, error: 'Invalid parameters' };
    }
    const normalizedNumber = number.replace(/\D/g, '');

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }

    // Determine mediatype, mimetype, and filename
    let mediatype = 'document';
    let mimetype = mediaType || 'application/octet-stream';
    let defaultFileName = 'file.bin';

    if (mediaType.startsWith('image/') || mediaType === 'image') {
      mediatype = 'image';
      mimetype = mediaType === 'image' ? 'image/png' : mediaType;
      defaultFileName = 'image.png';
    } else if (mediaType.includes('pdf') || mediaType === 'document') {
      mediatype = 'document';
      mimetype = 'application/pdf';
      defaultFileName = 'document.pdf';
    } else if (mediaType.startsWith('video/')) {
      mediatype = 'video';
      mimetype = mediaType;
      defaultFileName = 'video.mp4';
    } else if (mediaType.startsWith('audio/')) {
      mediatype = 'audio';
      mimetype = mediaType;
      defaultFileName = 'audio.mp3';
    }

    const finalFileName = fileName || defaultFileName;
    const cleanBase64 = base64.includes(';base64,')
      ? base64.split(';base64,')[1]
      : base64;

    const result = await this.evo.fetchEvo(
      `/message/sendMedia/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        mediatype,
        media: cleanBase64,
        caption: caption || '',
        mimetype,
        fileName: finalFileName,
      },
    );
    if (result.error) {
      let errorMsg = result.error.message;
      if (
        result.status === 408 ||
        result.status === 502 ||
        result.status === 503
      ) {
        // Demote connection state so auto-healer can pick it up
        await this.prisma.tenant.updateMany({
          where: { whatsappInstanceId: instanceName },
          data: { whatsappConnected: false },
        });
        errorMsg =
          'WhatsApp connection is temporarily unsynchronized. The system is auto-recovering the connection in the background. Please try again in 10-20 seconds.';
      }
      return { success: false, error: errorMsg };
    }
    return { success: true, providerId: result.data?.key?.id };
  }

  async findChatMessages(
    instanceName: string,
    remoteJid: string,
    limit = 100,
  ): Promise<any[]> {
    if (!instanceName || !remoteJid) return [];
    try {
      const result = await this.evo.fetchEvo(
        `/chat/findMessages/${instanceName}`,
        'POST',
        {
          where: {
            key: {
              remoteJid,
            },
          },
          limit,
        },
        12000,
      );

      if (result.error || !result.data) {
        return [];
      }

      const records =
        result.data?.messages?.records ||
        result.data?.records ||
        (Array.isArray(result.data) ? result.data : []);
      return records;
    } catch (e) {
      this.logger.warn(`Failed to fetch chat messages for ${remoteJid}: ${e}`);
      return [];
    }
  }
}
