import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { decryptFields, encryptColumn } from '../crypto/field-crypto';
import { WhatsappService } from './whatsapp.service';
import { RedisService } from '../redis/redis.service';

export interface WhatsAppSendOptions {
  tenantId: string;
  to: string;
  body: string;
  ticketId?: string;
  stageId?: string;
  eventType?: string;
  templateName?: string;
  templateLanguage?: string;
  templateComponents?: any[];
  templateParameters?: Record<string, string>;
  interactivePayload?: any;
}

@Injectable()
export class WhatsAppGatewayService {
  private readonly logger = new Logger(WhatsAppGatewayService.name);

  // Cost estimates for audit logging
  private readonly META_UTILITY_COST_USD = 0.0095; // ~R0.17 South Africa / ₹0.115 India
  private readonly DEFAULT_DAILY_SPEND_CAP_USD = 10.0;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WhatsappService))
    private readonly evolutionService: WhatsappService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  private get redisClient() {
    return this.redisService?.client;
  }

  /**
   * Enforce 24-hour Redis Idempotency Lock to prevent duplicate sends on double-clicks
   */
  async acquireIdempotencyLock(
    ticketId: string,
    stageId: string,
    eventType: string,
  ): Promise<boolean> {
    if (!this.redisClient) return true;
    try {
      const lockKey = `wa:lock:${ticketId}:${stageId}:${eventType}`;
      // SETNX with 24h expiration (86400 seconds)
      const acquired = await this.redisClient.set(
        lockKey,
        '1',
        'EX',
        86400,
        'NX',
      );
      return acquired === 'OK';
    } catch {
      return true; // If Redis fails, allow to avoid blocking
    }
  }

  /**
   * Check Bot Loop Cap: Max 5 bot replies/hour, 15/day, and rate-limit backoff (max 2 in 10s)
   */
  async checkBotRateLimit(
    cleanPhone: string,
  ): Promise<{ allowed: boolean; reason?: string }> {
    if (!this.redisClient) return { allowed: true };
    try {
      const burstKey = `wa:bot:burst:${cleanPhone}`;
      const hourlyKey = `wa:bot:hourly:${cleanPhone}`;
      const dailyKey = `wa:bot:daily:${cleanPhone}`;

      // 1. Check Burst (max 2 sends in 10s)
      const burstCount = await this.redisClient.incr(burstKey);
      if (burstCount === 1) await this.redisClient.expire(burstKey, 10);
      if (burstCount > 2) {
        return { allowed: false, reason: 'BURST_THROTTLE_EXCEEDED' };
      }

      // 2. Check Hourly (max 5/hr)
      const hourlyCount = await this.redisClient.incr(hourlyKey);
      if (hourlyCount === 1) await this.redisClient.expire(hourlyKey, 3600);
      if (hourlyCount > 5) {
        return { allowed: false, reason: 'HOURLY_BOT_CAP_EXCEEDED' };
      }

      // 3. Check Daily (max 15/day)
      const dailyCount = await this.redisClient.incr(dailyKey);
      if (dailyCount === 1) await this.redisClient.expire(dailyKey, 86400);
      if (dailyCount > 15) {
        return { allowed: false, reason: 'DAILY_BOT_CAP_EXCEEDED' };
      }
    } catch {
      // Do not block on Redis failure
    }
    return { allowed: true };
  }

  /**
   * Check and increment tenant daily spend
   */
  async checkDailySpendLimit(
    tenantId: string,
  ): Promise<{ allowed: boolean; currentSpendUsd: number }> {
    if (!this.redisClient) return { allowed: true, currentSpendUsd: 0 };
    try {
      const today = new Date().toISOString().slice(0, 10);
      const spendKey = `wa:spend:${tenantId}:${today}`;
      const currentSpend = parseFloat(
        (await this.redisClient.get(spendKey)) || '0',
      );

      if (currentSpend >= this.DEFAULT_DAILY_SPEND_CAP_USD) {
        return { allowed: false, currentSpendUsd: currentSpend };
      }
      return { allowed: true, currentSpendUsd: currentSpend };
    } catch {
      return { allowed: true, currentSpendUsd: 0 };
    }
  }

  async recordSpend(tenantId: string, amountUsd: number) {
    if (!this.redisClient) return;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const spendKey = `wa:spend:${tenantId}:${today}`;
      await this.redisClient.incrbyfloat(spendKey, amountUsd);
      await this.redisClient.expire(spendKey, 86400);
    } catch {}
  }

  /**
   * Central Gateway Dispatcher
   */
  async send(options: WhatsAppSendOptions): Promise<{
    success: boolean;
    provider: 'META_CLOUD' | 'EVOLUTION' | 'MOCK' | 'NONE';
    providerId?: string;
    error?: string;
    estimatedCostUsd: number;
  }> {
    const cleanNumber = options.to.replace(/\D/g, '');
    if (!cleanNumber) {
      return {
        success: false,
        provider: 'MOCK',
        error: 'INVALID_PHONE_NUMBER',
        estimatedCostUsd: 0,
      };
    }

    // 1. Idempotency Lock Check
    if (options.ticketId && options.stageId && options.eventType) {
      const lockAcquired = await this.acquireIdempotencyLock(
        options.ticketId,
        options.stageId,
        options.eventType,
      );
      if (!lockAcquired) {
        this.logger.warn(
          `Idempotency lock triggered: skipping duplicate WhatsApp message for ticket ${options.ticketId}`,
        );
        return {
          success: true,
          provider: 'MOCK',
          error: 'IDEMPOTENT_DUPLICATE_SKIPPED',
          estimatedCostUsd: 0,
        };
      }
    }

    // 2. Daily Spend Check
    const spendCheck = await this.checkDailySpendLimit(options.tenantId);
    if (!spendCheck.allowed) {
      this.logger.warn(
        `Tenant ${options.tenantId} exceeded daily WhatsApp spend cap ($${spendCheck.currentSpendUsd.toFixed(2)})`,
      );
      return {
        success: false,
        provider: 'MOCK',
        error: 'DAILY_SPEND_CAP_REACHED',
        estimatedCostUsd: 0,
      };
    }

    // 3. Resolve Tenant Configuration
    const tenant = decryptFields(
      'Tenant',
      await this.prisma.tenant.findUnique({
        where: { id: options.tenantId },
        select: {
          whatsappProvider: true,
          metaCloudAccountId: true,
          metaCloudPhoneNumberId: true,
          metaCloudToken: true,
          whatsappInstanceId: true,
        },
      }),
    );

    const isMetaCloud =
      tenant?.whatsappProvider === 'META_CLOUD' &&
      Boolean(tenant.metaCloudPhoneNumberId && tenant.metaCloudToken);

    // 4. Send via Direct Meta Cloud API Adapter
    if (
      isMetaCloud &&
      tenant?.metaCloudPhoneNumberId &&
      tenant.metaCloudToken
    ) {
      if (options.interactivePayload) {
        const res = await this.evolutionService.sendMetaCloudInteractiveMessage(
          tenant,
          cleanNumber,
          options.interactivePayload,
        );
        return {
          success: res.success,
          provider: 'META_CLOUD',
          providerId: res.messageId,
          error: res.error,
          estimatedCostUsd: 0,
        };
      }

      return this.sendViaMetaCloud(
        tenant.metaCloudPhoneNumberId,
        tenant.metaCloudToken,
        cleanNumber,
        options,
      );
    }

    // 5. Send via Evolution API (Baileys) Adapter
    if (tenant?.whatsappInstanceId) {
      try {
        const result: any = await this.evolutionService.sendMessage(
          tenant.whatsappInstanceId,
          cleanNumber,
          options.body,
        );
        return {
          success: result.success,
          provider: 'EVOLUTION',
          providerId: result.providerId,
          error: result.error,
          estimatedCostUsd: 0, // Self-hosted
        };
      } catch (err: any) {
        return {
          success: false,
          provider: 'EVOLUTION',
          error: err.message,
          estimatedCostUsd: 0,
        };
      }
    }

    // Fail closed in production when neither provider is configured
    if (process.env.NODE_ENV === 'production') {
      this.logger.error(
        `No WhatsApp provider configured for tenant ${options.tenantId}`,
      );
      return {
        success: false,
        provider: 'NONE',
        error: 'WHATSAPP_NOT_CONFIGURED',
        estimatedCostUsd: 0,
      };
    }

    // Mock fallback if neither is configured (dev/test only)
    this.logger.log(
      `[MOCK WHATSAPP] To: ${cleanNumber} | Body: "${options.body.slice(0, 80)}..."`,
    );
    return {
      success: true,
      provider: 'MOCK',
      providerId: `mock-wa-${Date.now()}`,
      estimatedCostUsd: 0,
    };
  }

  /**
   * Resolve universal template name and parameter components if eventType is provided
   */
  private resolveUniversalTemplate(options: WhatsAppSendOptions): {
    name?: string;
    components?: any[];
  } {
    if (options.templateName) {
      return {
        name: options.templateName,
        components: options.templateComponents || [],
      };
    }

    const event = options.eventType;
    if (!event) return {};

    const cleanBody = (options.body || '').replace(/[\r\n]+/g, ' ').trim();

    switch (event) {
      case 'APPOINTMENT_BOOKED':
        return {
          name: 'appointment_confirmation_v1',
          components: [
            {
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  text: options.templateParameters?.patientName || 'Patient',
                },
                {
                  type: 'text',
                  text:
                    options.templateParameters?.serviceName || 'Consultation',
                },
                {
                  type: 'text',
                  text: options.templateParameters?.venueName || 'Clinic',
                },
                {
                  type: 'text',
                  text:
                    options.templateParameters?.dateTime || 'Scheduled Time',
                },
              ],
            },
            ...(options.ticketId
              ? [
                  {
                    type: 'button',
                    sub_type: 'url',
                    index: '0',
                    parameters: [{ type: 'text', text: options.ticketId }],
                  },
                ]
              : []),
          ],
        };

      case 'WALK_IN_CHECKIN':
        return {
          name: 'queue_ticket_issued_v1',
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: options.ticketId || 'T-01' },
                {
                  type: 'text',
                  text: options.templateParameters?.patientName || 'Patient',
                },
                {
                  type: 'text',
                  text: options.templateParameters?.serviceName || 'Service',
                },
                {
                  type: 'text',
                  text: options.templateParameters?.position || 'Next',
                },
                {
                  type: 'text',
                  text: options.templateParameters?.eta || '10m',
                },
              ],
            },
          ],
        };

      case 'APPOINTMENT_REMINDER_24H':
        return {
          name: 'appointment_reminder_24h_v1',
          components: [
            {
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  text: options.templateParameters?.patientName || 'Patient',
                },
                {
                  type: 'text',
                  text:
                    options.templateParameters?.serviceName || 'Consultation',
                },
                {
                  type: 'text',
                  text: options.templateParameters?.time || 'Tomorrow',
                },
                {
                  type: 'text',
                  text: options.templateParameters?.address || 'Main Clinic',
                },
              ],
            },
          ],
        };

      case 'TICKET_CALLED':
        return {
          name: 'ticket_called_urgent_v1',
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: options.ticketId || 'Your Ticket' },
                {
                  type: 'text',
                  text: options.templateParameters?.patientName || 'Patient',
                },
                {
                  type: 'text',
                  text:
                    options.templateParameters?.stationName ||
                    'Service Counter',
                },
              ],
            },
          ],
        };

      case 'DOCTOR_DELAY_CASCADE':
        return {
          name: 'schedule_delay_alert_v1',
          components: [
            {
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  text: options.templateParameters?.patientName || 'Patient',
                },
                {
                  type: 'text',
                  text: options.templateParameters?.delayMinutes || '20',
                },
                {
                  type: 'text',
                  text:
                    options.templateParameters?.revisedTime || 'Updated Time',
                },
              ],
            },
          ],
        };

      default:
        return {};
    }
  }

  /**
   * Adapter for Direct Meta Cloud API
   */
  private async sendViaMetaCloud(
    phoneNumberId: string,
    accessToken: string,
    to: string,
    options: WhatsAppSendOptions,
  ): Promise<{
    success: boolean;
    provider: 'META_CLOUD';
    providerId?: string;
    error?: string;
    estimatedCostUsd: number;
  }> {
    try {
      const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;

      const resolvedTemplate = this.resolveUniversalTemplate(options);
      let payload: any;

      if (resolvedTemplate.name) {
        payload = {
          messaging_product: 'whatsapp',
          to,
          type: 'template',
          template: {
            name: resolvedTemplate.name,
            language: { code: options.templateLanguage || 'en' },
            components: resolvedTemplate.components || [],
          },
        };
      } else {
        payload = {
          messaging_product: 'whatsapp',
          to,
          type: 'text',
          text: { body: options.body },
        };
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        // Meta Error 131042: Card Declined / Payment Issue
        if (data?.error?.code === 131042) {
          this.logger.error(
            `Meta Cloud Error 131042: Tenant payment card declined or wallet empty`,
          );
        }
        return {
          success: false,
          provider: 'META_CLOUD',
          error: data?.error?.message || `HTTP ${res.status}`,
          estimatedCostUsd: 0,
        };
      }

      const msgId = data?.messages?.[0]?.id;
      await this.recordSpend(options.tenantId, this.META_UTILITY_COST_USD);

      return {
        success: true,
        provider: 'META_CLOUD',
        providerId: msgId,
        estimatedCostUsd: this.META_UTILITY_COST_USD,
      };
    } catch (err: any) {
      this.logger.error(`Meta Cloud API network failure: ${err.message}`);
      return {
        success: false,
        provider: 'META_CLOUD',
        error: err.message,
        estimatedCostUsd: 0,
      };
    }
  }

  /**
   * Check Meta Cloud API health, quality score, limit tier and billing status
   */
  async getMetaHealth(tenantId: string) {
    const tenant = decryptFields(
      'Tenant',
      await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          whatsappProvider: true,
          metaCloudAccountId: true,
          metaCloudPhoneNumberId: true,
          metaCloudToken: true,
          whatsappInstanceId: true,
        },
      }),
    );

    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    const billingUrl =
      'https://business.facebook.com/billing_hub/payment_methods';

    if (!tenant.metaCloudPhoneNumberId || !tenant.metaCloudToken) {
      return {
        configured: false,
        valid: false,
        provider: tenant.whatsappProvider || 'EVOLUTION',
        qualityRating: 'UNKNOWN',
        messagingLimitTier: 'UNKNOWN',
        verifiedName: null,
        displayPhoneNumber: null,
        billingUrl,
        message:
          'Meta Cloud API is not configured for this tenant. Evolution API is currently active.',
      };
    }

    try {
      const url = `https://graph.facebook.com/v21.0/${tenant.metaCloudPhoneNumberId}?fields=display_phone_number,verified_name,code_verification_status,quality_rating,messaging_limit_tier`;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${tenant.metaCloudToken}`,
        },
      });

      const data = await res.json();

      if (!res.ok) {
        return {
          configured: true,
          valid: false,
          provider: tenant.whatsappProvider,
          error: data?.error?.message || `HTTP ${res.status}`,
          errorCode: data?.error?.code,
          billingUrl,
          needsAttention: true,
        };
      }

      const qualityRating = data.quality_rating || 'UNKNOWN'; // GREEN, YELLOW, RED

      return {
        configured: true,
        valid: true,
        provider: tenant.whatsappProvider,
        phoneNumberId: tenant.metaCloudPhoneNumberId,
        wabaId: tenant.metaCloudAccountId,
        displayPhoneNumber: data.display_phone_number,
        verifiedName: data.verified_name,
        qualityRating,
        messagingLimitTier: data.messaging_limit_tier || 'TIER_1K',
        codeVerificationStatus: data.code_verification_status,
        billingUrl,
        needsAttention:
          qualityRating === 'RED' ||
          data.code_verification_status !== 'VERIFIED',
      };
    } catch (err: any) {
      return {
        configured: true,
        valid: false,
        provider: tenant.whatsappProvider,
        error: err.message,
        billingUrl,
        needsAttention: true,
      };
    }
  }

  /**
   * Register Meta WABA and Phone Number credentials from Embedded Signup
   */
  async registerEmbeddedSignup(
    tenantId: string,
    payload: { wabaId: string; phoneNumberId: string; accessToken: string },
  ) {
    if (!payload.wabaId || !payload.phoneNumberId || !payload.accessToken) {
      throw new BadRequestException(
        'wabaId, phoneNumberId, and accessToken are required',
      );
    }

    // Verify credentials against Meta Graph API
    try {
      const verifyUrl = `https://graph.facebook.com/v21.0/${payload.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`;
      const res = await fetch(verifyUrl, {
        headers: {
          Authorization: `Bearer ${payload.accessToken}`,
        },
      });
      const data = await res.json();

      if (!res.ok) {
        throw new BadRequestException(
          data?.error?.message ||
            'Failed to verify Meta WhatsApp credentials with Graph API',
        );
      }

      // Try subscribing app to WABA webhooks
      try {
        await fetch(
          `https://graph.facebook.com/v21.0/${payload.wabaId}/subscribed_apps`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${payload.accessToken}`,
            },
          },
        );
      } catch (e) {
        this.logger.warn(
          `Failed to auto-subscribe app to WABA ${payload.wabaId}: ${e}`,
        );
      }

      const updated = await this.prisma.tenant.update({
        where: { id: tenantId },
        data: {
          metaCloudAccountId: payload.wabaId,
          metaCloudPhoneNumberId: payload.phoneNumberId,
          metaCloudToken: encryptColumn(
            'Tenant',
            'metaCloudToken',
            payload.accessToken,
          ),
          whatsappProvider: 'META_CLOUD',
          whatsappConnected: true,
        },
      });

      return {
        success: true,
        provider: updated.whatsappProvider,
        displayPhoneNumber: data.display_phone_number,
        verifiedName: data.verified_name,
        qualityRating: data.quality_rating,
      };
    } catch (err: any) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException(
        `Meta Graph API verification failed: ${err.message}`,
      );
    }
  }

  /**
   * Switch active WhatsApp provider between EVOLUTION and META_CLOUD
   */
  async switchProvider(tenantId: string, provider: 'EVOLUTION' | 'META_CLOUD') {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant) throw new NotFoundException('Tenant not found');

    if (provider === 'META_CLOUD') {
      if (!tenant.metaCloudPhoneNumberId || !tenant.metaCloudToken) {
        throw new BadRequestException(
          'Cannot switch to Meta Cloud API: Phone Number ID and Access Token must be configured first',
        );
      }
    } else if (provider === 'EVOLUTION') {
      if (!tenant.whatsappInstanceId) {
        throw new BadRequestException(
          'Cannot switch to Evolution API: Evolution WhatsApp instance is not configured',
        );
      }
    }

    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { whatsappProvider: provider },
      select: {
        id: true,
        whatsappProvider: true,
        metaCloudPhoneNumberId: true,
        whatsappInstanceId: true,
      },
    });

    return {
      success: true,
      tenantId: updated.id,
      whatsappProvider: updated.whatsappProvider,
    };
  }

  /**
   * Test Meta Cloud API sending directly
   */
  async testMetaConnection(
    tenantId: string,
    toPhone: string,
    testMessage?: string,
  ) {
    const tenant = decryptFields(
      'Tenant',
      await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          metaCloudPhoneNumberId: true,
          metaCloudToken: true,
        },
      }),
    );

    if (!tenant?.metaCloudPhoneNumberId || !tenant?.metaCloudToken) {
      throw new BadRequestException(
        'Meta Cloud credentials not configured for this tenant',
      );
    }

    const cleanPhone = toPhone.replace(/\D/g, '');
    const messageText =
      testMessage ||
      'This is a test notification from Qmova via Meta WhatsApp Cloud API.';

    return this.sendViaMetaCloud(
      tenant.metaCloudPhoneNumberId,
      tenant.metaCloudToken,
      cleanPhone,
      {
        tenantId,
        to: cleanPhone,
        body: messageText,
      },
    );
  }
}
