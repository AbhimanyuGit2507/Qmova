import { WHATSAPP_PER_VISIT } from '@yq/shared';
import { scopeWhere } from '../membership/branch-scope.util';
import {
  Controller,
  Delete,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
  Param,
  Put,
  Inject,
  Query,
  BadRequestException,
} from '@nestjs/common';
import type { EmailProvider } from './interfaces/email.provider';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import {
  CommunicationLogService,
  CommunicationChannel,
  CommunicationStatus,
} from './logging/communication-log.service';
import { createBrandEmailLayout, emailText } from '../email/email-layout';
import { escapeHtml } from '../email/templates/email-base.template';
import { brandOf, loadTenantLook, tenantLook } from '../email/tenant-look';
import { MessageWordingService } from './message-wording.service';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role, type TenantEmailSettings } from '@prisma/client';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { PrismaService } from '../prisma/prisma.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import {
  encryptSmtpConfig,
  decryptSmtpConfig,
} from '../email/email-crypto.util';
import { CheckedBody } from '../common/checked-body';
import {
  CommunicationMatrixDto,
  OwnDomainDto,
  OwnEmailDto,
  TestWhatsappDto,
} from './dto/communication-body.dto';
import {
  TestEmailDto,
  MailServerDto,
  OwnMessageDto,
  UpdateEmailSettingsDto,
} from './dto/communication.dto';

/** Why a test email did not go out, in words an owner can act on. */
function emailProblem(error?: string): string {
  if (error === 'EMAIL_SUPPRESSED')
    return 'Mail to this address bounced before, so we no longer send to it. Try another address.';
  if (error === 'TENANT_EMAIL_PAUSED')
    return 'Your emails are switched off. Switch them on and save first.';
  if (error?.startsWith('TENANT_CIRCUIT_BROKEN'))
    return 'Too many of your emails bounced today, so sending has stopped until tomorrow.';
  if (error === 'SES_NOT_CONFIGURED')
    return 'Email is not set up on Qmova yet. Please contact Qmova support.';
  return error || 'The email was not sent. Try again in a minute.';
}

