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
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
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
  @RequirePagePermission('settings-integrations', 'settings-templates')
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

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        locations: { select: { name: true, address: true }, take: 1 },
        services: { select: { name: true }, take: 1 },
      },
    });
    const start = new Date(Date.now() + 86400000);
    const sample = {
      customerName: 'Lerato Khumalo',
      serviceName: tenant?.services[0]?.name || 'your booking',
      staffName: 'Naledi',
      locationName: tenant?.locations[0]?.name || tenant?.name || '',
      displayId: 'A-042',
    };
    const booking = {
      ...sample,
      appointmentId: 'sample',
      locationAddress: tenant?.locations[0]?.address || undefined,
      scheduledStart: start,
      scheduledEnd: new Date(start.getTime() + 1800000),
      rescheduleUrl: '#',
    };
    let compiled;

    switch (templateType) {
      case 'APPOINTMENT_BOOKED':
        compiled = await this.templateEngine.compileAppointmentConfirmation(
          tenantId,
          { ...booking, manageBookingUrl: '#' },
        );
        break;

      case 'TICKET_INTAKE':
        compiled = await this.templateEngine.compileTicketIntake(tenantId, {
          ...sample,
          ticketId: 'sample',
          queuePosition: 3,
          estimatedWaitMinutes: 18,
          trackingUrl: '#',
        });
        break;

      case 'APPOINTMENT_REMINDER_24H':
        compiled = await this.templateEngine.compileAppointmentReminder(
          tenantId,
          { ...booking, hoursUntil: 24, confirmUrl: '#' },
        );
        break;

      case 'VISIT_COMPLETED_REVIEW':
        compiled = await this.templateEngine.compileVisitFeedback(tenantId, {
          ...sample,
          ticketId: 'sample',
          ratingBaseUrl: '#',
          visitDate: new Date(),
        });
        break;

      case 'SCHEDULE_DELAY':
        compiled = await this.templateEngine.compileScheduleDelay(tenantId, {
          ...sample,
          ticketId: 'sample',
          originalTime: start,
          revisedEstimatedTime: new Date(start.getTime() + 25 * 60000),
          delayMinutes: 25,
          trackingUrl: '#',
        });
        break;

      default:
        throw new BadRequestException('Unknown email');
    }

    return {
      templateType,
      subject: compiled.subject,
      html: compiled.html,
      text: compiled.text,
    };
  }
}
