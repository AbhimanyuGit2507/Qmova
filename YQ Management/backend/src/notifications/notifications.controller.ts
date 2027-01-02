import {
  Controller,
  Get,
  Post,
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
import { CheckedBody, type ProviderPayload } from '../common/checked-body';
import {
  SubscribePushDto,
  TicketPresenceDto,
  UnsubscribePushDto,
} from './dto/push.dto';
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
import { brandOf, loadTenantLook } from '../email/tenant-look';
import { customerEmail } from '../email/templates/customer-emails';
import { customerMessage, fillMessage, type MessageFacts } from '@yq/shared';
import { branchMoment } from '../utils/branch-time';
import {
  isBranchRestricted,
  scopeWhere,
} from '../membership/branch-scope.util';
import { messageWords, ownWords } from './message-words';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DomainEvents, type SesMailEvent } from '../events/domain-events';
import { PrismaService } from '../prisma/prisma.service';

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly webPushService: WebPushService,
    private readonly emailService: MultiTenantEmailService,
    private readonly orchestrator: NotificationOrchestratorService,
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
  ) {}

  @Get('vapid-public-key')
  getVapidPublicKey() {
    return {
      publicKey: this.webPushService.getVapidPublicKey(),
    };
  }

  /** Only someone who holds the ticket's own link gets its alerts. */
  @Post('push-subscription')
  async subscribe(
    @CheckedBody(SubscribePushDto) body: SubscribePushDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    const visit = await this.visitOf(body.accessToken);
    if (!visit) {
      throw new BadRequestException('Please reload this page and try again.');
    }
    const record = await this.webPushService.saveSubscription(
      visit.tenantId,
      body.subscription,
      visit.id,
      visit.customer?.phone ?? undefined,
      userAgent,
    );
    return { success: true, subscriptionId: record.id };
  }

  @Delete('push-subscription')
  async unsubscribe(@CheckedBody(UnsubscribePushDto) body: UnsubscribePushDto) {
    await this.webPushService.removeSubscription(body.endpoint);
    return { success: true };
  }

  @Post('presence')
  @HttpCode(HttpStatus.OK)
  async updatePresence(
    @CheckedBody(TicketPresenceDto) body: TicketPresenceDto,
  ) {
    const visit = await this.visitOf(body.accessToken);
    if (visit) await this.orchestrator.updateTicketPresence(visit.id);
    return { success: true };
  }

  private async visitOf(accessToken: unknown) {
    if (typeof accessToken !== 'string' || !accessToken) return null;
    return this.prisma.visit.findFirst({
      where: { accessToken },
      select: {
        id: true,
        tenantId: true,
        customer: { select: { phone: true } },
      },
    });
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
  async handleSesSnsWebhook(@Body() rawPayload: ProviderPayload) {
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
        await fetch(envelope.SubscribeURL, {
          signal: AbortSignal.timeout(20_000),
        }).catch(() => undefined);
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
      // News is counted apart: it must never block a business's tickets.
      if ((message as SesMailEvent).mail?.tags?.newsDelivery)
        await this.events.emitAsync(DomainEvents.NewsMailEvent, message);
      else await this.emailService.handleSnsNotification(message);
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
  async previewEmail(
    @Req() req: any,
    @Query('event') event: string = 'APPOINTMENT_BOOKED',
  ) {
    if (!customerMessage(event)) throw new BadRequestException('Unknown email');
    const tenantId = req.user.tenantId;
    const [tenant, look] = await Promise.all([
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          name: true,
          communicationConfig: true,
          locations: {
            where: scopeWhere(req.user, {}, 'id'),
            select: { name: true, address: true, timezone: true },
            take: 1,
          },
          services: {
            where: isBranchRestricted(req.user)
              ? {
                  OR: [scopeWhere(req.user, {}), { locationId: null }],
                }
              : {},
            select: { name: true, expectedDuration: true },
            take: 1,
          },
        },
      }),
      loadTenantLook(this.prisma, tenantId),
    ]);
    const branch = tenant?.locations[0];
    const service = tenant?.services[0];
    // Tomorrow at ten, on the hour.
    const start = new Date();
    start.setUTCDate(start.getUTCDate() + 1);
    start.setUTCHours(8, 0, 0, 0);
    const facts: MessageFacts = {
      customerName: 'Lerato',
      ticketNumber: 'A042',
      serviceName: service?.name || 'your booking',
      businessName: tenant?.name,
      venueName: branch?.name,
      dateTime: branchMoment(start, branch?.timezone),
      staffName: 'Naledi',
      queuePosition: 3,
      etaMinutes: 20,
      amountPaid: 'R250.00',
      stepName: 'Payment',
      trackingUrl: '#',
    };
    const { email } = messageWords(
      event,
      facts,
      await ownWords(this.prisma, tenantId, event, tenant?.communicationConfig),
    );
    return customerEmail(
      event,
      email,
      {
        id: 'sample',
        ticket: 'A042',
        service: service?.name,
        staff: 'Naledi',
        place: fillMessage('{{placeName}}', facts),
        address: branch?.address || undefined,
        start,
        timezone: branch?.timezone,
        link: '#',
        askForRating: event === 'VISIT_COMPLETED_REVIEW',
      },
      brandOf(look),
    );
  }
}
