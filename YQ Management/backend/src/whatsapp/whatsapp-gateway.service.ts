import { NOT_ON_WHATSAPP } from './whatsapp-evolution.client';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { decryptFields } from '../crypto/field-crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { getPhoneLookupVariants, normalizePhoneZA } from '../utils/phone.util';
import { MessagingConsentService } from './messaging-consent.service';
import { META_ERROR_WINDOW_CLOSED } from './meta-graph';
import {
  MESSAGE_WAITING_TEMPLATE,
  classifyText,
  type TemplateParams,
} from './meta-template-catalogue';
import { MetaTemplateService } from './meta-template.service';
import {
  OutboundMessageService,
  REPLY_EVENT,
  TEST_EVENT,
} from './outbound-message.service';
import { SmsService } from './sms/sms.service';
import { WhatsappMessagingService } from './whatsapp-messaging.service';
import {
  WhatsappMetaService,
  type ListMessage,
  type MediaAttachment,
  type MetaSender,
} from './whatsapp-meta.service';
import { maySendMessages, pickWhatsAppProvider } from './whatsapp-provider';

/**
 * notification: an update we start. reply: the assistant answering a message
 * that just arrived. staff_reply: a person typing in the inbox. staff_alert:
 * goes to the team, not a customer. test: "send test message" in settings.
 */
export type WhatsAppMessageKind =
  'notification' | 'reply' | 'staff_reply' | 'staff_alert' | 'test';

export interface WhatsAppSendOptions {
  tenantId: string;
  to: string;
  body: string;
  kind?: WhatsAppMessageKind;
  ticketId?: string;
  stageId?: string;
  eventType?: string;
  /** Details for the approved template used outside the 24-hour window. */
  templateParameters?: { [K in keyof TemplateParams]: string | null };
  list?: ListMessage;
  media?: MediaAttachment;
  /** Staff asked for this send on purpose, so the once-per-event lock is short. */
  force?: boolean;
  alreadyEmailed?: boolean;
  fallbackEmail?: string;
  fallbackSubject?: string;
}

export interface WhatsAppSendResult {
  success: boolean;
  provider: 'META_CLOUD' | 'EVOLUTION' | 'MOCK' | 'NONE';
  providerId?: string;
  /** Machine-readable. `reason` is the plain-language version. */
  error?: string;
  reason?: string;
  /** Where the message went when WhatsApp could not take it. */
  fallbackSent?: 'EMAIL' | 'SMS';
}

interface ProviderResult {
  success: boolean;
  providerId?: string;
  code?: string;
  reason?: string;
  templateName?: string;
  held?: boolean;
}

const WINDOW_MS = 24 * 60 * 60 * 1000;
const FORCED_RESEND_SECONDS = 30;

const REASON = {
  notConfigured: 'WhatsApp is not connected for this workspace.',
  disconnected:
    'Your WhatsApp number is disconnected. Reconnect it in Settings.',
  subscription: 'An active plan is needed to send WhatsApp messages.',
  optedOut: 'This customer asked not to get WhatsApp updates.',
  dailyLimit:
    'The daily limit for WhatsApp messages was reached. Sending starts again tomorrow.',
  window:
    'More than 24 hours have passed since this customer last messaged you, so WhatsApp only allows an approved message.',
  template:
    'WhatsApp has not approved the message needed for this update yet. Check Messages in WhatsApp settings.',
  phone: 'This phone number is not valid.',
  phoneOffline:
    'WhatsApp could not send this message. Check that your phone is online and still linked.',
};

/**
 * The only way an outbound WhatsApp message leaves the system. It picks the
 * workspace's connection, honours STOP, applies the 24-hour rule, records the
 * message and falls back to email or SMS when WhatsApp cannot take it.
 */
