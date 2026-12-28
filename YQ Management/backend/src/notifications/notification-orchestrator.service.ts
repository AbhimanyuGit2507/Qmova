import {
  WHATSAPP_PER_VISIT,
  emailIsBackup,
  fillMessage,
  type MessageFacts,
} from '@yq/shared';
import {
  Injectable,
  Logger,
  Optional,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WebPushService } from './web-push.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import { WhatsAppGatewayService } from '../whatsapp/whatsapp-gateway.service';
import { CommunicationConfigResolverService } from './communication-config-resolver.service';
import { brandOf, loadTenantLook } from '../email/tenant-look';
import { customerEmail } from '../email/templates/customer-emails';
import { branchMoment } from '../utils/branch-time';
import { RedisService } from '../redis/redis.service';
import { ReminderGuardService } from './reminder-guard.service';
import { messageWords, ownWords, type CaseWords } from './message-words';

export type NotificationEventType =
  | 'APPOINTMENT_BOOKED'
  | 'APPOINTMENT_RESCHEDULED'
  | 'APPOINTMENT_REMINDER_24H'
  | 'APPOINTMENT_REMINDER_2H'
  | 'APPOINTMENT_LATE_NUDGE'
  | 'WALK_IN_CHECKIN'
  | 'VISIT_STARTED'
  | 'STAGE_TRANSITION'
  | 'TICKET_CALLED'
  | 'VISIT_CANCELLED'
  | 'VISIT_MISSED'
  | 'INVOICE_RECEIPT'
  | 'PAYMENT_REFUNDED'
  | 'PAYMENT_KEPT'
  | 'VISIT_COMPLETED_REVIEW'
  | 'FORM_REQUIRED'
  | 'PAYMENT_REQUIRED'
  | 'NEGATIVE_REVIEW'
  | 'WAITLIST_OFFER';

export interface DispatchTicketContext {
  id: string;
  accessToken?: string;
  displayId?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  serviceId?: string;
  serviceName?: string;
  locationId?: string;
  locationName?: string;
  locationAddress?: string;
  locationTimezone?: string;
  /** Where a called customer goes. Left out: the front desk. */
  roomName?: string;
  /** Calling again is a new message, not a duplicate. */
  calledAt?: string;
  stageTemplateId?: string;
  currentStageName?: string;
  trackingUrl?: string;
  scheduledTime?: Date;
  scheduledEnd?: Date;
  staffName?: string;
  queuePosition?: number;
  estimatedWaitMinutes?: number;
  amountPaid?: string;
  invoiceNumber?: string;
  /** The rating email shows stars to tap. */
  askForRating?: boolean;
}

export interface DispatchPayload extends CaseWords {
  forceWhatsApp?: boolean;
  /** Staff asked for it again: the same text as before is not a mistake. */
  resend?: boolean;
  /** The message was written for one stage: the general wording must not replace it. */
  onlyThisWording?: boolean;
  targetChannel?: 'ALL' | 'PUSH' | 'EMAIL' | 'WHATSAPP';
}

const NOTHING_SENT = {
  success: true,
  /** Nothing was attempted, so the caller may try again later. */
  skipped: true,
  channels: {
    webPush: false,
    email: false,
    activeOnTab: false,
    whatsappSent: false,
    smsSent: false,
  },
};

function isInQuietHours(
  quietHours:
    | { enabled?: boolean; startLocalTime?: string; endLocalTime?: string }
    | undefined,
  timezone?: string,
): boolean {
  const start = quietHours?.startLocalTime;
  const end = quietHours?.endLocalTime;
  if (!quietHours?.enabled || !start || !end) return false;
  try {
    const now = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(new Date());
    return start <= end ? now >= start && now < end : now >= start || now < end;
  } catch {
    return false;
  }
}

