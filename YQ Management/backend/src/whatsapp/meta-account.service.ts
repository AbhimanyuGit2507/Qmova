import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { createHmac } from 'crypto';
import { decryptFields, encryptColumn } from '../crypto/field-crypto';
import { PrismaService } from '../prisma/prisma.service';
import { explainMetaError, metaGraphVersion, metaRequest } from './meta-graph';
import { MetaTemplateService } from './meta-template.service';
import { pickWhatsAppProvider } from './whatsapp-provider';

interface PhoneDetails {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
  name_status?: string;
  quality_rating?: string;
  status?: string;
  code_verification_status?: string;
  whatsapp_business_manager_messaging_limit?: string;
}

const PHONE_FIELDS =
  'id,display_phone_number,verified_name,name_status,quality_rating,status,code_verification_status,whatsapp_business_manager_messaging_limit';

const LIMITS: Record<string, string> = {
  TIER_50: '50 customers a day',
  TIER_250: '250 customers a day',
  TIER_1K: '1,000 customers a day',
  TIER_2K: '2,000 customers a day',
  TIER_10K: '10,000 customers a day',
  TIER_100K: '100,000 customers a day',
  TIER_UNLIMITED: 'No limit',
};

const PAYMENT_URL = 'https://business.facebook.com/billing_hub/payment_methods';

const NUMERIC_ID = /^\d{5,30}$/;

/** Connecting, checking and switching the official WhatsApp Business account. */
@Injectable()
export class MetaAccountService {
  private readonly logger = new Logger(MetaAccountService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly templates: MetaTemplateService,
  ) {}

  /** Public values for the "Connect with Facebook" button. */
  signupConfig() {
    const appId = process.env.META_APP_ID || '';
    const configId = process.env.META_CONFIG_ID || '';
    const enabled = Boolean(appId && configId && process.env.META_APP_SECRET);
    return enabled
      ? { enabled, appId, configId, graphVersion: metaGraphVersion() }
      : { enabled };
  }

  /** Second half of Embedded Signup: trade the short-lived code for a token. */
  async completeSignup(
    tenantId: string,
    input: { code?: string; wabaId?: string; phoneNumberId?: string },
  ) {
    if (!this.signupConfig().enabled)
      throw new BadRequestException('This way of connecting is not available.');
    if (!input.code || typeof input.code !== 'string')
      throw new BadRequestException(
        'The Facebook window did not finish. Please try again.',
      );
    const ids = this.checkIds(input);

    const query = new URLSearchParams({
      client_id: process.env.META_APP_ID!,
      client_secret: process.env.META_APP_SECRET!,
      code: input.code,
    });
    const res = await this.call<{ access_token?: string }>(
      `oauth/access_token?${query.toString()}`,
      null,
    );
    if (!res.ok || !res.data.access_token) {
      this.logger.warn(
        `Signup code exchange failed: ${res.data.error?.code} ${res.data.error?.message}`,
      );
      throw new BadRequestException(
        'Facebook did not confirm the connection. It expires after a few minutes, so please try again.',
      );
    }
    return this.connect(tenantId, {
      ...ids,
      accessToken: res.data.access_token,
      register: true,
    });
  }

  /** Connect with IDs and a token copied from the Meta developer dashboard. */
  async saveCredentials(
    tenantId: string,
    input: { wabaId?: string; phoneNumberId?: string; accessToken?: string },
  ) {
    const accessToken = String(input.accessToken || '').trim();
    if (!accessToken)
      throw new BadRequestException('Paste the access token from Meta.');
    return this.connect(tenantId, { ...this.checkIds(input), accessToken });
  }

  private checkIds(input: { wabaId?: string; phoneNumberId?: string }) {
    const wabaId = String(input.wabaId || '').trim();
    const phoneNumberId = String(input.phoneNumberId || '').trim();
    // These go into request paths, so accept digits only.
    if (!NUMERIC_ID.test(wabaId) || !NUMERIC_ID.test(phoneNumberId))
      throw new BadRequestException(
        'The account ID and phone number ID must be the numbers shown by Meta.',
      );
    return { wabaId, phoneNumberId };
  }

