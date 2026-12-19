import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
  Param,
  HttpCode,
  HttpStatus,
  Delete,
  Patch,
  Inject,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { CommunicationService } from './communication.service';
import { CommunicationEvent } from './events/communication-events.enum';
import type { EmailProvider } from './interfaces/email.provider';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { TemplateService } from './templates/template.service';
import {
  CommunicationLogService,
  CommunicationChannel,
  CommunicationStatus,
} from './logging/communication-log.service';
import { createBrandEmailLayout } from '../email/email-layout';
import { WhatsAppTemplateService } from './templates/whatsapp-template.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { RequirePermissions } from '../permissions/permissions.guard';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { Permission } from '../permissions/permissions.enum';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { PrismaService } from '../prisma/prisma.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import {
  encryptSmtpConfig,
  decryptSmtpConfig,
} from '../email/email-crypto.util';
import {
  CreateTemplateDto,
  UpdateTemplateDto,
  TestEmailDto,
} from './dto/communication.dto';

@Controller('communication')
export class CommunicationController {
  constructor(
    private readonly communicationService: CommunicationService,
    @Inject('EmailProvider') private readonly emailProvider: EmailProvider,
    private readonly whatsappService: WhatsappService,
    private readonly templateService: TemplateService,
    private readonly communicationLogService: CommunicationLogService,
    private readonly whatsappTemplateService: WhatsAppTemplateService,
    private readonly prisma: PrismaService,
    private readonly multiTenantEmailService: MultiTenantEmailService,
  ) {}

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('test-email')
  async testEmail(@Request() req: any, @Body() body: TestEmailDto) {
    const htmlContent = createBrandEmailLayout({
      title: 'Email Channel Verification',
      preheader: 'Verification of mail delivery service.',
      content: `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Communication Service Active</h2>
      <p style="color: #4b5563; line-height: 1.6;">This verification message confirms that your tenant email relay is operating normally and relaying messages without error.</p>`,
    });

    const result = req.user?.tenantId
      ? await this.multiTenantEmailService.sendEmail({
          tenantId: req.user.tenantId,
          to: body.to,
          subject: body.subject || 'Qmova System Verification Notice',
          html: htmlContent,
          text: 'Qmova System Verification Notice: Your email service is operating normally.',
        })
      : await this.emailProvider.send({
          to: body.to,
          subject: body.subject || 'Qmova System Verification Notice',
          htmlContent,
          textContent:
            'Qmova System Verification Notice: Your email service is operating normally.',
        });

    const providerId = (result as any).messageId || (result as any).providerId;
    const providerName = (result as any).provider || 'aws-ses';

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'test',
      recipient: body.to,
      subject: body.subject || 'Qmova Test Email',
      body: 'Test Email - This is a test email from Qmova.',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: providerName,
      providerId,
      errorMessage: result.error,
      tenantId: req.user.tenantId,
    });

    return {
      success: result.success,
      error: result.error,
      provider: providerName,
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('email/connection')
  async testEmailConnection() {
    const connected = await this.emailProvider.testConnection();
    return { connected };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('test-whatsapp')
  async testWhatsApp(
    @Request() req: any,
    @Body() body: { phone: string; message?: string },
  ) {
    const tenantId = req.user?.tenantId || req.user?.tenantId;
    const result = tenantId
      ? await this.whatsappService.sendToTenant(
          tenantId,
          body.phone,
          body.message || 'Test message from Qmova',
        )
      : { success: false, error: 'No tenant context for WhatsApp test' };

    await this.communicationLogService.log({
      channel: CommunicationChannel.WHATSAPP,
      type: 'test',
      recipient: body.phone,
      body: body.message || 'Test message from Qmova',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'evolution',
      providerId: (result as any).providerId,
      errorMessage: result.error,
      tenantId: req.user.tenantId,
    });

    return { success: result.success, error: result.error };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('templates/email')
  getEmailTemplates() {
    return this.templateService.getEmailTemplateKeys().map((key: string) => ({
      key,
      name: key
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (l: string) => l.toUpperCase()),
    }));
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('templates/email/:key')
  previewEmailTemplate(@Param('key') key: string, @Request() req: any) {
    const template = this.templateService.renderEmail(key, {
      otp: '123456',
      name: 'John Doe',
      email: 'john@example.com',
      timestamp: new Date().toLocaleString(),
      dashboard_url: `${process.env.APP_URL ? (process.env.APP_URL.startsWith('http') ? process.env.APP_URL : 'https://' + process.env.APP_URL) : 'http://localhost:3001'}/dashboard`,
      workspace: 'My Business',
      amount: '299.00',
      currency: 'ZAR',
      days: '7',
      next_billing_date: new Date().toLocaleDateString(),
      reset_link: `${process.env.APP_URL ? (process.env.APP_URL.startsWith('http') ? process.env.APP_URL : 'https://' + process.env.APP_URL) : 'http://localhost:3001'}/reset-password`,
      inviter_name: 'Admin User',
      code: 'ABC123',
    });
    return {
      subject: template.subject,
      html: template.html,
      text: template.text,
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('templates/whatsapp')
  async getWhatsAppTemplates(@Request() req: any) {
    const dbTemplates = await this.whatsappTemplateService.getTemplates(
      req.user.tenantId,
    );
    const defaultKeys = this.templateService.getWhatsAppTemplateKeys();

    const templates = defaultKeys.map((key: string) => {
      const dbTemplate = dbTemplates.find((t: any) => t.key === key);
      return {
        key,
        name: key
          .replace(/_/g, ' ')
          .replace(/\b\w/g, (l: string) => l.toUpperCase()),
        content:
          dbTemplate?.content ||
          this.templateService.renderWhatsApp(key, {
            otp: '123456',
            name: 'Customer',
            queue_name: 'Queue',
            position: '1',
            wait_time: '5',
            link: `${process.env.APP_URL ? (process.env.APP_URL.startsWith('http') ? process.env.APP_URL : 'https://' + process.env.APP_URL) : 'http://localhost:3001'}/customer/status/abc123`,
          }),
        active: dbTemplate?.active ?? true,
      };
    });

    return templates;
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('templates/whatsapp/:key')
  async saveWhatsAppTemplate(
    @Request() req: any,
    @Param('key') key: string,
    @Body() body: UpdateTemplateDto,
  ) {
    const template = await this.whatsappTemplateService.upsertTemplate(
      req.user.tenantId,
      {
        key,
        name: body.name || '',
        content: body.content || '',
        isActive: body.isActive ?? true,
      },
    );
    return template;
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('templates/whatsapp/:key/preview')
  previewWhatsAppTemplate(@Param('key') key: string) {
    const template = this.templateService.renderWhatsApp(key, {
      otp: '123456',
      name: 'John Doe',
      queue_name: 'General Queue',
      position: '3',
      wait_time: '10',
      link: `${process.env.APP_URL ? (process.env.APP_URL.startsWith('http') ? process.env.APP_URL : 'https://' + process.env.APP_URL) : 'http://localhost:3001'}/customer/status/abc123`,
    });
    return { template };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Delete('templates/whatsapp/:key')
  async resetWhatsAppTemplate(@Request() req: any, @Param('key') key: string) {
    await this.whatsappTemplateService.deleteTemplate(req.user.tenantId, key);
    return { success: true };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('logs')
  getLogs(@Request() req: any, @Query() params: any) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 50;
    return this.communicationLogService.getLogs(req.user.tenantId, page, limit);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('logs/failed')
  getFailedLogs(@Request() req: any) {
    return this.communicationLogService.getFailedLogs(req.user.tenantId);
  }

  // =========================================================================
  // MULTI-TENANT EMAIL SETTINGS & SES DOMAIN VERIFICATION
  // =========================================================================

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('email/settings')
  async getEmailSettings(@Request() req: any) {
    const tenantId = req.user.tenantId;
    const settings = await this.prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, supportEmail: true },
    });

    if (!settings) {
      return {
        tenantId,
        senderMode: 'DEFAULT',
        displayName: tenant?.name || 'Clinic',
        replyToEmail:
          tenant?.supportEmail ||
          process.env.SES_DEFAULT_FROM_EMAIL ||
          'yqbuddysa@gmail.com',
        customDomain: null,
        customFromEmail: null,
        sesVerificationStatus: 'NOT_STARTED',
        dnsRecords: [],
        hasSmtpConfig: false,
        isEmailPaused: false,
        bounceRate24h: 0,
      };
    }

    const { smtpConfigEncrypted, ...safeSettings } = settings as any;
    return {
      ...safeSettings,
      hasSmtpConfig: Boolean(smtpConfigEncrypted),
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('email/settings')
  async updateEmailSettings(@Request() req: any, @Body() body: any) {
    const tenantId = req.user.tenantId;
    const {
      senderMode,
      displayName,
      replyToEmail,
      customDomain,
      customFromEmail,
      brandColor,
      accentColor,
      logoUrl,
      footerAddress,
      googleReviewUrl,
      isEmailPaused,
      smtpConfig,
    } = body;

    let encryptedSmtp: string | undefined;
    if (smtpConfig && smtpConfig.host && smtpConfig.user) {
      // Preserve existing password if omitted during update
      let finalPass = smtpConfig.pass;
      if (!finalPass) {
        const existing = await this.prisma.tenantEmailSettings.findUnique({
          where: { tenantId },
          select: { smtpConfigEncrypted: true },
        });
        if (existing?.smtpConfigEncrypted) {
          const dec = decryptSmtpConfig(existing.smtpConfigEncrypted);
          finalPass = dec?.pass || '';
        }
      }
      encryptedSmtp = encryptSmtpConfig({
        host: smtpConfig.host,
        port: Number(smtpConfig.port || 587),
        user: smtpConfig.user,
        pass: finalPass,
        secure: smtpConfig.secure ?? Number(smtpConfig.port) === 465,
        from: smtpConfig.from || customFromEmail || smtpConfig.user,
      });
    }

    const upserted = await this.prisma.tenantEmailSettings.upsert({
      where: { tenantId },
      update: {
        ...(senderMode && { senderMode }),
        ...(displayName !== undefined && { displayName }),
        ...(replyToEmail !== undefined && { replyToEmail }),
        ...(customDomain !== undefined && { customDomain }),
        ...(customFromEmail !== undefined && { customFromEmail }),
        ...(brandColor && { brandColor }),
        ...(accentColor && { accentColor }),
        ...(logoUrl !== undefined && { logoUrl }),
        ...(footerAddress !== undefined && { footerAddress }),
        ...(googleReviewUrl !== undefined && { googleReviewUrl }),
        ...(typeof isEmailPaused === 'boolean' && { isEmailPaused }),
        ...(encryptedSmtp && { smtpConfigEncrypted: encryptedSmtp }),
      },
      create: {
        tenantId,
        senderMode: senderMode || 'DEFAULT',
        displayName: displayName || 'Clinic',
        replyToEmail:
          replyToEmail ||
          process.env.SES_DEFAULT_FROM_EMAIL ||
          'yqbuddysa@gmail.com',
        customDomain: customDomain || null,
        customFromEmail: customFromEmail || null,
        brandColor: brandColor || '#4E8C3E',
        accentColor: accentColor || '#D16838',
        logoUrl: logoUrl || null,
        footerAddress: footerAddress || null,
        googleReviewUrl: googleReviewUrl || null,
        isEmailPaused: Boolean(isEmailPaused),
        ...(encryptedSmtp ? { smtpConfigEncrypted: encryptedSmtp } : {}),
      },
    });

    const { smtpConfigEncrypted, ...safeUpserted } = upserted as any;
    return {
      ...safeUpserted,
      hasSmtpConfig: Boolean(smtpConfigEncrypted),
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('email/domain/verify')
  async verifyCustomDomain(
    @Request() req: any,
    @Body() body: { domain: string },
  ) {
    const tenantId = req.user.tenantId;
    return this.multiTenantEmailService.configureCustomDomain(
      tenantId,
      body.domain,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('email/identity/verify')
  async verifyCustomEmail(
    @Request() req: any,
    @Body() body: { email: string },
  ) {
    const tenantId = req.user.tenantId;
    return this.multiTenantEmailService.verifyCustomEmailIdentity(
      tenantId,
      body.email,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Post('email/verify-status')
  async refreshEmailVerificationStatus(@Request() req: any) {
    const tenantId = req.user.tenantId;
    return this.multiTenantEmailService.refreshSesVerificationStatus(tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('email/smtp/test')
  async testSmtpConnection(@Body() body: any) {
    return this.multiTenantEmailService.testSmtpConnection(body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('templates/omnichannel')
  async getOmnichannelTemplates(@Request() req: any) {
    const tenantId = req.user.tenantId;
    const [waTemplates, emailSettings, tenant] = await Promise.all([
      this.whatsappTemplateService.getTemplates(tenantId),
      this.prisma.tenantEmailSettings.findUnique({
        where: { tenantId },
        select: { templateOverrides: true },
      }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { communicationConfig: true },
      }),
    ]);
    const commConfig = (tenant?.communicationConfig as any) || {};
    return {
      whatsapp: waTemplates,
      emailOverrides:
        (emailSettings?.templateOverrides as Record<string, any>) || {},
      pushOverrides: commConfig.pushTemplateOverrides || {},
      pwaOverrides: commConfig.pwaTemplateOverrides || {},
      unifiedOverrides: commConfig.unifiedTemplateOverrides || {},
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('templates/omnichannel/:eventId')
  async saveOmnichannelTemplate(
    @Request() req: any,
    @Param('eventId') eventId: string,
    @Body()
    body: {
      unifiedMode?: boolean;
      unifiedBody?: string;
      whatsappBody?: string;
      emailSubject?: string;
      emailBody?: string;
      pushTitle?: string;
      pushBody?: string;
      pwaBanner?: string;
    },
  ) {
    const tenantId = req.user.tenantId;
    const effectiveWaBody =
      body.whatsappBody !== undefined ? body.whatsappBody : body.unifiedBody;
    const effectiveEmailBody =
      body.emailBody !== undefined ? body.emailBody : body.unifiedBody;
    const effectivePushBody =
      body.pushBody !== undefined ? body.pushBody : body.unifiedBody;

    if (effectiveWaBody !== undefined) {
      await this.whatsappTemplateService.upsertTemplate(tenantId, {
        key: eventId,
        name: eventId,
        content: effectiveWaBody,
        isActive: true,
      });
    }

    if (body.emailSubject !== undefined || effectiveEmailBody !== undefined) {
      const existing = await this.prisma.tenantEmailSettings.findUnique({
        where: { tenantId },
      });
      const prevOverrides =
        (existing?.templateOverrides as Record<string, any>) || {};
      const nextOverrides = {
        ...prevOverrides,
        [eventId]: {
          ...(prevOverrides[eventId] || {}),
          ...(body.emailSubject !== undefined
            ? { subject: body.emailSubject }
            : {}),
          ...(effectiveEmailBody !== undefined
            ? { customBody: effectiveEmailBody, customNote: effectiveEmailBody }
            : {}),
        },
      };
      await this.prisma.tenantEmailSettings.upsert({
        where: { tenantId },
        update: { templateOverrides: nextOverrides },
        create: {
          tenantId,
          displayName: 'Qmova Workspace',
          replyToEmail:
            process.env.SES_DEFAULT_FROM_EMAIL || 'yqbuddysa@gmail.com',
          templateOverrides: nextOverrides,
        },
      });
    }

    if (
      body.pushTitle !== undefined ||
      effectivePushBody !== undefined ||
      body.pwaBanner !== undefined ||
      body.unifiedMode !== undefined ||
      body.unifiedBody !== undefined
    ) {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { communicationConfig: true },
      });
      const existingConfig = (tenant?.communicationConfig as any) || {};
      const prevPush = existingConfig.pushTemplateOverrides?.[eventId] || {};
      const prevPwa = existingConfig.pwaTemplateOverrides?.[eventId] || {};
      const prevUnified =
        existingConfig.unifiedTemplateOverrides?.[eventId] || {};
      const nextConfig = {
        ...existingConfig,
        pushTemplateOverrides: {
          ...(existingConfig.pushTemplateOverrides || {}),
          [eventId]: {
            ...prevPush,
            ...(body.pushTitle !== undefined ? { title: body.pushTitle } : {}),
            ...(effectivePushBody !== undefined
              ? { body: effectivePushBody }
              : {}),
          },
        },
        pwaTemplateOverrides: {
          ...(existingConfig.pwaTemplateOverrides || {}),
          [eventId]: {
            ...prevPwa,
            ...(body.pwaBanner !== undefined ? { banner: body.pwaBanner } : {}),
          },
        },
        unifiedTemplateOverrides: {
          ...(existingConfig.unifiedTemplateOverrides || {}),
          [eventId]: {
            ...prevUnified,
            ...(body.unifiedMode !== undefined
              ? { unifiedMode: body.unifiedMode }
              : {}),
            ...(body.unifiedBody !== undefined
              ? { unifiedBody: body.unifiedBody }
              : {}),
          },
        },
      };
      await this.prisma.tenant.update({
        where: { id: tenantId },
        data: { communicationConfig: nextConfig },
      });
    }

    return { success: true };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Delete('templates/omnichannel/:eventId')
  async resetOmnichannelTemplate(
    @Request() req: any,
    @Param('eventId') eventId: string,
  ) {
    const tenantId = req.user.tenantId;
    await this.whatsappTemplateService
      .deleteTemplate(tenantId, eventId)
      .catch(() => null);

    const existingEmail = await this.prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });
    if (existingEmail?.templateOverrides) {
      const nextEmail = {
        ...(existingEmail.templateOverrides as Record<string, any>),
      };
      delete nextEmail[eventId];
      await this.prisma.tenantEmailSettings.update({
        where: { tenantId },
        data: { templateOverrides: nextEmail },
      });
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { communicationConfig: true },
    });
    const cfg = (tenant?.communicationConfig as any) || {};
    const nextCfg = { ...cfg };
    for (const mapKey of [
      'pushTemplateOverrides',
      'pwaTemplateOverrides',
      'unifiedTemplateOverrides',
    ]) {
      if (nextCfg[mapKey] && typeof nextCfg[mapKey] === 'object') {
        const copy = { ...nextCfg[mapKey] };
        delete copy[eventId];
        nextCfg[mapKey] = copy;
      }
    }
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { communicationConfig: nextCfg },
    });
    return { success: true };
  }

  // =========================================================================
  // CENTRALIZED COMMUNICATION MATRIX & 3-LAYER WATERFALL RULES
  // =========================================================================

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('matrix')
  async getCommunicationMatrix(@Request() req: any) {
    const tenantId = req.user.tenantId;
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { communicationConfig: true },
    });
    const config = (tenant?.communicationConfig as any) || {};

    return {
      channelsEnabled: config.channelsEnabled || {
        liveSocket: true,
        webPush: true,
        email: true,
        whatsapp: true,
        sms: false,
      },
      waterfallRules: config.waterfallRules || {
        skipWhatsAppIfTabActive: true,
        tabHeartbeatThresholdSeconds: 30,
        maxWhatsAppPerVisit: 2,
        dailySpendCapUsd: 10.0,
      },
      quietHours: config.quietHours || {
        enabled: false,
        startLocalTime: '20:00',
        endLocalTime: '07:30',
        allowUrgentTurnCallsDuringQuietHours: true,
      },
      eventOverrides: config.eventOverrides || {},
      autoSendInvoice: config.autoSendInvoice !== false,
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('matrix')
  async saveCommunicationMatrix(@Request() req: any, @Body() body: any) {
    const tenantId = req.user.tenantId;
    const existing = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { communicationConfig: true },
    });
    const current = (existing?.communicationConfig as any) || {};
    // only the matrix sections; other communicationConfig keys are not writable here
    const allowed = [
      'channelsEnabled',
      'waterfallRules',
      'quietHours',
      'eventOverrides',
    ] as const;
    const patch: Record<string, unknown> = {};
    for (const key of allowed) {
      const value = body?.[key];
      if (value === undefined) continue;
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new BadRequestException(`${key} must be an object`);
      }
      patch[key] = value;
    }
    if (typeof body?.autoSendInvoice === 'boolean') {
      patch.autoSendInvoice = body.autoSendInvoice;
    }
    const merged = {
      ...current,
      ...patch,
    };
    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        communicationConfig: merged,
      },
      select: { id: true, communicationConfig: true },
    });
    return { success: true, communicationConfig: updated.communicationConfig };
  }

  // =========================================================================
  // OMNICHANNEL AUDIT LOGS & DELIVERY INTELLIGENCE
  // =========================================================================

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('audit-logs')
  async getAuditLogs(@Request() req: any, @Query() query: any) {
    const tenantId = req.user.tenantId;
    const take = Math.min(Number(query.limit) || 50, 100);
    const skip = Number(query.skip) || 0;

    const [logs, total, totalCostResult] = await Promise.all([
      this.prisma.notificationLog.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.notificationLog.count({
        where: { tenantId },
      }),
      this.prisma.notificationLog.aggregate({
        where: { tenantId },
        _sum: { estimatedCostUsd: true },
      }),
    ]);

    const channelCounts = await this.prisma.notificationLog.groupBy({
      by: ['channel'],
      where: { tenantId },
      _count: { id: true },
      _sum: { estimatedCostUsd: true },
    });

    return {
      logs,
      total,
      totalCostUsd: totalCostResult._sum.estimatedCostUsd || 0,
      breakdown: channelCounts.map((c) => ({
        channel: c.channel,
        count: c._count.id,
        costUsd: c._sum.estimatedCostUsd || 0,
      })),
    };
  }
}
