import {
  Controller,
  Get,
  Post,
  UseGuards,
  Req,
  Body,
  Param,
  Headers,
  UnauthorizedException,
  BadRequestException,
  HttpCode,
  Query,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { Throttle } from '@nestjs/throttler';
import { WhatsappService } from './whatsapp.service';
import { MetaAccountService } from './meta-account.service';
import { MetaTemplateService } from './meta-template.service';
import { OutboundMessageService } from './outbound-message.service';
import { SmsService } from './sms/sms.service';
import { WhatsappLogger } from './whatsapp.logger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { WorkspaceGuard } from '../auth/workspace.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { SubscriptionService } from '../subscription/subscription.service';
import { BillingException } from '../billing/errors/billing-exceptions';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

const WEBHOOK_JOB = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 5000 },
  removeOnComplete: true,
  removeOnFail: 100, // kept for debugging
};

@Controller('whatsapp')
export class WhatsappController {
  constructor(
    private readonly whatsappService: WhatsappService,
    private readonly metaAccount: MetaAccountService,
    private readonly metaTemplates: MetaTemplateService,
    private readonly outbound: OutboundMessageService,
    private readonly sms: SmsService,
    private readonly whatsappLogger: WhatsappLogger,
    private readonly subscriptionService: SubscriptionService,
    @InjectQueue('whatsapp-webhooks') private readonly webhooksQueue: Queue,
  ) {}

  private workspaceId(req: AuthenticatedRequest): string {
    if (!req.user.tenantId)
      throw new BadRequestException('No workspace is selected.');
    return req.user.tenantId;
  }