  private async connect(
    tenantId: string,
    input: {
      wabaId: string;
      phoneNumberId: string;
      accessToken: string;
      register?: boolean;
    },
  ) {
    const { wabaId, phoneNumberId, accessToken } = input;

    // The token must control this account, and the number must belong to it.
    const phones = await this.call<{ data?: PhoneDetails[] }>(
      `${wabaId}/phone_numbers?fields=${PHONE_FIELDS}&limit=100`,
      accessToken,
    );
    if (!phones.ok)
      throw new BadRequestException(explainMetaError(phones.data.error));
    const phone = phones.data.data?.find((p) => p.id === phoneNumberId);
    if (!phone)
      throw new BadRequestException(
        'That phone number does not belong to this WhatsApp Business account.',
      );

    // Incoming messages are matched to a workspace by this id alone.
    const taken = await this.prisma.tenant.findFirst({
      where: { metaCloudPhoneNumberId: phoneNumberId, id: { not: tenantId } },
      select: { id: true },
    });
    if (taken)
      throw new ConflictException(
        'This WhatsApp number is already connected to another workspace.',
      );

    const subscribed = await this.call<{ success?: boolean }>(
      `${wabaId}/subscribed_apps`,
      accessToken,
      'POST',
    );
    if (!subscribed.ok)
      throw new BadRequestException(
        `We could not switch on incoming messages. ${explainMetaError(subscribed.data.error)}`,
      );

    if (input.register) {
      const registered = await this.call(
        `${phoneNumberId}/register`,
        accessToken,
        'POST',
        {
          messaging_product: 'whatsapp',
          pin: this.registrationPin(phoneNumberId),
        },
      );
      if (!registered.ok)
        throw new BadRequestException(explainMetaError(registered.data.error));
    }

    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        metaCloudAccountId: wabaId,
        metaCloudPhoneNumberId: phoneNumberId,
        metaCloudToken: encryptColumn('Tenant', 'metaCloudToken', accessToken),
        whatsappProvider: 'META_CLOUD',
        whatsappConnected: true,
        whatsappPhone: phone.display_phone_number || undefined,
      },
    });

    // Submitting takes several seconds; the settings screen shows progress.
    void this.templates
      .sync(tenantId)
      .catch((err: Error) =>
        this.logger.warn(
          `Template set-up failed for tenant ${tenantId}: ${err.message}`,
        ),
      );

    return {
      success: true,
      provider: 'META_CLOUD' as const,
      displayPhoneNumber: phone.display_phone_number || null,
      verifiedName: phone.verified_name || null,
    };
  }

  /**
   * Meta asks for a six-digit two-step PIN when a number is registered and again
   * if it is ever re-registered. Deriving it means there is no PIN to store.
   */
  private registrationPin(phoneNumberId: string): string {
    const digest = createHmac('sha256', process.env.META_APP_SECRET || '')
      .update(`whatsapp-pin:${phoneNumberId}`)
      .digest();
    return String(digest.readUInt32BE(0) % 1_000_000).padStart(6, '0');
  }

  async health(tenantId: string) {
    const tenant = decryptFields(
      'Tenant',
      await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          whatsappProvider: true,
          whatsappInstanceId: true,
          metaCloudAccountId: true,
          metaCloudPhoneNumberId: true,
          metaCloudToken: true,
        },
      }),
    );
    if (!tenant) throw new NotFoundException('Workspace not found');

    const base = {
      provider: pickWhatsAppProvider(tenant),
      billingUrl: PAYMENT_URL,
    };
    if (!tenant.metaCloudPhoneNumberId || !tenant.metaCloudToken)
      return {
        ...base,
        configured: false,
        valid: false,
        needsAttention: false,
        message: 'Official WhatsApp Business is not connected yet.',
      };

    const failed = (error: string) => ({
      ...base,
      configured: true,
      valid: false,
      needsAttention: true,
      error,
    });
    try {
      const res = await metaRequest<PhoneDetails>(
        `${tenant.metaCloudPhoneNumberId}?fields=${PHONE_FIELDS}`,
        tenant.metaCloudToken,
      );
      if (!res.ok) return failed(explainMetaError(res.data.error));
      const p = res.data;
      const limit = p.whatsapp_business_manager_messaging_limit;
      const connected = p.status === 'CONNECTED';
      const quality = p.quality_rating || 'UNKNOWN';
      return {
        ...base,
        configured: true,
        valid: true,
        phoneNumberId: tenant.metaCloudPhoneNumberId,
        wabaId: tenant.metaCloudAccountId,
        displayPhoneNumber: p.display_phone_number || null,
        verifiedName: p.verified_name || null,
        nameApproved: p.name_status === 'APPROVED',
        phoneStatus: p.status || null,
        qualityRating: quality,
        messagingLimit: limit ? LIMITS[limit] || limit : null,
        needsAttention: quality === 'RED' || !connected,
        message: !connected
          ? 'WhatsApp has not finished connecting this number, so messages may not go out.'
          : quality === 'RED'
            ? 'Customers have been blocking or reporting your messages. WhatsApp may limit sending.'
            : null,
      };
    } catch (err) {
      this.logger.warn(
        `WhatsApp health check failed: ${err instanceof Error ? err.message : err}`,
      );
      return failed('WhatsApp could not be reached. Try again in a minute.');
    }
  }

  async switchProvider(tenantId: string, provider: 'EVOLUTION' | 'META_CLOUD') {
    if (provider !== 'EVOLUTION' && provider !== 'META_CLOUD')
      throw new BadRequestException('Choose one of the two WhatsApp options.');
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        metaCloudPhoneNumberId: true,
        metaCloudToken: true,
        whatsappInstanceId: true,
      },
    });
    if (!tenant) throw new NotFoundException('Workspace not found');
    if (
      provider === 'META_CLOUD' &&
      (!tenant.metaCloudPhoneNumberId || !tenant.metaCloudToken)
    )
      throw new BadRequestException(
        'Connect your official WhatsApp Business account first.',
      );
    if (provider === 'EVOLUTION' && !tenant.whatsappInstanceId)
      throw new BadRequestException('Link a phone by QR code first.');

    await this.prisma.tenant.update({
      where: { id: tenantId },
      // For a linked phone the next status check sets the real connection state.
      data: {
        whatsappProvider: provider,
        ...(provider === 'META_CLOUD' ? { whatsappConnected: true } : {}),
      },
    });
    return { success: true, tenantId, whatsappProvider: provider };
  }

  private async call<T>(
    path: string,
    token: string | null,
    method: 'GET' | 'POST' = 'GET',
    json?: unknown,
  ) {
    try {
      return await metaRequest<T>(path, token, { method, json });
    } catch {
      // Never log the path here: the code exchange carries the app secret.
      throw new BadRequestException(
        'WhatsApp could not be reached. Please try again in a minute.',
      );
    }
  }
}
