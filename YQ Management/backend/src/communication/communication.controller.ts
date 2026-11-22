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
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('test-email')
  async testEmail(@Request() req: any, @Body() body: TestEmailDto) {
    const htmlContent = createBrandEmailLayout({
      title: 'Email Channel Verification',
      preheader: 'Verification of mail delivery service.',
      content: `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Communication Service Active</h2>
      <p style="color: #4b5563; line-height: 1.6;">This verification message confirms that your tenant email relay is operating normally and relaying messages without error.</p>`,
    });

    const result = await this.emailProvider.send({
      to: body.to,
      subject: body.subject || 'Qmova System Verification Notice',
      htmlContent,
      textContent:
        'Qmova System Verification Notice: Your email service is operating normally.',
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'test',
      recipient: body.to,
      subject: body.subject || 'Qmova Test Email',
      body: 'Test Email - This is a test email from Qmova.',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'brevo',
      providerId: result.providerId,
      errorMessage: result.error,
      tenantId: req.user.tenantId,
    });

    return { success: result.success, error: result.error };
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

    return (
      settings || {
        tenantId,
        senderMode: 'DEFAULT',
        displayName: tenant?.name || 'Clinic',
        replyToEmail: tenant?.supportEmail || 'support@qmova.com',
        customDomain: null,
        customFromEmail: null,
        sesVerificationStatus: 'NOT_STARTED',
        dnsRecords: [],
        isEmailPaused: false,
        bounceRate24h: 0,
      }
    );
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
    } = body;

    const upserted = await this.prisma.tenantEmailSettings.upsert({
      where: { tenantId },
      update: {
        ...(senderMode && { senderMode }),
        ...(displayName && { displayName }),
        ...(replyToEmail && { replyToEmail }),
        ...(customDomain !== undefined && { customDomain }),
        ...(customFromEmail !== undefined && { customFromEmail }),
        ...(brandColor && { brandColor }),
        ...(accentColor && { accentColor }),
      },
      create: {
        tenantId,
        senderMode: senderMode || 'DEFAULT',
        displayName: displayName || 'Clinic',
        replyToEmail: replyToEmail || 'support@qmova.com',
        customDomain: customDomain || null,
        customFromEmail: customFromEmail || null,
        brandColor: brandColor || '#4E8C3E',
        accentColor: accentColor || '#D16838',
      },
    });

    return upserted;
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('email/domain/verify')
  async verifyCustomDomain(@Request() req: any, @Body() body: { domain: string }) {
    const tenantId = req.user.tenantId;
    return this.multiTenantEmailService.configureCustomDomain(tenantId, body.domain);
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
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('matrix')
  async saveCommunicationMatrix(@Request() req: any, @Body() body: any) {
    const tenantId = req.user.tenantId;
    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        communicationConfig: body,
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
      breakdown: channelCounts.map(c => ({
        channel: c.channel,
        count: c._count.id,
        costUsd: c._sum.estimatedCostUsd || 0,
      })),
    };
  }
}