  private async checkWhatsappFeature(tenantId: string) {
    const sub = await this.subscriptionService.getSubscription(tenantId);
    if (!sub || !sub.plan) return;

    if (sub.status !== 'ACTIVE' && sub.status !== 'TRIAL') {
      throw new BillingException(
        'Active subscription required to use WhatsApp features. Please renew your plan.',
      );
    }

    const subMeta = (sub.metadata as any) || {};
    const customFeatures =
      (subMeta.customFeatures as Record<string, unknown>) || {};
    const planFeatures = (sub.plan.features as Record<string, unknown>) || {};
    const features = { ...planFeatures, ...customFeatures };
    const hasWhatsapp =
      features.whatsappChat === true ||
      features.whatsappChatbot === true ||
      features.whatsappNotifications === true;
    if (!hasWhatsapp) {
      throw new BillingException(
        'WhatsApp integration is not available on your current plan. Please upgrade.',
      );
    }
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Post('connect')
  async connect(
    @Req() req: AuthenticatedRequest,
    @Body() body?: { forceRefresh?: boolean },
  ) {
    const targetId =
      req.user.tenantId ||
      (req.user as any).tenantId ||
      (req.user as any).userId;

    await this.checkWhatsappFeature(req.user.tenantId);
    return this.whatsappService.connect(targetId, body?.forceRefresh);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Post('generate-validation-code')
  async generateValidationCode(@Req() req: AuthenticatedRequest) {
    const targetId =
      req.user.tenantId ||
      (req.user as any).tenantId ||
      (req.user as any).userId;
    await this.checkWhatsappFeature(req.user.tenantId);
    return this.whatsappService.generateValidationCode(targetId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Post('pairing-code')
  async generatePairingCode(
    @Req() req: AuthenticatedRequest,
    @Body() body: { phoneNumber: string },
  ) {
    const targetId =
      req.user.tenantId ||
      (req.user as any).tenantId ||
      (req.user as any).userId;
    await this.checkWhatsappFeature(req.user.tenantId);
    return this.whatsappService.generatePairingCode(targetId, body.phoneNumber);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Post('connect-with-code')
  connectWithCode(
    @Req() req: AuthenticatedRequest,
    @Body() body: { validationCode: string },
  ) {
    const targetId =
      req.user.tenantId ||
      (req.user as any).tenantId ||
      (req.user as any).userId;
    return this.whatsappService.connectWithValidationCode(
      targetId,
      body.validationCode,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Post('disconnect')
  disconnect(@Req() req: AuthenticatedRequest) {
    const targetId =
      req.user.tenantId ||
      (req.user as any).tenantId ||
      (req.user as any).userId;
    return this.whatsappService.disconnect(targetId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Post('test')
  testMessage(
    @Req() req: AuthenticatedRequest,
    @Body() body: { phone: string; message: string },
  ) {
    const targetId =
      req.user.tenantId ||
      (req.user as any).tenantId ||
      (req.user as any).userId;
    return this.whatsappService.testMessage(targetId, body.phone, body.message);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('status')
  status(@Req() req: AuthenticatedRequest) {
    const targetId = req.user.tenantId || (req.user as any).tenantId;
    if (!targetId) {
      return { state: 'unconfigured' };
    }
    return this.whatsappService.status(targetId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Get('meta/health')
  getMetaHealth(@Req() req: AuthenticatedRequest) {
    return this.metaAccount.health(this.workspaceId(req));
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Get('meta/signup-config')
  getSignupConfig() {
    return this.metaAccount.signupConfig();
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('meta/embedded-signup')
  async completeSignup(
    @Req() req: AuthenticatedRequest,
    @Body() body: { code?: string; wabaId?: string; phoneNumberId?: string },
  ) {
    const tenantId = this.workspaceId(req);
    await this.checkWhatsappFeature(tenantId);
    return this.metaAccount.completeSignup(tenantId, body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('meta/credentials')
  async saveCredentials(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: { wabaId?: string; phoneNumberId?: string; accessToken?: string },
  ) {
    const tenantId = this.workspaceId(req);
    await this.checkWhatsappFeature(tenantId);
    return this.metaAccount.saveCredentials(tenantId, body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Get('meta/templates')
  listTemplates(@Req() req: AuthenticatedRequest) {
    return this.metaTemplates.list(this.workspaceId(req));
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  @Post('meta/templates/sync')
  syncTemplates(@Req() req: AuthenticatedRequest) {
    return this.metaTemplates.sync(this.workspaceId(req));
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('provider/switch')
  switchProvider(
    @Req() req: AuthenticatedRequest,
    @Body() body: { provider: 'EVOLUTION' | 'META_CLOUD' },
  ) {
    return this.metaAccount.switchProvider(
      this.workspaceId(req),
      body.provider,
    );
  }

  /** Chargeable messages as reported by the provider, for one calendar month. */
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Get('usage')
  async getUsage(
    @Req() req: AuthenticatedRequest,
    @Query('month') month?: string,
  ) {
    const chosen = month || new Date().toISOString().slice(0, 7);
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(chosen))
      throw new BadRequestException('Use a month like 2027-01.');
    const tenantId = this.workspaceId(req);
    const [usage, recentFailures] = await Promise.all([
      this.outbound.monthlyUsage(tenantId, chosen),
      this.outbound.recentFailures(tenantId),
    ]);
    return { ...usage, recentFailures, smsEnabled: this.sms.isEnabled() };
  }

  /** Delivery reports from the SMS supplier, checked against its signature. */
  @Post('sms-status')
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @HttpCode(204)
  async smsStatus(
    @Body() body: Record<string, string>,
    @Headers('x-twilio-signature') signature?: string,
  ): Promise<void> {
    const provider = this.sms.provider;
    const url = process.env.SMS_STATUS_CALLBACK_URL;
    if (!provider || !url || !provider.verifyCallback(url, body, signature))
      throw new UnauthorizedException('Invalid signature');
    const update = provider.parseCallback(body);
    if (update)
      await this.outbound.applyReport({
        providerMessageId: update.providerMessageId,
        status: update.status,
        errorCode: update.errorCode,
        errorReason: update.error,
      });
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('cached-qr')
  async getCachedQr(@Req() req: AuthenticatedRequest) {
    const targetId =
      req.user.tenantId ||
      (req.user as any).tenantId ||
      (req.user as any).userId;
    if (!targetId) return { qr: null };
    const result = await this.whatsappService.getCachedQr(targetId);
    if (!result) return { qr: null };
    return { qr: result.qr || null, expiresAt: result.expiresAt || null };
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('logs')
  getLogs(@Req() req: AuthenticatedRequest) {
    const targetId = req.user.tenantId || (req.user as any).tenantId;
    if (!targetId) {
      return [];
    }
    return this.whatsappService.getTenantLogs(targetId);
  }

  @Post('webhook/:instanceName')
  @Throttle({ default: { limit: 200, ttl: 60000 } })
  async handleWebhook(
    @Param('instanceName') instanceName: string,
    @Req() req: any,
    @Body() body: any,
  ) {
    const expectedSecret = process.env.WEBHOOK_SECRET;
    if (!expectedSecret && process.env.NODE_ENV === 'production') {
      throw new UnauthorizedException('Webhook secret not configured');
    }
    if (expectedSecret) {
      const secret = String(req.query.secret || '');
      const a = Buffer.from(secret);
      const b = Buffer.from(expectedSecret);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        throw new UnauthorizedException('Invalid webhook secret');
      }
    }

    // Push the webhook payload to BullMQ for asynchronous processing
    await this.webhooksQueue.add(
      'process-webhook',
      { instanceName, body },
      WEBHOOK_JOB,
    );

    return { accepted: true };
  }

  @Get('meta-webhook')
  verifyMetaWebhook(@Req() req: any) {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    // No hard-coded fallback token: a guessable default lets anyone
    // re-point the subscription.
    const expectedToken =
      process.env.META_WEBHOOK_VERIFY_TOKEN || process.env.WEBHOOK_SECRET;

    if (expectedToken && mode === 'subscribe' && token === expectedToken) {
      return challenge;
    }
    throw new UnauthorizedException(
      'Verification token mismatch or invalid mode',
    );
  }

  @Post('meta-webhook')
  @Throttle({ default: { limit: 500, ttl: 60000 } })
  async handleMetaWebhook(
    @Body() body: any,
    @Req() req: any,
    @Headers('x-hub-signature-256') signature?: string,
  ) {
    // SECURITY: Meta signs every delivery with HMAC-SHA256 of the raw body
    // using the App Secret. Reject anything we cannot verify.
    const appSecret = process.env.META_APP_SECRET;
    if (!appSecret) {
      if (process.env.NODE_ENV === 'production') {
        throw new UnauthorizedException('Meta webhook secret not configured');
      }
    } else {
      const raw: Buffer | undefined = req.rawBody;
      if (!raw || !signature || !signature.startsWith('sha256=')) {
        throw new UnauthorizedException('Missing Meta webhook signature');
      }
      const expected =
        'sha256=' +
        crypto.createHmac('sha256', appSecret).update(raw).digest('hex');
      const a = Buffer.from(signature);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        throw new UnauthorizedException('Invalid Meta webhook signature');
      }
    }

    // Push the Meta webhook payload to BullMQ for asynchronous processing
    await this.webhooksQueue.add(
      'process-webhook',
      { provider: 'META_CLOUD', body },
      WEBHOOK_JOB,
    );

    return { status: 'EVENT_RECEIVED' };
  }

  // Dev helper: simulate an Evolution webhook payload locally.
  // Protected: only accessible to authenticated SUPER_ADMIN users to avoid accidental exposure.
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Post('simulate-webhook/:instanceName')
  async simulateWebhook(
    @Param('instanceName') instanceName: string,
    @Req() req: AuthenticatedRequest,
    @Body() body: any,
  ) {
    // Directly invoke the handler so we can test processing without requiring the webhook secret.
    return this.whatsappService.handleWebhook(instanceName, body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Get('debug/:key')
  async getDebugKey(@Param('key') key: string) {
    return { key, value: await this.whatsappService.getDebugKey(key) };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Get('debug')
  async getDebugKeyQuery(@Req() req: any) {
    const key = req.query.key as string;
    if (!key) return { error: 'missing key query param' };
    return { key, value: await this.whatsappService.getDebugKey(key) };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Post('settings')
  saveChatbotSettings(@Req() req: AuthenticatedRequest, @Body() body: any) {
    const targetId =
      req.user.tenantId ||
      (req.user as any).tenantId ||
      (req.user as any).userId;
    return this.whatsappService.saveChatbotSettings(targetId, body);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('frontend-log')
  frontendLog(
    @Req() req: AuthenticatedRequest,
    @Body() body: { level: string; message: string; data?: any },
  ) {
    const targetId =
      req.user.tenantId ||
      (req.user as any).tenantId ||
      (req.user as any).userId;
    const source = `Frontend-[Tenant-${targetId}]`;
    const { level, message, data } = body;

    switch (level?.toLowerCase()) {
      case 'info':
        this.whatsappLogger.info(source, message, data);
        break;
      case 'error':
        this.whatsappLogger.error(source, message, data);
        break;
      case 'warn':
        this.whatsappLogger.warn(source, message, data);
        break;
      default:
        this.whatsappLogger.debug(source, message, data);
    }
    return { success: true };
  }
}
