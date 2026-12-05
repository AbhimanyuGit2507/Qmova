import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Query,
  Headers,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UnauthorizedException,
  UseGuards,
  Req,
} from '@nestjs/common';
import { verifySnsMessage, isTrustedSnsUrl } from './sns-verify.util';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import {
  RequirePermissions,
  PermissionsGuard,
} from '../permissions/permissions.guard';
import { Permission } from '../permissions/permissions.enum';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { WebPushService } from './web-push.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import { NotificationOrchestratorService } from './notification-orchestrator.service';
import { EmailTemplateEngineService } from '../email/templates/email-template-engine.service';
import { PrismaService } from '../prisma/prisma.service';
import { encryptSmtpConfig } from '../email/email-crypto.util';

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly webPushService: WebPushService,
    private readonly emailService: MultiTenantEmailService,
    private readonly templateEngine: EmailTemplateEngineService,
    private readonly orchestrator: NotificationOrchestratorService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('vapid-public-key')
  getVapidPublicKey() {
    return {
      publicKey: this.webPushService.getVapidPublicKey(),
    };
  }

  @Post('push-subscription')
  async subscribe(
    @Body()
    body: {
      tenantId: string;
      ticketId?: string;
      customerPhone?: string;
      subscription: {
        endpoint: string;
        keys: { p256dh: string; auth: string };
      };
    },
    @Headers('user-agent') userAgent?: string,
  ) {
    const record = await this.webPushService.saveSubscription(
      body.tenantId,
      body.subscription,
      body.ticketId,
      body.customerPhone,
      userAgent,
    );
    return { success: true, subscriptionId: record.id };
  }

  @Delete('push-subscription')
  async unsubscribe(@Body() body: { endpoint: string }) {
    await this.webPushService.removeSubscription(body.endpoint);
    return { success: true };
  }

  @Post('presence')
  @HttpCode(HttpStatus.OK)
  async updatePresence(@Body() body: { ticketId: string }) {
    if (body.ticketId) {
      await this.orchestrator.updateTicketPresence(body.ticketId);
    }
    return { success: true };
  }

  /**
   * SES bounce/complaint feed via SNS.
   *
   * SECURITY: previously unauthenticated — anyone could suppress any email
   * address. Now only signed SNS envelopes (optionally restricted to
   * SES_SNS_TOPIC_ARNS) are accepted. SNS posts as text/plain, so the body
   * may arrive as a string (see main.ts).
   */
  @Post('webhooks/ses-sns')
  @HttpCode(HttpStatus.OK)
  async handleSesSnsWebhook(@Body() rawPayload: any) {
    let envelope: any = rawPayload;
    if (typeof rawPayload === 'string') {
      try {
        envelope = JSON.parse(rawPayload);
      } catch {
        throw new BadRequestException('Invalid SNS payload');
      }
    }

    const allowedTopics = (process.env.SES_SNS_TOPIC_ARNS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    let valid = false;
    try {
      valid = await verifySnsMessage(envelope, allowedTopics);
    } catch {
      valid = false;
    }
    if (!valid) {
      throw new UnauthorizedException('Invalid SNS signature');
    }

    if (envelope.Type === 'SubscriptionConfirmation') {
      if (isTrustedSnsUrl(envelope.SubscribeURL)) {
        await fetch(envelope.SubscribeURL).catch(() => undefined);
      }
      return { received: true, confirmed: true };
    }

    if (envelope.Type === 'Notification') {
      let message: any;
      try {
        message = JSON.parse(envelope.Message);
      } catch {
        return { received: true };
      }
      await this.emailService.handleSnsNotification(message);
    }
    return { received: true };
  }

  // =========================================================================
  // TENANT EMAIL CONFIGURATION & BRANDING CUSTOMIZATION
  // =========================================================================

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('email/settings')
  async getEmailSettings(@Req() req: any, @Query('tenantId') queryTenantId?: string) {
    const tenantId = req.user?.tenantId || queryTenantId;
    if (!tenantId) {
      throw new BadRequestException('tenantId is required');
    }

    const [settings, tenant] = await Promise.all([
      this.prisma.tenantEmailSettings.findUnique({
        where: { tenantId },
      }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { name: true, branding: true, supportEmail: true },
      }),
    ]);

    const tenantBranding = (tenant?.branding as Record<string, any>) || {};
    const safeSettings = settings
      ? (() => {
          const { smtpConfigEncrypted, ...rest } = settings as any;
          return { ...rest, hasSmtpConfig: Boolean(smtpConfigEncrypted) };
        })()
      : null;

    return {
      success: true,
      settings: safeSettings || {
        tenantId,
        senderMode: 'DEFAULT',
        displayName: tenant?.name || 'Qmova Service',
        replyToEmail:
          tenant?.supportEmail ||
          process.env.SES_DEFAULT_FROM_EMAIL ||
          'yqbuddysa@gmail.com',
        customDomain: null,
        customFromEmail: null,
        sesVerificationStatus: 'NOT_STARTED',
        dnsRecords: [],
        hasSmtpConfig: false,
        brandColor: tenantBranding.primaryColor || '#4E8C3E',
        accentColor: tenantBranding.accentColor || '#D16838',
        logoUrl: tenantBranding.logoUrl || null,
        footerAddress: tenantBranding.address || null,
        googleReviewUrl: null,
        templateOverrides: {},
        isEmailPaused: false,
        bounceRate24h: 0,
      },
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Patch('email/settings')
  async updateEmailSettings(
    @Req() req: any,
    @Body()
    body: {
      tenantId?: string;
      displayName?: string;
      replyToEmail?: string;
      brandColor?: string;
      accentColor?: string;
      logoUrl?: string;
      footerAddress?: string;
      googleReviewUrl?: string;
      senderMode?: 'DEFAULT' | 'CUSTOM_DOMAIN' | 'CUSTOM_EMAIL' | 'CUSTOM_SMTP';
      customDomain?: string;
      customFromEmail?: string;
      templateOverrides?: Record<string, any>;
      isEmailPaused?: boolean;
      smtpConfig?: {
        host: string;
        port: number;
        user: string;
        pass: string;
        secure?: boolean;
        from?: string;
      };
    },
  ) {
    const tenantId = req.user?.tenantId || body.tenantId;
    if (!tenantId) {
      throw new BadRequestException('tenantId is required');
    }

    const updateData: any = {};
    if (body.displayName !== undefined)
      updateData.displayName = body.displayName;
    if (body.replyToEmail !== undefined)
      updateData.replyToEmail = body.replyToEmail;
    if (body.brandColor !== undefined) updateData.brandColor = body.brandColor;
    if (body.accentColor !== undefined)
      updateData.accentColor = body.accentColor;
    if (body.logoUrl !== undefined) updateData.logoUrl = body.logoUrl;
    if (body.footerAddress !== undefined)
      updateData.footerAddress = body.footerAddress;
    if (body.googleReviewUrl !== undefined)
      updateData.googleReviewUrl = body.googleReviewUrl;
    if (body.senderMode !== undefined) updateData.senderMode = body.senderMode;
    if (body.customDomain !== undefined)
      updateData.customDomain = body.customDomain;
    if (body.customFromEmail !== undefined)
      updateData.customFromEmail = body.customFromEmail;
    if (body.templateOverrides !== undefined)
      updateData.templateOverrides = body.templateOverrides;
    if (body.isEmailPaused !== undefined)
      updateData.isEmailPaused = body.isEmailPaused;

    if (body.smtpConfig) {
      updateData.smtpConfigEncrypted = encryptSmtpConfig(body.smtpConfig);
    }

    const updated = await this.prisma.tenantEmailSettings.upsert({
      where: { tenantId },
      update: updateData,
      create: {
        tenantId,
        displayName: body.displayName || 'Qmova Service',
        replyToEmail:
          body.replyToEmail ||
          process.env.SES_DEFAULT_FROM_EMAIL ||
          'yqbuddysa@gmail.com',
        brandColor: body.brandColor || '#4E8C3E',
        accentColor: body.accentColor || '#D16838',
        logoUrl: body.logoUrl || null,
        footerAddress: body.footerAddress || null,
        googleReviewUrl: body.googleReviewUrl || null,
        senderMode: body.senderMode || 'DEFAULT',
        customDomain: body.customDomain || null,
        customFromEmail: body.customFromEmail || null,
        templateOverrides: body.templateOverrides || {},
        smtpConfigEncrypted: body.smtpConfig
          ? encryptSmtpConfig(body.smtpConfig)
          : null,
      },
    });

    const { smtpConfigEncrypted, ...safeUpdated } = updated as any;
    return {
      success: true,
      settings: {
        ...safeUpdated,
        hasSmtpConfig: Boolean(smtpConfigEncrypted),
      },
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('email/domain/verify')
  async verifyCustomDomain(@Req() req: any, @Body() body: { tenantId?: string; domain: string }) {
    const tenantId = req.user?.tenantId || body.tenantId;
    if (!tenantId || !body.domain) {
      throw new BadRequestException('tenantId and domain are required');
    }

    const result = await this.emailService.configureCustomDomain(
      tenantId,
      body.domain.trim().toLowerCase(),
    );

    return result;
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @RequirePermissions(Permission.SETTINGS_WRITE)
  @Post('email/test')
  async sendTestEmail(
    @Req() req: any,
    @Body()
    body: {
      tenantId?: string;
      to: string;
      templateType:
        | 'APPOINTMENT_BOOKED'
        | 'TICKET_INTAKE'
        | 'APPOINTMENT_REMINDER_24H'
        | 'VISIT_COMPLETED_REVIEW'
        | 'SCHEDULE_DELAY';
    },
  ) {
    const tenantId: string = req.user?.tenantId || body.tenantId || '';
    if (!tenantId || !body.to || !body.templateType) {
      throw new BadRequestException(
        'tenantId, to, and templateType are required',
      );
    }

    let compiled;
    const now = new Date();

    switch (body.templateType) {
      case 'APPOINTMENT_BOOKED':
        compiled = await this.templateEngine.compileAppointmentConfirmation(
          tenantId,
          {
            appointmentId: `demo-apt-${Date.now()}`,
            customerName: 'Kagiso Ndlovu',
            serviceName: 'GP / Family Doctor Consultation',
            staffName: 'Dr. George S. Makambeni',
            locationName: 'Macheni Health Centre — Soshanguve Block H',
            locationAddress:
              'No. 26, Block H, Commissioner Street, Soshanguve, Pretoria, 0152',
            googleMapsUrl: 'https://maps.google.com/?q=Soshanguve+Block+H',
            scheduledStart: new Date(now.getTime() + 86400000),
            scheduledEnd: new Date(now.getTime() + 86400000 + 1800000),
            priceFormatted: 'R450.00',
            bookingRef: 'MHC-88219',
            manageBookingUrl:
              'https://macheni.qmova.yqbuddy.com/manage-booking/demo',
            rescheduleUrl: 'https://macheni.qmova.yqbuddy.com/reschedule/demo',
          },
        );
        break;

      case 'TICKET_INTAKE':
        compiled = await this.templateEngine.compileTicketIntake(
          tenantId,
          {
            ticketId: `demo-tkt-${Date.now()}`,
            displayId: 'MED-042',
            customerName: 'Thabo Mokoena',
            serviceName: 'Company Medicals (Occupational Health)',
            locationName: 'Macheni Health Centre — Soshanguve Block H',
            queuePosition: 3,
            estimatedWaitMinutes: 18,
            trackingUrl: 'https://macheni.qmova.yqbuddy.com/ticket/MED-042',
            serviceDeskName: 'Screening Station 2',
            journeyStages: [
              { name: 'Check-In', isCurrent: false, isCompleted: true },
              { name: 'Vitals & Hearing', isCurrent: true, isCompleted: false },
              { name: 'Doctor Sign-Off', isCurrent: false, isCompleted: false },
              {
                name: 'Certificate Ready',
                isCurrent: false,
                isCompleted: false,
              },
            ],
          },
        );
        break;

      case 'APPOINTMENT_REMINDER_24H':
        compiled = await this.templateEngine.compileAppointmentReminder(
          tenantId,
          {
            appointmentId: `demo-rem-${Date.now()}`,
            customerName: 'Lerato Khumalo',
            serviceName: '2D / 4D Ultrasound Scan',
            staffName: 'Dr. G.S. Makambeni',
            locationName: 'Macheni Health Centre — Soshanguve Block H',
            locationAddress:
              'No. 26, Block H, Commissioner Street, Soshanguve, Pretoria, 0152',
            scheduledStart: new Date(now.getTime() + 86400000),
            scheduledEnd: new Date(now.getTime() + 86400000 + 1500000),
            hoursUntil: 24,
            confirmUrl: 'https://macheni.qmova.yqbuddy.com/confirm/demo',
            rescheduleUrl: 'https://macheni.qmova.yqbuddy.com/reschedule/demo',
            checkInInstructions:
              'Please drink 500ml of water 1 hour prior to scan and arrive 10 min early.',
          },
        );
        break;

      case 'VISIT_COMPLETED_REVIEW':
        compiled = await this.templateEngine.compileVisitFeedback(
          tenantId,
          {
            ticketId: `demo-fdb-${Date.now()}`,
            customerName: 'Sipho Zulu',
            serviceName: 'Specialist Doctors (Gynaecologist)',
            locationName: 'Macheni Health Centre — Soshanguve Block H',
            staffName: 'Dr. G.S. Makambeni',
            ratingBaseUrl: 'https://macheni.qmova.yqbuddy.com/feedback',
            visitDate: now,
            detailedFeedbackUrl:
              'https://macheni.qmova.yqbuddy.com/feedback/detailed',
          },
        );
        break;

      case 'SCHEDULE_DELAY':
        compiled = await this.templateEngine.compileScheduleDelay(
          tenantId,
          {
            ticketId: `demo-del-${Date.now()}`,
            displayId: 'GP-019',
            customerName: 'Bongani Sithole',
            serviceName: 'GP Consultation',
            staffName: 'Dr. G.S. Makambeni',
            originalTime: now,
            revisedEstimatedTime: new Date(now.getTime() + 25 * 60000),
            delayMinutes: 25,
            reason: 'Emergency triage patient intake',
            trackingUrl: 'https://macheni.qmova.yqbuddy.com/ticket/GP-019',
            rescheduleUrl: 'https://macheni.qmova.yqbuddy.com/reschedule/demo',
          },
        );
        break;

      default:
        throw new BadRequestException(
          `Unsupported templateType: ${body.templateType}`,
        );
    }

    const sendResult = await this.emailService.sendEmail({
      tenantId,
      to: body.to,
      subject: `[TEST] ${compiled.subject}`,
      html: compiled.html,
      text: compiled.text,
      icsContent: compiled.icsContent,
      calendarEvent: compiled.calendarEvent,
    });

    return {
      success: sendResult.success,
      messageId: sendResult.messageId,
      error: sendResult.error,
      provider: sendResult.provider,
      templateType: body.templateType,
      subject: compiled.subject,
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePermissions(Permission.SETTINGS_READ)
  @Get('email/preview')
  async previewEmailTemplate(
    @Req() req: any,
    @Query('tenantId') queryTenantId?: string,
    @Query('templateType')
    templateType:
      | 'APPOINTMENT_BOOKED'
      | 'TICKET_INTAKE'
      | 'APPOINTMENT_REMINDER_24H'
      | 'VISIT_COMPLETED_REVIEW'
      | 'SCHEDULE_DELAY' = 'APPOINTMENT_BOOKED',
  ) {
    const tenantId = req.user?.tenantId || queryTenantId;
    if (!tenantId || !templateType) {
      throw new BadRequestException(
        'tenantId and templateType query params are required',
      );
    }

    const now = new Date();
    let compiled;

    switch (templateType) {
      case 'APPOINTMENT_BOOKED':
        compiled = await this.templateEngine.compileAppointmentConfirmation(
          tenantId,
          {
            appointmentId: 'demo-preview',
            customerName: 'Kagiso Ndlovu',
            serviceName: 'GP / Family Doctor Consultation',
            staffName: 'Dr. George S. Makambeni',
            locationName: 'Macheni Health Centre — Soshanguve Block H',
            locationAddress:
              'No. 26, Block H, Commissioner Street, Soshanguve, Pretoria, 0152',
            googleMapsUrl: 'https://maps.google.com/?q=Soshanguve+Block+H',
            scheduledStart: new Date(now.getTime() + 86400000),
            scheduledEnd: new Date(now.getTime() + 86400000 + 1800000),
            priceFormatted: 'R450.00',
            bookingRef: 'MHC-88219',
            manageBookingUrl: '#',
            rescheduleUrl: '#',
          },
        );
        break;

      case 'TICKET_INTAKE':
        compiled = await this.templateEngine.compileTicketIntake(tenantId, {
          ticketId: 'demo-preview',
          displayId: 'MED-042',
          customerName: 'Thabo Mokoena',
          serviceName: 'Company Medicals (Occupational Health)',
          locationName: 'Macheni Health Centre — Soshanguve Block H',
          queuePosition: 3,
          estimatedWaitMinutes: 18,
          trackingUrl: 'https://macheni.qmova.yqbuddy.com/ticket/MED-042',
          journeyStages: [
            { name: 'Check-In', isCurrent: false, isCompleted: true },
            { name: 'Vitals & Hearing', isCurrent: true, isCompleted: false },
            { name: 'Doctor Sign-Off', isCurrent: false, isCompleted: false },
            { name: 'Certificate Ready', isCurrent: false, isCompleted: false },
          ],
        });
        break;

      case 'APPOINTMENT_REMINDER_24H':
        compiled = await this.templateEngine.compileAppointmentReminder(
          tenantId,
          {
            appointmentId: 'demo-preview',
            customerName: 'Lerato Khumalo',
            serviceName: '2D / 4D Ultrasound Scan',
            staffName: 'Dr. G.S. Makambeni',
            locationName: 'Macheni Health Centre — Soshanguve Block H',
            locationAddress:
              'No. 26, Block H, Commissioner Street, Soshanguve, Pretoria, 0152',
            scheduledStart: new Date(now.getTime() + 86400000),
            scheduledEnd: new Date(now.getTime() + 86400000 + 1500000),
            hoursUntil: 24,
            confirmUrl: '#',
            rescheduleUrl: '#',
          },
        );
        break;

      case 'VISIT_COMPLETED_REVIEW':
        compiled = await this.templateEngine.compileVisitFeedback(tenantId, {
          ticketId: 'demo-preview',
          customerName: 'Sipho Zulu',
          serviceName: 'Specialist Doctors (Gynaecologist)',
          locationName: 'Macheni Health Centre — Soshanguve Block H',
          staffName: 'Dr. G.S. Makambeni',
          ratingBaseUrl: 'https://macheni.qmova.yqbuddy.com/feedback',
          visitDate: now,
          detailedFeedbackUrl: '#',
        });
        break;

      case 'SCHEDULE_DELAY':
        compiled = await this.templateEngine.compileScheduleDelay(tenantId, {
          ticketId: 'demo-preview',
          displayId: 'GP-019',
          customerName: 'Bongani Sithole',
          serviceName: 'GP Consultation',
          staffName: 'Dr. G.S. Makambeni',
          originalTime: now,
          revisedEstimatedTime: new Date(now.getTime() + 25 * 60000),
          delayMinutes: 25,
          reason: 'Emergency triage patient intake',
          trackingUrl: '#',
        });
        break;
    }

    return {
      templateType,
      subject: compiled.subject,
      html: compiled.html,
      text: compiled.text,
    };
  }
}
