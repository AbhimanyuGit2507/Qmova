import { Injectable, Logger } from '@nestjs/common';
import {
  explainMetaError,
  metaRequest,
  type MetaApiError,
  type MetaResponse,
} from './meta-graph';
import { META_TEMPLATE_LANGUAGE } from './meta-template-catalogue';

export interface MetaSender {
  phoneNumberId: string;
  /** Already decrypted. */
  token: string;
}

export interface MetaSendResult {
  success: boolean;
  providerId?: string;
  errorCode?: number;
  /** Plain-language reason. */
  error?: string;
}

export interface MediaAttachment {
  /** Base64 content, with or without a data: prefix. */
  base64: string;
  mediaType: string;
  caption?: string;
  fileName?: string;
}

export interface ListMessage {
  title: string;
  description: string;
  buttonText: string;
  footerText?: string;
  sections: {
    title: string;
    rows: { title: string; description?: string; rowId: string }[];
  }[];
}

/** Sending through the official WhatsApp Cloud API. */
@Injectable()
export class WhatsappMetaService {
  private readonly logger = new Logger(WhatsappMetaService.name);

  sendText(sender: MetaSender, to: string, text: string, reference?: string) {
    return this.post(sender, to, reference, {
      type: 'text',
      text: { preview_url: true, body: text.slice(0, 4096) },
    });
  }

  sendTemplate(
    sender: MetaSender,
    to: string,
    template: { name: string; components: object[] },
    reference?: string,
  ) {
    return this.post(sender, to, reference, {
      type: 'template',
      template: {
        name: template.name,
        language: { code: META_TEMPLATE_LANGUAGE },
        components: template.components,
      },
    });
  }

  sendList(
    sender: MetaSender,
    to: string,
    list: ListMessage,
    reference?: string,
  ) {
    // Meta allows ten rows across all sections and rejects anything longer.
    let left = 10;
    const sections = list.sections
      .map((section) => {
        const rows = section.rows.slice(0, left).map((row) => ({
          id: String(row.rowId).slice(0, 200),
          title: row.title.slice(0, 24),
          ...(row.description
            ? { description: row.description.slice(0, 72) }
            : {}),
        }));
        left -= rows.length;
        return { title: section.title.slice(0, 24), rows };
      })
      .filter((section) => section.rows.length > 0);
    return this.post(sender, to, reference, {
      type: 'interactive',
      interactive: {
        type: 'list',
        ...(list.title
          ? { header: { type: 'text', text: list.title.slice(0, 60) } }
          : {}),
        body: { text: (list.description || list.title).slice(0, 4096) },
        ...(list.footerText
          ? { footer: { text: list.footerText.slice(0, 60) } }
          : {}),
        action: { button: list.buttonText.slice(0, 20), sections },
      },
    });
  }

  async sendMedia(
    sender: MetaSender,
    to: string,
    media: MediaAttachment,
    reference?: string,
  ): Promise<MetaSendResult> {
    const mime = this.mimeType(media);
    const kind = mime.startsWith('image/')
      ? 'image'
      : mime.startsWith('video/')
        ? 'video'
        : mime.startsWith('audio/')
          ? 'audio'
          : 'document';
    const raw = media.base64.includes(';base64,')
      ? media.base64.split(';base64,')[1]
      : media.base64;
    const fileName = media.fileName || (kind === 'image' ? 'image' : 'file');

    // Meta takes files by upload; it cannot read base64 from the message itself.
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', mime);
    form.append(
      'file',
      new Blob([new Uint8Array(Buffer.from(raw, 'base64'))], { type: mime }),
      fileName,
    );
    let upload: MetaResponse<{ id?: string }>;
    try {
      upload = await metaRequest(
        `${sender.phoneNumberId}/media`,
        sender.token,
        { method: 'POST', form },
      );
    } catch (err) {
      return this.unreachable(err);
    }
    if (!upload.ok || !upload.data.id) return this.refused(upload.data.error);

    return this.post(sender, to, reference, {
      type: kind,
      [kind]: {
        id: upload.data.id,
        ...(media.caption && kind !== 'audio'
          ? { caption: media.caption.slice(0, 1024) }
          : {}),
        ...(kind === 'document' ? { filename: fileName } : {}),
      },
    });
  }

  private mimeType(media: MediaAttachment): string {
    const embedded = media.base64.match(/^data:([^;,]+);base64,/)?.[1];
    if (media.mediaType.includes('/')) return media.mediaType;
    if (embedded) return embedded;
    if (media.mediaType === 'image') return 'image/png';
    return 'application/pdf';
  }

  private async post(
    sender: MetaSender,
    to: string,
    reference: string | undefined,
    content: object,
  ): Promise<MetaSendResult> {
    try {
      const res = await metaRequest<{ messages?: { id: string }[] }>(
        `${sender.phoneNumberId}/messages`,
        sender.token,
        {
          method: 'POST',
          json: {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            ...(reference ? { biz_opaque_callback_data: reference } : {}),
            ...content,
          },
        },
      );
      if (!res.ok) return this.refused(res.data.error);
      return { success: true, providerId: res.data.messages?.[0]?.id };
    } catch (err) {
      return this.unreachable(err);
    }
  }

  private refused(error?: MetaApiError): MetaSendResult {
    this.logger.warn(
      `WhatsApp Cloud API refused a request: ${error?.code} ${error?.message} ${error?.error_data?.details || ''}`,
    );
    return {
      success: false,
      errorCode: error?.code,
      error: explainMetaError(error),
    };
  }

  private unreachable(err: unknown): MetaSendResult {
    this.logger.error(
      `WhatsApp Cloud API could not be reached: ${err instanceof Error ? err.message : err}`,
    );
    return {
      success: false,
      error: 'WhatsApp could not be reached. Please try again later.',
    };
  }
}
