import {
  Injectable,
  Logger,
  Inject,
  forwardRef,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { QueueGateway } from '../queue/queue.gateway';
import { WhatsappEvolutionClient } from './whatsapp-evolution.client';
import { WhatsappMetaService } from './whatsapp-meta.service';

/** Outbound WhatsApp messages over Evolution (text, media, lists, buttons, presence, delete) and the checks that decide whether a workspace may send. */
@Injectable()
export class WhatsappMessagingService {
  private readonly logger = new Logger(WhatsappMessagingService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WhatsappEvolutionClient))
    private readonly evo: WhatsappEvolutionClient,
    @Inject(forwardRef(() => WhatsappMetaService))
    private readonly meta: WhatsappMetaService,
    @Inject(forwardRef(() => QueueGateway))
    private readonly queueGateway: QueueGateway,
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

    if (
      tenant.subdomain === 'superadmin' ||
      tenant.id === 'c1a6ab78-2b28-4e89-8d4e-1234567890ab'
    ) {
      return { active: true, tenant };
    }

    const sub = tenant.subscriptions;
    let isActive = false;
    const now = new Date();

    if (sub) {
      if (sub.status === 'ACTIVE') {
        const graceEnd = new Date(sub.currentPeriodEnd);
        graceEnd.setDate(graceEnd.getDate() + 3);
        isActive = graceEnd > now;
      } else if (sub.status === 'TRIAL') {
        const endDate = sub.trialEndDate
          ? new Date(sub.trialEndDate)
          : new Date(sub.currentPeriodEnd);
        isActive = endDate > now;
      }
    }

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
    if (!tenant || !tenant.whatsappInstanceId) {
      throw new Error('WhatsApp not connected');
    }

    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });

    if (!message || message.tenantId !== tenantId) {
      throw new Error('Message not found');
    }

    if (!message.whatsappId) {
      // If it doesn't have a whatsappId yet, just delete from DB.
      await this.prisma.message.delete({ where: { id: messageId } });
      return { success: true };
    }

    // Call Evolution API to delete
    // Evolution API expects remoteJid and messageId (which is the whatsappId)
    // Actually, Evolution API /message/delete expects:
    // { "remoteJid": "number@s.whatsapp.net", "messageId": "..." }
    const url = `/message/delete/${tenant.whatsappInstanceId}`;
    const payload = {
      remoteJid: `${message.customerPhone}@s.whatsapp.net`,
      messageId: message.whatsappId,
    };

    try {
      const evoRes = await this.evo.fetchEvo(url, 'POST', payload);

      if (evoRes.error) {
        throw new Error(evoRes.error.message);
      }
    } catch (e) {
      this.logger.warn(
        `Evolution API delete message failed: ${e instanceof Error ? e.message : String(e)}`,
      );
      // We will still delete from DB
    }

    await this.prisma.message.delete({ where: { id: messageId } });

    // Notify dashboard
    this.queueGateway.broadcastTenantUpdate(tenantId, 'MESSAGE_DELETED', {
      messageId,
      phone: message.customerPhone,
    });

    return { success: true };
  }

  // Send a message by resolving the tenant's configured instanceName.
  async sendToTenant(tenantId: string, number: string, text: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant || !tenant.whatsappConnected) {
      return { success: false, error: 'WhatsApp not connected' };
    }

    if (tenant.whatsappProvider === 'META_CLOUD') {
      const normalizedNumber = number.replace(/\D/g, '');
      return this.meta.sendMetaCloudMessage(tenant, normalizedNumber, text);
    }

    if (!tenant || !tenant.whatsappInstanceId || !tenant.whatsappConnected) {
      this.logger.warn(
        `Tenant ${tenantId} WhatsApp is not configured or disconnected`,
      );
      return {
        success: false,
        error: 'WhatsApp not configured or disconnected',
      };
    }
    return this.sendMessage(tenant.whatsappInstanceId, number, text);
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

  async sendMediaToTenant(
    tenantId: string,
    number: string,
    base64: string,
    mediaType: string = 'image',
    caption: string = '',
    fileName?: string,
  ) {
    if (!tenantId) return { success: false, error: 'Missing tenantId' };
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant || !tenant.whatsappConnected) {
      return {
        success: false,
        error: 'Tenant WhatsApp not configured or connected',
      };
    }

    if (tenant.whatsappProvider === 'META_CLOUD') {
      const normalizedNumber = number.replace(/\D/g, '');
      return this.meta.sendMetaCloudMediaMessage(
        tenant,
        normalizedNumber,
        base64,
        mediaType,
        caption,
      );
    }

    if (!tenant.whatsappInstanceId) {
      return {
        success: false,
        error: 'Tenant WhatsApp instance not configured',
      };
    }

    return this.sendMediaMessage(
      tenant.whatsappInstanceId,
      number,
      base64,
      mediaType,
      caption,
      fileName,
    );
  }

  async sendButtons(
    instanceName: string,
    number: string,
    text: string,
    footer: string,
    buttons: any[],
  ) {
    if (
      !instanceName ||
      !number ||
      !text ||
      !footer ||
      !Array.isArray(buttons) ||
      buttons.length === 0
    ) {
      this.logger.warn(
        `sendButtons called with invalid params: instance=${instanceName}, number=${number}`,
      );
      return { success: false, error: 'Invalid parameters' };
    }

    const normalizedNumber = number.replace(/\D/g, '');

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }

    const result = await this.evo.fetchEvo(
      `/message/sendButtons/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        delay: 0,
        presence: 'composing',
        buttonMessage: { text, footer, buttons },
      },
    );

    if (result.error) {
      this.logger.error(
        `Failed to send WhatsApp buttons to ${normalizedNumber} on ${instanceName}: ${result.error.message}`,
      );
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

    this.logger.log(
      `Sent WhatsApp buttons to ${normalizedNumber} on ${instanceName}`,
    );
    return { success: true, providerId: result.data?.key?.id };
  }

  async sendList(
    instanceName: string,
    number: string,
    title: string,
    description: string,
    buttonText: string,
    sections: any[],
  ) {
    if (!instanceName || !number || !sections) {
      this.logger.warn(`sendList called with invalid params`);
      return { success: false, error: 'Invalid parameters' };
    }

    const normalizedNumber = number.replace(/\D/g, '');

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }
    const result = await this.evo.fetchEvo(
      `/message/sendList/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        title,
        description,
        buttonText,
        footerText: 'Powered by YQ',
        sections,
      },
    );

    if (result.error) {
      this.logger.error(
        `Failed to send WhatsApp List to ${normalizedNumber}: ${result.error.message}`,
      );
      let errorMsg = result.error.message;
      if (
        result.status === 408 ||
        result.status === 502 ||
        result.status === 503
      ) {
        errorMsg =
          'WhatsApp phone appears to be offline or unreachable. Please ensure it has an active internet connection.';
      }
      return { success: false, error: errorMsg };
    }

    return { success: true, providerId: result.data?.key?.id };
  }

  async testMessage(tenantId: string, phone: string, message: string) {
    this.logger.log(
      `Initiating test message to ${phone} for tenant ${tenantId}`,
    );
    const tenant = await this.evo.resolveTenant(tenantId);
    if (!tenant || !tenant.whatsappInstanceId) {
      this.logger.warn(
        `Test message failed: WhatsApp not connected for tenant ${tenantId}`,
      );
      throw new HttpException(
        'WhatsApp is not connected',
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      const result = await this.sendMessage(
        tenant.whatsappInstanceId,
        phone,
        message,
      );
      if (!result.success) {
        this.logger.error(`Test message to ${phone} failed: ${result.error}`);
        throw new HttpException(
          result.error || 'Failed to send message',
          HttpStatus.BAD_GATEWAY,
        );
      }
      this.logger.log(`Successfully sent test message to ${phone}`);
      return { success: true };
    } catch (error: any) {
      this.logger.error(
        `Exception during test message to ${phone}: ${error.message}`,
      );
      throw error instanceof HttpException
        ? error
        : new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async requestFeedback(tenantId: string, phone: string, language: string) {
    const tenant = await this.evo.resolveTenant(tenantId);
    if (!tenant || !tenant.chatbotEnabled || !tenant.whatsappInstanceId) {
      this.logger.debug(
        `Skipping feedback request for tenant ${tenantId}: not configured`,
      );
      return;
    }

    const lang = language || 'en';
    const i18n = {
      en: 'Thanks for visiting! Please reply with a number from 1 to 5 to rate your experience (5 being excellent).',
      es: '¡Gracias por visitarnos! Por favor responde con un número del 1 al 5 para calificar tu experiencia (5 siendo excelente).',
      fr: 'Merci de votre visite ! Veuillez répondre par un chiffre de 1 à 5 pour évaluer votre expérience (5 étant excellent).',
    };
    const t = i18n[lang as keyof typeof i18n] || i18n.en;

    const result = await this.sendMessage(tenant.whatsappInstanceId, phone, t);
    if (!result.success) {
      this.logger.error(
        `Failed to send feedback request to ${phone} on ${tenant.whatsappInstanceId}: ${result.error}`,
      );
    }
  }

  async checkNumberExists(
    tenantId: string,
    phoneNumber: string,
  ): Promise<boolean> {
    if (!phoneNumber) return false;
    const tenant = await this.evo.resolveTenant(tenantId);
    if (!tenant || !tenant.whatsappInstanceId) return false;

    // Normalize phone number (strip +, -, spaces)
    const normalizedPhone = phoneNumber.replace(/[\s+-]/g, '');

    try {
      const res = await this.evo.fetchEvo(
        `/chat/whatsappNumbers/${tenant.whatsappInstanceId}`,
        'POST',
        { numbers: [normalizedPhone] },
        5000, // 5 seconds timeout
      );

      if (res.error) {
        this.logger.warn(
          `Failed to check if number ${normalizedPhone} exists: ${res.error.message}`,
        );
        // If the Evolution API errors out, assume the number is NOT valid or WhatsApp is unreachable
        return false;
      }

      const data = Array.isArray(res.data) ? res.data : [res.data];
      const match = data.find((item: any) => item?.exists === true);

      return !!match;
    } catch (e) {
      this.logger.warn(
        `Exception checking number ${normalizedPhone}: ${e instanceof Error ? e.message : String(e)}`,
      );
      return false;
    }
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
