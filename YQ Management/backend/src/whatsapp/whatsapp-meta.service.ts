import { Injectable, Logger } from '@nestjs/common';
import { decryptColumn } from '../crypto/field-crypto';

/** Sending through the Meta WhatsApp Cloud API. */
@Injectable()
export class WhatsappMetaService {
  private readonly logger = new Logger(WhatsappMetaService.name);

  async sendMetaCloudMessage(tenant: any, to: string, text: string) {
    if (!tenant.metaCloudToken || !tenant.metaCloudPhoneNumberId) {
      this.logger.warn(`Tenant ${tenant.id} missing Meta Cloud credentials`);
      return { success: false, error: 'Missing Meta Cloud credentials' };
    }

    const cleanTo = String(to || '').replace(/\D/g, '');
    const url = `https://graph.facebook.com/v21.0/${tenant.metaCloudPhoneNumberId}/messages`;
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanTo,
      type: 'text',
      text: {
        preview_url: false,
        body: text,
      },
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${decryptColumn('Tenant', 'metaCloudToken', tenant.metaCloudToken)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      const data = await response.json();
      if (!response.ok) {
        this.logger.error(`Meta Cloud API error: ${JSON.stringify(data)}`);
        return {
          success: false,
          error: data.error?.message || 'Failed to send message',
        };
      }

      const id = data.messages?.[0]?.id;
      return { success: true, messageId: id, providerId: id };
    } catch (e) {
      this.logger.error(`Error calling Meta Cloud API: ${e.message}`);
      return { success: false, error: e.message };
    }
  }

  async sendMetaCloudMediaMessage(
    tenant: any,
    to: string,
    mediaUrl: string,
    mediaType: string,
    caption: string,
  ) {
    if (!tenant.metaCloudToken || !tenant.metaCloudPhoneNumberId) {
      return { success: false, error: 'Missing Meta Cloud credentials' };
    }

    const cleanTo = String(to || '').replace(/\D/g, '');
    const url = `https://graph.facebook.com/v21.0/${tenant.metaCloudPhoneNumberId}/messages`;
    const typeMap: Record<string, string> = {
      image: 'image',
      video: 'video',
      audio: 'audio',
      document: 'document',
    };

    const type = typeMap[mediaType] || 'document';

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanTo,
      type,
      [type]: {
        link: mediaUrl,
        caption: caption || undefined,
      },
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${decryptColumn('Tenant', 'metaCloudToken', tenant.metaCloudToken)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      const data = await response.json();
      if (!response.ok) {
        this.logger.error(`Meta Cloud API error: ${JSON.stringify(data)}`);
        return {
          success: false,
          error: data.error?.message || 'Failed to send media',
        };
      }

      const id = data.messages?.[0]?.id;
      return { success: true, messageId: id, providerId: id };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  async sendMetaCloudInteractiveMessage(
    tenant: any,
    to: string,
    interactivePayload: any,
  ) {
    if (!tenant.metaCloudToken || !tenant.metaCloudPhoneNumberId) {
      this.logger.warn(`Tenant ${tenant.id} missing Meta Cloud credentials`);
      return { success: false, error: 'Missing Meta Cloud credentials' };
    }

    const cleanTo = to.replace(/\D/g, '');
    const url = `https://graph.facebook.com/v21.0/${tenant.metaCloudPhoneNumberId}/messages`;

    let interactiveObj: any;

    if (interactivePayload.type === 'button') {
      const rawButtons =
        interactivePayload.action?.buttons || interactivePayload.buttons || [];
      const metaButtons = rawButtons.slice(0, 3).map((b: any, idx: number) => ({
        type: 'reply',
        reply: {
          id: String(b.id || b.reply?.id || idx + 1),
          title: String(
            b.title || b.reply?.title || b.displayText || `Option ${idx + 1}`,
          ).slice(0, 20),
        },
      }));

      interactiveObj = {
        type: 'button',
        body: {
          text:
            interactivePayload.body?.text ||
            interactivePayload.text ||
            'Please choose an option:',
        },
        footer:
          interactivePayload.footer?.text || interactivePayload.footer
            ? {
                text:
                  interactivePayload.footer?.text || interactivePayload.footer,
              }
            : undefined,
        action: {
          buttons: metaButtons,
        },
      };
    } else if (
      interactivePayload.type === 'list' ||
      interactivePayload.sections
    ) {
      interactiveObj = {
        type: 'list',
        body: {
          text:
            interactivePayload.body?.text ||
            interactivePayload.text ||
            'Please select from the options:',
        },
        footer:
          interactivePayload.footer?.text || interactivePayload.footer
            ? {
                text:
                  interactivePayload.footer?.text || interactivePayload.footer,
              }
            : undefined,
        action: {
          button:
            interactivePayload.action?.button ||
            interactivePayload.buttonText ||
            'View Options',
          sections:
            interactivePayload.action?.sections ||
            interactivePayload.sections ||
            [],
        },
      };
    } else {
      return this.sendMetaCloudMessage(
        tenant,
        cleanTo,
        interactivePayload.text || interactivePayload.body?.text || '',
      );
    }

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanTo,
      type: 'interactive',
      interactive: interactiveObj,
    };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${decryptColumn('Tenant', 'metaCloudToken', tenant.metaCloudToken)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        this.logger.error(
          `Meta Cloud Interactive API error: ${JSON.stringify(data)}`,
        );
        return {
          success: false,
          error: data.error?.message || 'Failed to send interactive message',
        };
      }

      const id = data.messages?.[0]?.id;
      return { success: true, messageId: id, providerId: id };
    } catch (e: any) {
      this.logger.error(`Error sending Meta interactive message: ${e.message}`);
      return { success: false, error: e.message };
    }
  }
}