@Injectable()
export class WhatsAppGatewayService {
  private readonly logger = new Logger(WhatsAppGatewayService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly evolution: WhatsappMessagingService,
    private readonly meta: WhatsappMetaService,
    private readonly templates: MetaTemplateService,
    private readonly outbound: OutboundMessageService,
    private readonly consent: MessagingConsentService,
    private readonly sms: SmsService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  private get redis() {
    return this.redisService?.client;
  }

  /** Answers a customer who has just written to us. */
  reply(
    tenantId: string,
    to: string,
    content: string | ListMessage,
  ): Promise<WhatsAppSendResult> {
    return typeof content === 'string'
      ? this.send({ tenantId, to, body: content, kind: 'reply' })
      : this.send({
          tenantId,
          to,
          body: content.description || content.title,
          list: content,
          kind: 'reply',
        });
  }

  async send(options: WhatsAppSendOptions): Promise<WhatsAppSendResult> {
    const kind = options.kind || 'notification';
    if (!options.to?.replace(/\D/g, ''))
      return this.refuse('NONE', 'INVALID_PHONE_NUMBER', REASON.phone);
    const to = normalizePhoneZA(options.to);

    const tenant = decryptFields(
      'Tenant',
      await this.prisma.tenant.findUnique({
        where: { id: options.tenantId },
        select: {
          id: true,
          name: true,
          subdomain: true,
          whatsappProvider: true,
          whatsappConnected: true,
          whatsappInstanceId: true,
          metaCloudAccountId: true,
          metaCloudPhoneNumberId: true,
          metaCloudToken: true,
          subscriptions: {
            select: {
              status: true,
              currentPeriodEnd: true,
              trialEndDate: true,
            },
          },
        },
      }),
    );

    let provider = pickWhatsAppProvider(tenant);
    if (provider === 'META_CLOUD' && !tenant?.metaCloudToken)
      provider = tenant?.whatsappInstanceId ? 'EVOLUTION' : null;
    if (!tenant || !provider) return this.notConfigured(options, to);

    if (!maySendMessages(tenant))
      return this.refuse(
        provider,
        'SUBSCRIPTION_INACTIVE',
        REASON.subscription,
      );

    // Callers that pass finished text only still need a matching template.
    const guess =
      options.eventType || kind !== 'notification'
        ? { params: {} }
        : classifyText(options.body);
    const eventType =
      kind === 'reply'
        ? REPLY_EVENT
        : kind === 'test'
          ? TEST_EVENT
          : kind === 'staff_alert'
            ? options.eventType || 'STAFF_ALERT'
            : options.eventType || guess.eventType;
    const isCode = eventType === 'VERIFICATION_CODE';
    const params: TemplateParams = {
      business: tenant.name,
      customer_name: 'there',
      location: tenant.name,
      ...guess.params,
      ...Object.fromEntries(
        Object.entries(options.templateParameters || {}).filter(([, v]) => v),
      ),
    };

    // A code was asked for a moment ago on our own page, so it is not an "update".
    if (
      kind !== 'reply' &&
      kind !== 'staff_reply' &&
      !isCode &&
      (await this.consent.isOptedOut(tenant.id, to))
    )
      return this.refuse(provider, 'OPTED_OUT', REASON.optedOut);

    const lockKey = this.lockKey(options);
    if (lockKey && !(await this.acquireLock(lockKey, options.force)))
      return {
        success: true,
        provider,
        error: 'IDEMPOTENT_DUPLICATE_SKIPPED',
      };

    let messageId: string;
    try {
      messageId = await this.outbound.create({
        tenantId: tenant.id,
        provider,
        recipient: to,
        eventType,
        ticketId: options.ticketId,
        // Codes are secret, and an email cannot carry the attached file.
        body: isCode || options.media ? null : options.body,
        fallbackEmail: options.fallbackEmail,
        fallbackSubject: options.fallbackSubject,
        emailedAt: options.alreadyEmailed ? new Date() : null,
      });
    } catch (err) {
      await this.releaseLock(lockKey);
      throw err;
    }

    let result: ProviderResult;
    try {
      result =
        provider === 'META_CLOUD'
          ? await this.sendViaMeta(
              {
                phoneNumberId: tenant.metaCloudPhoneNumberId!,
                token: tenant.metaCloudToken!,
              },
              tenant.metaCloudAccountId,
              to,
              { ...options, kind, eventType },
              params,
              messageId,
            )
          : await this.sendViaPhone(tenant, to, options);
    } catch (err) {
      this.logger.error(
        `WhatsApp send failed for tenant ${tenant.id}: ${err instanceof Error ? err.message : err}`,
      );
      result = {
        success: false,
        code: 'UNEXPECTED',
        reason: 'WhatsApp could not deliver this message.',
      };
    }

    if (result.success) {
      if (result.held)
        await this.prisma.outboundMessage.update({
          where: { id: messageId },
          data: { heldForReply: true },
        });
      await this.outbound.markSent(messageId, {
        providerMessageId: result.providerId,
        templateName: result.templateName,
      });
      return { success: true, provider, providerId: result.providerId };
    }

    await this.outbound.markFailed(messageId, {
      code: result.code,
      reason: result.reason,
    });
    await this.releaseLock(lockKey);
    const fallbackSent = isCode
      ? await this.smsFallbackForCode(tenant.id, to, options.body)
      : await this.outbound.deliverFallback(messageId);
    return {
      success: false,
      provider,
      error: result.code || 'SEND_FAILED',
      reason: result.reason,
      ...(fallbackSent ? { fallbackSent } : {}),
    };
  }

  /** SMS as a channel of its own, for workspaces that switched it on. */
  async sendSms(options: {
    tenantId: string;
    to: string;
    body: string;
    eventType?: string;
    ticketId?: string;
  }) {
    if (!this.sms.isEnabled())
      return { success: false, error: 'SMS is not set up.' };
    if (await this.consent.isOptedOut(options.tenantId, options.to))
      return { success: false, error: REASON.optedOut };
    return this.sms.send(options);
  }

  // ---- Official WhatsApp (Meta Cloud API) ----------------------------------

  private async sendViaMeta(
    sender: MetaSender,
    wabaId: string | null,
    to: string,
    options: WhatsAppSendOptions,
    params: TemplateParams,
    reference: string,
  ): Promise<ProviderResult> {
    const windowOpen = await this.isWindowOpen(options.tenantId, to);
    if (windowOpen || options.kind === 'reply') {
      const res = options.media
        ? await this.meta.sendMedia(sender, to, options.media, reference)
        : options.list
          ? await this.meta.sendList(sender, to, options.list, reference)
          : await this.meta.sendText(sender, to, options.body, reference);
      if (res.success) return { success: true, providerId: res.providerId };
      if (
        res.errorCode !== META_ERROR_WINDOW_CLOSED ||
        options.kind === 'reply'
      )
        return {
          success: false,
          code: res.errorCode ? String(res.errorCode) : 'UNREACHABLE',
          reason: res.error,
        };
    }

    if (options.media)
      return { success: false, code: 'WINDOW_CLOSED', reason: REASON.window };
    if (!(await this.withinDailyLimit(options.tenantId)))
      return {
        success: false,
        code: 'DAILY_LIMIT_REACHED',
        reason: REASON.dailyLimit,
      };

    const typedByStaff =
      options.kind === 'staff_reply' || options.kind === 'test';
    let choice = typedByStaff
      ? null
      : await this.templates.pick(
          options.tenantId,
          wabaId,
          options.eventType,
          params,
        );
    let held = false;
    if (
      !choice &&
      options.kind !== 'staff_alert' &&
      options.eventType !== 'VERIFICATION_CODE'
    ) {
      choice = await this.templates.pick(
        options.tenantId,
        wabaId,
        undefined,
        params,
        [MESSAGE_WAITING_TEMPLATE],
      );
      held = Boolean(choice);
    }
    if (!choice)
      return {
        success: false,
        code: 'TEMPLATE_NOT_APPROVED',
        reason: REASON.template,
      };

    const { template, components } = choice;
    const res = await this.meta.sendTemplate(
      sender,
      to,
      { name: template.name, components },
      reference,
    );
    if (res.success) {
      await this.countTemplate(options.tenantId);
      return {
        success: true,
        providerId: res.providerId,
        templateName: template.name,
        held,
      };
    }
    if ([132001, 132015, 132016].includes(res.errorCode || 0))
      await this.templates.markUnusable(
        options.tenantId,
        template.name,
        res.errorCode,
      );
    return {
      success: false,
      code: res.errorCode ? String(res.errorCode) : 'UNREACHABLE',
      reason: res.error,
      templateName: template.name,
    };
  }

  /** Free text is allowed for 24 hours after the customer's last message. */
  async isWindowOpen(tenantId: string, phone: string): Promise<boolean> {
    const last = await this.prisma.message.findFirst({
      where: {
        tenantId,
        customerPhone: { in: getPhoneLookupVariants(phone) },
        sender: 'CUSTOMER',
        whatsappId: { not: null },
        createdAt: { gt: new Date(Date.now() - WINDOW_MS) },
      },
      select: { id: true },
    });
    return Boolean(last);
  }

  // ---- Linked phone (QR) ---------------------------------------------------

  private async sendViaPhone(
    tenant: {
      whatsappInstanceId: string | null;
      whatsappConnected: boolean | null;
    },
    to: string,
    options: WhatsAppSendOptions,
  ): Promise<ProviderResult> {
    const instance = tenant.whatsappInstanceId;
    if (!instance || tenant.whatsappConnected === false)
      return {
        success: false,
        code: 'DISCONNECTED',
        reason: REASON.disconnected,
      };
    const res: { success: boolean; providerId?: string; error?: string } =
      options.media
        ? await this.evolution.sendMediaMessage(
            instance,
            to,
            options.media.base64,
            options.media.mediaType,
            options.media.caption || '',
            options.media.fileName,
          )
        : options.list
          ? await this.evolution.sendListMessage(instance, to, options.list)
          : await this.evolution.sendMessage(instance, to, options.body);
    if (res.success) return { success: true, providerId: res.providerId };
    return res.error?.includes(NOT_ON_WHATSAPP)
      ? {
          success: false,
          code: 'NOT_ON_WHATSAPP',
          reason: NOT_ON_WHATSAPP,
        }
      : { success: false, code: 'PHONE_LINK', reason: REASON.phoneOffline };
  }

  // ---- Helpers -------------------------------------------------------------

  private refuse(
    provider: WhatsAppSendResult['provider'],
    error: string,
    reason: string,
  ): WhatsAppSendResult {
    return { success: false, provider, error, reason };
  }

  private async notConfigured(
    options: WhatsAppSendOptions,
    to: string,
  ): Promise<WhatsAppSendResult> {
    if (process.env.NODE_ENV === 'production') {
      this.logger.warn(`WhatsApp is not connected for ${options.tenantId}`);
      return this.refuse(
        'NONE',
        'WHATSAPP_NOT_CONFIGURED',
        REASON.notConfigured,
      );
    }
    this.logger.log(
      `[MOCK WHATSAPP] To: ${to} | Body: "${options.body.slice(0, 80)}"`,
    );
    return {
      success: true,
      provider: 'MOCK',
      providerId: `mock-wa-${Date.now()}`,
    };
  }

  private async smsFallbackForCode(tenantId: string, to: string, body: string) {
    if (!this.sms.isEnabled()) return null;
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { smsConnected: true },
    });
    if (!tenant?.smsConnected) return null;
    const res = await this.sms.send({
      tenantId,
      to,
      body,
      eventType: 'VERIFICATION_CODE',
      secret: true,
    });
    return res.success ? ('SMS' as const) : null;
  }

  private lockKey(options: WhatsAppSendOptions): string | null {
    const { ticketId, stageId, eventType } = options;
    return ticketId && stageId && eventType
      ? `wa:lock:${ticketId}:${stageId}:${eventType}`
      : null;
  }

  /** Stops a double click or a repeated job from messaging a customer twice. */
  private async acquireLock(key: string, force?: boolean): Promise<boolean> {
    if (!this.redis) return true;
    try {
      const acquired = await this.redis.set(
        force ? `${key}:force` : key,
        '1',
        'EX',
        force ? FORCED_RESEND_SECONDS : 86400,
        'NX',
      );
      return acquired === 'OK';
    } catch {
      return true; // Better a rare duplicate than silence while Redis is down.
    }
  }

  /** A failed send must be able to run again. */
  private async releaseLock(key: string | null) {
    if (!key) return;
    await this.redis?.del(key).catch(() => undefined);
  }

  /** Guard against a runaway loop spending the tenant's money at Meta. */
  private dailyKey(tenantId: string) {
    return `wa:templates:${tenantId}:${new Date().toISOString().slice(0, 10)}`;
  }

  private async withinDailyLimit(tenantId: string): Promise<boolean> {
    const limit = Number(process.env.WHATSAPP_DAILY_TEMPLATE_LIMIT) || 1000;
    try {
      const used = await this.redis?.get(this.dailyKey(tenantId));
      return Number(used || 0) < limit;
    } catch {
      return true;
    }
  }

  private async countTemplate(tenantId: string) {
    try {
      const key = this.dailyKey(tenantId);
      await this.redis?.incr(key);
      await this.redis?.expire(key, 2 * 86400);
    } catch {
      // Counting is best effort.
    }
  }
}