@Injectable()
export class NotificationOrchestratorService {
  private readonly logger = new Logger(NotificationOrchestratorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly webPushService: WebPushService,
    private readonly emailService: MultiTenantEmailService,
    @Inject(forwardRef(() => WhatsAppGatewayService))
    private readonly whatsappGateway: WhatsAppGatewayService,
    private readonly configResolver: CommunicationConfigResolverService,
    private readonly reminders: ReminderGuardService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  /**
   * Check if the customer is actively viewing the live tracker web tab (heartbeat within 30s)
   */
  async isCustomerActiveOnTab(ticketId: string): Promise<boolean> {
    if (!this.redisService) return false;
    try {
      const presenceKey = `presence:ticket:${ticketId}`;
      const active = await this.redisService.client.get(presenceKey);
      return active === '1';
    } catch {
      return false;
    }
  }

  /**
   * Update active presence heartbeat from client tracker
   */
  async updateTicketPresence(ticketId: string): Promise<void> {
    if (!this.redisService) return;
    try {
      const presenceKey = `presence:ticket:${ticketId}`;
      await this.redisService.client.set(presenceKey, '1', 'EX', 30); // 30s TTL
    } catch {}
  }

  /**
   * Record delivery audit log
   */
  private async logDelivery(data: {
    tenantId: string;
    ticketId?: string;
    eventType: string;
    channel: string;
    status: string;
    providerMessageId?: string;
    estimatedCostUsd?: number;
    errorCode?: string;
  }) {
    try {
      await this.prisma.notificationLog.create({
        data: {
          tenantId: data.tenantId,
          ticketId: data.ticketId || null,
          eventType: data.eventType,
          channel: data.channel,
          status: data.status,
          providerMessageId: data.providerMessageId || null,
          estimatedCostUsd: data.estimatedCostUsd ?? 0,
          errorCode: data.errorCode || null,
        },
      });
    } catch (err: any) {
      this.logger.error(
        `Failed to log notification audit record: ${err.message}`,
      );
    }
  }

  /**
   * Sends one event to a customer on every channel their settings allow.
   *
   * Two jobs send booking reminders, so the once-per-booking rule and the branch
   * time live here, where neither job can get around them.
   */
  async dispatch(
    tenantId: string,
    eventType: NotificationEventType,
    ticket: DispatchTicketContext,
    payload: DispatchPayload = {},
  ) {
    if (
      eventType !== 'APPOINTMENT_REMINDER_24H' &&
      eventType !== 'APPOINTMENT_REMINDER_2H'
    )
      return this.deliver(tenantId, eventType, ticket, payload);

    const booking = await this.reminders.findDue(tenantId, eventType, ticket);
    if (!booking) return NOTHING_SENT;
    const reminder = {
      ...ticket,
      scheduledTime: booking.scheduledFor,
      locationTimezone: booking.timezone || ticket.locationTimezone,
    };
    if (await this.isQuietTime(tenantId, eventType, reminder, booking.timezone))
      return NOTHING_SENT;
    if (!(await this.reminders.claim(booking))) return NOTHING_SENT;

    try {
      const result = await this.deliver(tenantId, eventType, reminder, payload);
      const { webPush, email, whatsappSent, smsSent } = result.channels;
      if (!webPush && !email && !whatsappSent && !smsSent)
        await this.reminders.release(booking);
      return result;
    } catch (err) {
      await this.reminders.release(booking);
      throw err;
    }
  }

  private async isQuietTime(
    tenantId: string,
    eventType: NotificationEventType,
    ticket: DispatchTicketContext,
    timezone?: string,
  ): Promise<boolean> {
    const { quietHours } = await this.configResolver.resolvePolicy({
      tenantId,
      locationId: ticket.locationId,
      serviceId: ticket.serviceId,
      stageTemplateId: ticket.stageTemplateId,
      eventType,
    });
    return isInQuietHours(quietHours, timezone);
  }

  private async deliver(
    tenantId: string,
    eventType: NotificationEventType,
    ticket: DispatchTicketContext,
    payload: DispatchPayload,
  ) {
    this.logger.log(
      `Dispatching event ${eventType} for ticket ${ticket.displayId || ticket.id} (Tenant: ${tenantId})`,
    );

    // 0. Resolve 4-Tier Cascading Policy (Stage -> Service -> Location -> Tenant -> Defaults)
    const policy = await this.configResolver.resolvePolicy({
      tenantId,
      locationId: ticket.locationId,
      serviceId: ticket.serviceId,
      stageTemplateId: ticket.stageTemplateId,
      eventType,
    });

    const isUrgentEvent =
      eventType === 'TICKET_CALLED' ||
      eventType === 'FORM_REQUIRED' ||
      eventType === 'PAYMENT_REQUIRED';

    let branchTimezone = ticket.locationTimezone;
    if (!branchTimezone && ticket.locationId) {
      try {
        const loc = await this.prisma.location.findUnique({
          where: { id: ticket.locationId },
          select: { timezone: true },
        });
        branchTimezone = loc?.timezone ?? undefined;
      } catch {}
    }

    const business = await this.prisma.tenant
      .findUnique({
        where: { id: tenantId },
        select: { name: true, communicationConfig: true },
      })
      .catch(() => null);
    const moment = ticket.scheduledTime
      ? branchMoment(ticket.scheduledTime, branchTimezone)
      : undefined;
    const facts: MessageFacts = {
      customerName: ticket.customerName,
      ticketNumber: ticket.displayId,
      serviceName: ticket.serviceName,
      businessName: business?.name,
      venueName: ticket.locationName,
      dateTime: moment,
      roomName: ticket.roomName,
      staffName: ticket.staffName,
      queuePosition: ticket.queuePosition,
      etaMinutes: ticket.estimatedWaitMinutes,
      trackingUrl: ticket.trackingUrl,
      amountPaid: ticket.amountPaid,
      invoiceNumber: ticket.invoiceNumber,
      stepName: ticket.currentStageName,
    };
    const words = messageWords(
      eventType,
      facts,
      payload.onlyThisWording
        ? {}
        : await ownWords(
            this.prisma,
            tenantId,
            eventType,
            business?.communicationConfig,
          ).catch(() => ({})),
      payload,
    );

    if (
      eventType === 'APPOINTMENT_LATE_NUDGE' &&
      !payload.forceWhatsApp &&
      isInQuietHours(policy.quietHours, branchTimezone)
    )
      return NOTHING_SENT;

    // 1. Check Live Web Presence in Redis
    const isActiveOnTab = await this.isCustomerActiveOnTab(ticket.id);

    // =========================================================================
    // LAYER 1: Real-Time WebSockets & PWA Web Push ($0.00)
    // =========================================================================
    const target = payload.targetChannel || 'ALL';
    const allowPush =
      target === 'PUSH' || (target === 'ALL' && policy.channelsEnabled.webPush);
    let pushSent = false;
    if (allowPush) {
      const pushResult = await this.webPushService.sendPushToTicket(
        tenantId,
        ticket.id,
        {
          ...words.alert,
          ticketUrl: ticket.trackingUrl,
          stageName: ticket.currentStageName,
          ticketDisplayId: ticket.displayId,
        },
      );

      if (pushResult.sent > 0) {
        pushSent = true;
        await this.logDelivery({
          tenantId,
          ticketId: ticket.id,
          eventType,
          channel: 'WEB_PUSH',
          status: 'DELIVERED',
          estimatedCostUsd: 0,
        });
      }
    }

    // During a visit one message is enough: WhatsApp, or email when that fails.
    const skipBecauseTabActive =
      eventType === 'TICKET_CALLED' &&
      isActiveOnTab &&
      policy.waterfallRules.skipWhatsAppIfTabActive &&
      !payload.forceWhatsApp;

    const blockedByUrgentOnly =
      Boolean(policy.waterfallRules.onlyUrgentWhatsApp) &&
      !isUrgentEvent &&
      !payload.forceWhatsApp;

    let maxVisitCapReached = false;
    if (
      !isUrgentEvent &&
      !payload.forceWhatsApp &&
      policy.channelsEnabled.whatsapp &&
      ticket.customerPhone &&
      ticket.id
    ) {
      try {
        const maxPerVisit =
          policy.waterfallRules.maxWhatsAppPerVisit ?? WHATSAPP_PER_VISIT;
        if (maxPerVisit > 0 && this.redisService) {
          const sentCountStr = await this.redisService.client.get(
            `wa:visit_count:${ticket.id}`,
          );
          if (parseInt(sentCountStr || '0', 10) >= maxPerVisit) {
            maxVisitCapReached = true;
          }
        }
      } catch {}
    }

    const shouldSendWhatsApp =
      Boolean(ticket.customerPhone) &&
      (target === 'WHATSAPP' ||
        (target === 'ALL' &&
          policy.channelsEnabled.whatsapp &&
          !skipBecauseTabActive &&
          !blockedByUrgentOnly &&
          !maxVisitCapReached));

    const whatsappFirst =
      target === 'ALL' &&
      emailIsBackup(eventType) &&
      (shouldSendWhatsApp || skipBecauseTabActive);

    // =========================================================================
    // LAYER 2: Multi-Tenant Email via AWS SES / Custom SMTP ($0.000100 / $0.10 per 1,000)
    // Automated Template Compilation + .ics Calendar Attachment
    // =========================================================================
    const allowEmail =
      target === 'EMAIL' || (target === 'ALL' && policy.channelsEnabled.email);
    let emailSent = false;
    const emailCustomer = async () => {
      if (!allowEmail || !ticket.customerEmail) return;
      const [look, end] = await Promise.all([
        loadTenantLook(this.prisma, tenantId),
        this.endOf(ticket),
      ]);
      const email = customerEmail(
        eventType,
        words.email,
        {
          id: ticket.id,
          ticket: ticket.displayId,
          service: ticket.serviceName,
          staff: ticket.staffName,
          place: fillMessage('{{placeName}}', facts),
          address: ticket.locationAddress,
          start: ticket.scheduledTime,
          end,
          timezone: branchTimezone,
          link: ticket.trackingUrl,
          askForRating: ticket.askForRating,
        },
        brandOf(look),
      );
      const emailResult = await this.emailService.sendEmail({
        tenantId,
        to: ticket.customerEmail,
        ...email,
        fromName: policy.customSender?.emailFromName,
      });
      emailSent = emailResult.success;

      await this.logDelivery({
        tenantId,
        ticketId: ticket.id,
        eventType,
        channel: 'EMAIL',
        status: emailResult.success ? 'SENT' : 'FAILED',
        providerMessageId: emailResult.messageId,
        estimatedCostUsd: emailResult.success ? 0.0001 : 0,
        errorCode: emailResult.error,
      });
    };
    if (!whatsappFirst) await emailCustomer();

    // =========================================================================
    // LAYER 3: WhatsApp (message matrix + guardrails)
    // =========================================================================
    let whatsappSent = false;
    let smsSent = false;
    let problem = '';
    if (shouldSendWhatsApp && ticket.customerPhone) {
      const waResult = await this.whatsappGateway.send({
        tenantId,
        to: ticket.customerPhone,
        body: words.whatsapp,
        ticketId: ticket.id,
        // A booking moved to a new time, or another call, is a new message.
        stageId: [
          ticket.currentStageName || 'current',
          ticket.scheduledTime?.toISOString(),
          ticket.calledAt?.slice(0, 16),
        ]
          .filter(Boolean)
          .join('@'),
        eventType,
        force: payload.forceWhatsApp || payload.resend,
        alreadyEmailed: emailSent,
        fallbackEmail: whatsappFirst ? undefined : ticket.customerEmail,
        fallbackSubject: words.email.subject,
        templateParameters: {
          customer_name: ticket.customerName,
          location: ticket.locationName,
          date_time: moment,
          ticket: ticket.displayId,
          room: fillMessage('{{roomName}}', facts),
          amount: ticket.amountPaid,
          reference: ticket.invoiceNumber,
          link: ticket.trackingUrl,
        },
      });
      if (waResult.fallbackSent === 'EMAIL') emailSent = true;
      if (waResult.fallbackSent === 'SMS') smsSent = true;
      whatsappSent =
        waResult.success && waResult.error !== 'IDEMPOTENT_DUPLICATE_SKIPPED';

      if (whatsappSent && ticket.id && this.redisService) {
        await this.redisService.client
          .incr(`wa:visit_count:${ticket.id}`)
          .catch(() => {});
        await this.redisService.client
          .expire(`wa:visit_count:${ticket.id}`, 86400)
          .catch(() => {});
      }

      await this.logDelivery({
        tenantId,
        ticketId: ticket.id,
        eventType,
        channel:
          waResult.provider === 'META_CLOUD' ? 'WHATSAPP_META' : 'WHATSAPP_EVO',
        status: waResult.success ? 'SENT' : 'FAILED',
        providerMessageId: waResult.providerId,
        errorCode: waResult.reason || waResult.error,
      });
      if (whatsappFirst && !waResult.success) await emailCustomer();
      if (!waResult.success && waResult.error !== 'WHATSAPP_NOT_CONFIGURED')
        problem = waResult.reason || 'WhatsApp could not deliver it.';
    } else if (skipBecauseTabActive) {
      this.logger.log(
        `Cost saved: Customer is active on live web tab, skipped paid WhatsApp for ticket ${ticket.displayId}`,
      );
      await this.logDelivery({
        tenantId,
        ticketId: ticket.id,
        eventType,
        channel: 'WHATSAPP_META',
        status: 'SKIPPED',
        estimatedCostUsd: 0,
        errorCode: 'ACTIVE_ON_TAB_PRESENCE',
      });
    }

    // LAYER 4: SMS, only when the workspace chose it and WhatsApp did not go out
    if (
      ticket.customerPhone &&
      target === 'ALL' &&
      policy.channelsEnabled.sms &&
      !whatsappSent &&
      !smsSent &&
      !skipBecauseTabActive
    ) {
      const sms = await this.whatsappGateway.sendSms({
        tenantId,
        to: ticket.customerPhone,
        body: words.sms,
        eventType,
        ticketId: ticket.id,
      });
      smsSent = sms.success;
    }

    if (whatsappSent || emailSent || smsSent)
      await this.noteForStaff(tenantId, ticket.id, null);
    else if (problem && !pushSent)
      await this.noteForStaff(tenantId, ticket.id, problem);

    return {
      success: true,
      skipped: false,
      channels: {
        webPush: pushSent,
        email: emailSent,
        activeOnTab: isActiveOnTab,
        whatsappSent,
        smsSent,
      },
    };
  }

  /** The visit sheet shows that a customer was not told, until a message gets through. */
  private async noteForStaff(
    tenantId: string,
    visitId: string,
    problem: string | null,
  ): Promise<void> {
    await this.prisma
      .$executeRaw(
        problem
          ? Prisma.sql`UPDATE "Visit"
              SET "metadata" = COALESCE("metadata", '{}'::jsonb) || jsonb_build_object('messageProblem', ${problem}::text)
              WHERE "id" = ${visitId} AND "tenantId" = ${tenantId}`
          : Prisma.sql`UPDATE "Visit"
              SET "metadata" = "metadata" - 'messageProblem'
              WHERE "id" = ${visitId} AND "tenantId" = ${tenantId}
                AND jsonb_exists("metadata", 'messageProblem')`,
      )
      .catch((err: Error) =>
        this.logger.warn(`Could not note a message problem: ${err.message}`),
      );
  }

  /** When a booked visit is over: the calendar entry is as long as the service. */
  private async endOf(
    ticket: DispatchTicketContext,
  ): Promise<Date | undefined> {
    if (ticket.scheduledEnd || !ticket.scheduledTime || !ticket.serviceId)
      return ticket.scheduledEnd;
    const service = await this.prisma.service.findUnique({
      where: { id: ticket.serviceId },
      select: { expectedDuration: true },
    });
    return service?.expectedDuration
      ? new Date(
          ticket.scheduledTime.getTime() + service.expectedDuration * 60_000,
        )
      : undefined;
  }
}