@Controller('communication')
export class CommunicationController {
  constructor(
    @Inject('EmailProvider') private readonly emailProvider: EmailProvider,
    private readonly whatsappService: WhatsappService,
    private readonly communicationLogService: CommunicationLogService,
    private readonly wording: MessageWordingService,
    private readonly prisma: PrismaService,
    private readonly multiTenantEmailService: MultiTenantEmailService,
  ) {}

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('test-email')
  async testEmail(@Request() req: any, @Body() body: TestEmailDto) {
    const tenantId: string = req.user.tenantId;
    const look = await loadTenantLook(this.prisma, tenantId);
    const subject = `Test email from ${look.name}`;
    const replies = look.replyTo
      ? `If a customer replies, it goes to ${look.replyTo}.`
      : 'You have not set an address for replies yet, so replies do not reach you.';
    const result = await this.multiTenantEmailService.sendEmail({
      tenantId,
      to: body.to,
      subject,
      html: createBrandEmailLayout({
        title: subject,
        brand: brandOf(look),
        reason: 'You sent this to yourself from Settings, Email.',
        content: emailText(
          'Your emails work',
          `This is how your emails look to customers. ${escapeHtml(replies)}`,
        ),
      }),
      text: `Your emails work. ${replies}`,
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'test',
      recipient: body.to,
      subject,
      body: 'Test email',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: result.provider || 'email',
      providerId: result.messageId,
      errorMessage: result.error,
      tenantId,
    });

    return {
      success: result.success,
      error: result.success ? undefined : emailProblem(result.error),
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @Get('email/connection')
  async testEmailConnection() {
    const connected = await this.emailProvider.testConnection();
    return { connected };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @Post('test-whatsapp')
  async testWhatsApp(
    @Request() req: any,
    @CheckedBody(TestWhatsappDto) body: TestWhatsappDto,
  ) {
    const message =
      body.message || 'This is a test message. WhatsApp is set up correctly.';
    const result = await this.whatsappService.sendToTenant(
      req.user.tenantId,
      body.phone,
      message,
      { kind: 'test' },
    );

    await this.communicationLogService.log({
      channel: CommunicationChannel.WHATSAPP,
      type: 'test',
      recipient: body.phone,
      body: message,
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: result.provider.toLowerCase(),
      providerId: result.providerId,
      errorMessage: result.reason || result.error,
      tenantId: req.user.tenantId,
    });

    return { success: result.success, error: result.reason || result.error };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @Get('logs')
  getLogs(@Request() req: any, @Query() params: any) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 50;
    return this.communicationLogService.getLogs(req.user.tenantId, page, limit);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @Get('logs/failed')
  getFailedLogs(@Request() req: any) {
    return this.communicationLogService.getFailedLogs(req.user.tenantId);
  }

  // =========================================================================
  // MULTI-TENANT EMAIL SETTINGS & SES DOMAIN VERIFICATION
  // =========================================================================

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('settings-integrations', 'settings-templates')
  @Get('email/settings')
  async getEmailSettings(@Request() req: any) {
    const tenantId = req.user.tenantId;
    const [settings, tenant] = await Promise.all([
      this.prisma.tenantEmailSettings.findUnique({ where: { tenantId } }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { name: true, branding: true, supportEmail: true },
      }),
    ]);
    return this.emailSettingsView(settings, tenant);
  }

  /** The mail server password never leaves the server. */
  private emailSettingsView(
    settings: TenantEmailSettings | null,
    tenant: {
      name: string;
      branding: unknown;
      supportEmail: string | null;
    } | null,
  ) {
    const saved = settings?.smtpConfigEncrypted
      ? decryptSmtpConfig(settings.smtpConfigEncrypted)
      : null;
    // What is used while the business leaves its own fields empty.
    const fallback = tenantLook(null, tenant);
    return {
      senderMode: settings?.senderMode ?? 'DEFAULT',
      displayName: settings?.displayName ?? '',
      replyToEmail: settings ? (tenantLook(settings, null).replyTo ?? '') : '',
      customDomain: settings?.customDomain ?? null,
      customFromEmail: settings?.customFromEmail ?? null,
      sesVerificationStatus: settings?.sesVerificationStatus ?? 'NOT_STARTED',
      dnsRecords: settings?.dnsRecords ?? [],
      brandColor: settings?.brandColor ?? null,
      logoUrl: settings?.logoUrl ?? null,
      footerAddress: settings?.footerAddress ?? '',
      isEmailPaused: settings?.isEmailPaused ?? false,
      bounceRate24h: Number(settings?.bounceRate24h ?? 0),
      hasSmtpConfig: Boolean(saved),
      mailServer: saved && {
        host: saved.host,
        port: saved.port,
        user: saved.user,
        secure: Boolean(saved.secure),
        from: saved.from,
      },
      fallback: {
        name: fallback.name,
        color: fallback.color,
        logoUrl: fallback.logoUrl,
        replyTo: fallback.replyTo,
      },
      platformSender: this.multiTenantEmailService.platformSender,
      ownSenderAvailable: this.multiTenantEmailService.ownSenderAvailable(),
      ownDomainAvailable: this.multiTenantEmailService.ownDomainAvailable(),
      /** Why the last email could not come from their own address. */
      ownSenderError: settings?.ownSenderError ?? null,
      ownSenderErrorAt: settings?.ownSenderErrorAt ?? null,
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('email/settings')
  async updateEmailSettings(
    @Request() req: any,
    @Body() body: UpdateEmailSettingsDto,
  ) {
    const tenantId: string = req.user.tenantId;
    const { mailServer, ...fields } = body;
    const existing = await this.prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });

    let smtpConfigEncrypted: string | undefined;
    if (mailServer) {
      const saved = existing?.smtpConfigEncrypted
        ? decryptSmtpConfig(existing.smtpConfigEncrypted)
        : null;
      // A saved password only goes to the server it was saved for.
      const sameServer =
        saved?.host === mailServer.host && saved?.user === mailServer.user;
      const pass = mailServer.pass || (sameServer ? saved?.pass : '');
      if (!pass) {
        throw new BadRequestException(
          'Type the password for this mail server.',
        );
      }
      smtpConfigEncrypted = encryptSmtpConfig({
        ...mailServer,
        pass,
        from: mailServer.from || mailServer.user,
      });
    }
    if (
      fields.senderMode === 'CUSTOM_SMTP' &&
      !smtpConfigEncrypted &&
      !existing?.smtpConfigEncrypted
    ) {
      throw new BadRequestException('Fill in your mail server first.');
    }

    if (fields.customFromEmail !== undefined) {
      // Any other address would send in someone else's name.
      const domain = existing?.customDomain;
      if (
        fields.customFromEmail &&
        (!domain || !fields.customFromEmail.endsWith(`@${domain}`))
      ) {
        throw new BadRequestException(
          `The address must end in @${domain || 'your own domain'}.`,
        );
      }
    }

    const data = {
      ...fields,
      ...(smtpConfigEncrypted ? { smtpConfigEncrypted } : {}),
    };
    await this.prisma.tenantEmailSettings.upsert({
      where: { tenantId },
      update: data,
      create: {
        ...data,
        tenantId,
        displayName: data.displayName ?? '',
        replyToEmail: data.replyToEmail ?? '',
      },
    });
    return this.getEmailSettings(req);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('email/domain/verify')
  async verifyCustomDomain(
    @Request() req: any,
    @CheckedBody(OwnDomainDto) body: OwnDomainDto,
  ) {
    const tenantId = req.user.tenantId;
    return this.multiTenantEmailService.configureCustomDomain(
      tenantId,
      body.domain,
    );
  }

  /** Back to our address, for an own domain and for an own address. */
  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Delete('email/domain')
  async forgetOwnSender(@Request() req: any) {
    return this.multiTenantEmailService.forgetOwnSender(req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('email/identity/verify')
  async verifyCustomEmail(
    @Request() req: any,
    @CheckedBody(OwnEmailDto) body: OwnEmailDto,
  ) {
    const tenantId = req.user.tenantId;
    if (!body.email?.trim()) {
      throw new BadRequestException('Enter an email address.');
    }
    return this.multiTenantEmailService.verifyCustomEmailIdentity(
      tenantId,
      body.email,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('email/verify-status')
  async refreshEmailVerificationStatus(@Request() req: any) {
    const tenantId = req.user.tenantId;
    return this.multiTenantEmailService.refreshSesVerificationStatus(tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('email/smtp/test')
  async testSmtpConnection(@Request() req: any, @Body() body: MailServerDto) {
    let pass = body.pass;
    if (!pass) {
      const row = await this.prisma.tenantEmailSettings.findUnique({
        where: { tenantId: req.user.tenantId },
        select: { smtpConfigEncrypted: true },
      });
      const saved = row?.smtpConfigEncrypted
        ? decryptSmtpConfig(row.smtpConfigEncrypted)
        : null;
      if (saved?.host === body.host && saved?.user === body.user) {
        pass = saved.pass;
      }
    }
    if (!pass) throw new BadRequestException('Type the password first.');
    return this.multiTenantEmailService.testSmtpConnection({ ...body, pass });
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('settings-integrations', 'settings-templates')
  @Get('messages')
  getOwnMessages(@Request() req: any) {
    return this.wording.all(req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Put('messages/:event')
  async saveOwnMessage(
    @Request() req: any,
    @Param('event') event: string,
    @Body() body: OwnMessageDto,
  ) {
    await this.wording.save(req.user.tenantId, event, body);
    return { success: true };
  }

  // =========================================================================
  // CENTRALIZED COMMUNICATION MATRIX & 3-LAYER WATERFALL RULES
  // =========================================================================

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission(
    'settings-integrations',
    'settings-templates',
    'settings-operations',
    'journeys',
  )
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
        webPush: true,
        email: true,
        whatsapp: true,
        sms: false,
      },
      waterfallRules: config.waterfallRules || {
        skipWhatsAppIfTabActive: true,
        onlyUrgentWhatsApp: false,
        maxWhatsAppPerVisit: WHATSAPP_PER_VISIT,
      },
      quietHours: config.quietHours || {
        enabled: false,
        startLocalTime: '20:00',
        endLocalTime: '07:30',
      },
      eventOverrides: config.eventOverrides || {},
      autoSendInvoice: config.autoSendInvoice !== false,
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('matrix')
  async saveCommunicationMatrix(
    @Request() req: any,
    @CheckedBody(CommunicationMatrixDto) body: CommunicationMatrixDto,
  ) {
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
  @RequirePagePermission('settings-integrations', 'settings-templates')
  @Get('audit-logs')
  async getAuditLogs(@Request() req: any, @Query() query: any) {
    const tenantId = req.user.tenantId;
    const take = Math.min(Number(query.limit) || 50, 100);
    const skip = Math.max(Number(query.skip) || 0, 0);
    const where = {
      tenantId,
      ...(query.channel
        ? { channel: { startsWith: String(query.channel) } }
        : {}),
      ...(query.failed === 'true' ? { status: 'FAILED' } : {}),
    };

    const [logs, total, recent] = await Promise.all([
      this.prisma.notificationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.notificationLog.count({ where }),
      this.prisma.notificationLog.groupBy({
        by: ['channel', 'status'],
        where: {
          tenantId,
          createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) },
        },
        _count: { id: true },
      }),
    ]);
    // Names only for visits this person may open themselves.
    const visits = await this.prisma.visit.findMany({
      where: scopeWhere(req.user, {
        tenantId,
        id: { in: logs.flatMap((l) => l.ticketId ?? []) },
      }),
      select: { id: true, displayId: true, customer: true },
    });
    const visitOf = new Map(visits.map((v) => [v.id, v]));

    return {
      total,
      recent: recent.map((r) => ({
        channel: r.channel,
        status: r.status,
        count: r._count.id,
      })),
      logs: logs.map((l) => {
        const visit = visitOf.get(l.ticketId ?? '');
        return {
          id: l.id,
          eventType: l.eventType,
          channel: l.channel,
          status: l.status,
          createdAt: l.createdAt,
          visitId: visit?.id,
          ticket: visit?.displayId,
          customerName: visit?.customer?.name,
        };
      }),
    };
  }
}
