import {
  Injectable,
  Logger,
  Optional,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WebPushService } from './web-push.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import { EmailTemplateEngineService } from '../email/templates/email-template-engine.service';
import { WhatsAppGatewayService } from '../whatsapp/whatsapp-gateway.service';
import { CommunicationConfigResolverService } from './communication-config-resolver.service';
import { createBrandEmailLayout } from '../email/email-layout';
import { RedisService } from '../redis/redis.service';

import {
  interpolateChannelTemplate,
  templateLookupKeys,
  type LifecycleTemplateVars,
} from './notification-templates.catalog';

export type NotificationEventType =
  | 'APPOINTMENT_BOOKED'
  | 'APPOINTMENT_RESCHEDULED'
  | 'APPOINTMENT_REMINDER_24H'
  | 'APPOINTMENT_REMINDER_2H'
  | 'APPOINTMENT_LATE_NUDGE'
  | 'WALK_IN_CHECKIN'
  | 'RECEPTIONIST_PHONE_BOOKING'
  | 'VISIT_STARTED'
  | 'STAGE_TRANSITION'
  | 'DOCTOR_DELAY_CASCADE'
  | 'TICKET_CALLED'
  | 'VISIT_CANCELLED'
  | 'VISIT_MISSED'
  | 'INVOICE_RECEIPT'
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
  roomName?: string;
  stageTemplateId?: string;
  currentStageName?: string;
  trackingUrl?: string;
  scheduledTime?: Date;
  staffName?: string;
  queuePosition?: number;
  estimatedWaitMinutes?: number;
  journeyStages?: Array<{
    name: string;
    isCurrent: boolean;
    isCompleted: boolean;
  }>;
  delayMinutes?: number;
  ratingBaseUrl?: string;
  amountPaid?: string;
  invoiceNumber?: string;
}

export interface DispatchPayload {
  title: string;
  message: string;
  badge?: string;
  icon?: string;
  emailSubject?: string;
  emailHtml?: string;
  emailText?: string;
  icsContent?: string;
  calendarEvent?: {
    summary: string;
    description?: string;
    location?: string;
    startTime: Date;
    endTime: Date;
    organizerName?: string;
    organizerEmail?: string;
  };
  forceWhatsApp?: boolean;
  skipTemplateOverride?: boolean;
  targetChannel?: 'ALL' | 'PUSH' | 'EMAIL' | 'WHATSAPP';
}

@Injectable()
export class NotificationOrchestratorService {
  private readonly logger = new Logger(NotificationOrchestratorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly webPushService: WebPushService,
    private readonly emailService: MultiTenantEmailService,
    private readonly templateEngine: EmailTemplateEngineService,
    @Inject(forwardRef(() => WhatsAppGatewayService))
    private readonly whatsappGateway: WhatsAppGatewayService,
    private readonly configResolver: CommunicationConfigResolverService,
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
    estimatedCostUsd: number;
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
          estimatedCostUsd: data.estimatedCostUsd,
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
   * The Master 3-Layer Cost-Zero-First Dispatcher
   */
  async dispatch(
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
      eventType === 'RECEPTIONIST_PHONE_BOOKING' ||
      eventType === 'DOCTOR_DELAY_CASCADE' ||
      eventType === 'FORM_REQUIRED' ||
      eventType === 'PAYMENT_REQUIRED';

    const isQuietGatedEvent =
      eventType === 'APPOINTMENT_REMINDER_24H' ||
      eventType === 'APPOINTMENT_REMINDER_2H' ||
      eventType === 'APPOINTMENT_LATE_NUDGE';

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

    const templateVars: LifecycleTemplateVars = {
      patientName: ticket.customerName,
      ticketNumber: ticket.displayId,
      serviceName: ticket.serviceName,
      venueName: ticket.locationName,
      dateTime: ticket.scheduledTime
        ? new Intl.DateTimeFormat('en-US', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
            ...(branchTimezone ? { timeZone: branchTimezone } : {}),
          }).format(new Date(ticket.scheduledTime))
        : undefined,
      roomName: ticket.roomName || ticket.currentStageName,
      staffName: ticket.staffName,
      queuePosition: ticket.queuePosition,
      etaMinutes: ticket.estimatedWaitMinutes,
      trackingUrl: ticket.trackingUrl,
      delayMinutes: ticket.delayMinutes,
      revisedTime:
        ticket.scheduledTime && ticket.delayMinutes
          ? new Intl.DateTimeFormat('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
              ...(branchTimezone ? { timeZone: branchTimezone } : {}),
            }).format(
              new Date(
                new Date(ticket.scheduledTime).getTime() +
                  ticket.delayMinutes * 60000,
              ),
            )
          : undefined,
      amountPaid: ticket.amountPaid,
      invoiceNumber: ticket.invoiceNumber,
      stepName: ticket.currentStageName,
    };

    const lookupKeys = templateLookupKeys(eventType);
    const tenantMeta = await this.prisma.tenant
      .findUnique({
        where: { id: tenantId },
        select: { communicationConfig: true },
      })
      .catch(() => null);
    const commCfg =
      (tenantMeta?.communicationConfig as Record<string, any>) || {};
    const pushOverridesMap = commCfg.pushTemplateOverrides || {};
    const pushOverride = lookupKeys
      .map((k) => pushOverridesMap[k])
      .find((v) => v && (v.title || v.body));

    // Quiet hours guard for non-urgent background reminders in branch local timezone
    if (
      !isUrgentEvent &&
      !payload.forceWhatsApp &&
      policy.quietHours?.enabled &&
      policy.quietHours.startLocalTime &&
      policy.quietHours.endLocalTime
    ) {
      try {
        const nowHm = new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          ...(branchTimezone ? { timeZone: branchTimezone } : {}),
        }).format(new Date());
        const start = policy.quietHours.startLocalTime;
        const end = policy.quietHours.endLocalTime;
        const inQuiet =
          start <= end
            ? nowHm >= start && nowHm < end
            : nowHm >= start || nowHm < end;
        if (inQuiet && isQuietGatedEvent) {
          this.logger.debug(
            `Skipped ${eventType} during quiet hours (${nowHm}${branchTimezone ? ` ${branchTimezone}` : ''}) for tenant ${tenantId}`,
          );
          return {
            channels: { push: false, email: false, whatsapp: false },
          };
        }
      } catch {}
    }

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
      const resolvedPushTitle =
        !payload.skipTemplateOverride && pushOverride?.title
          ? interpolateChannelTemplate(pushOverride.title, templateVars)
          : payload.title;
      const resolvedPushBody =
        !payload.skipTemplateOverride && pushOverride?.body
          ? interpolateChannelTemplate(pushOverride.body, templateVars)
          : payload.message;

      const pushResult = await this.webPushService.sendPushToTicket(
        tenantId,
        ticket.id,
        {
          title: resolvedPushTitle,
          body: resolvedPushBody,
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

    // =========================================================================
    // LAYER 2: Multi-Tenant Email via AWS SES / Custom SMTP ($0.000100 / $0.10 per 1,000)
    // Automated Template Compilation + .ics Calendar Attachment
    // =========================================================================
    const allowEmail =
      target === 'EMAIL' || (target === 'ALL' && policy.channelsEnabled.email);
    let emailSent = false;
    if (allowEmail && ticket.customerEmail) {
      let subject = payload.emailSubject || payload.title;
      let html = payload.emailHtml;
      let text = payload.emailText || payload.message;
      let icsContent = payload.icsContent;
      let calendarEvent = payload.calendarEvent;

      // If HTML was not pre-compiled by the caller, automatically compile high-fidelity template
      if (!html) {
        try {
          if (eventType === 'APPOINTMENT_BOOKED' && ticket.scheduledTime) {
            const start = new Date(ticket.scheduledTime);
            const end = new Date(start.getTime() + 30 * 60 * 1000); // 30 min default
            const compiled =
              await this.templateEngine.compileAppointmentConfirmation(
                tenantId,
                {
                  appointmentId: ticket.id,
                  customerName: ticket.customerName || 'Valued Patient',
                  serviceName: ticket.serviceName || 'Healthcare Consultation',
                  staffName: ticket.staffName,
                  locationName: ticket.locationName || 'Main Clinic',
                  locationAddress: ticket.locationAddress,
                  scheduledStart: start,
                  scheduledEnd: end,
                  manageBookingUrl: ticket.trackingUrl,
                  rescheduleUrl: ticket.trackingUrl
                    ? `${ticket.trackingUrl}?action=reschedule`
                    : undefined,
                },
              );
            subject = compiled.subject;
            html = compiled.html;
            text = compiled.text;
            icsContent = compiled.icsContent;
            calendarEvent = compiled.calendarEvent;
          } else if (
            eventType === 'WALK_IN_CHECKIN' ||
            eventType === 'RECEPTIONIST_PHONE_BOOKING'
          ) {
            const compiled = await this.templateEngine.compileTicketIntake(
              tenantId,
              {
                ticketId: ticket.id,
                displayId: ticket.displayId || 'T-01',
                customerName: ticket.customerName || 'Valued Customer',
                serviceName: ticket.serviceName || 'Service',
                locationName: ticket.locationName || 'Main Reception',
                queuePosition: ticket.queuePosition ?? 1,
                estimatedWaitMinutes: ticket.estimatedWaitMinutes ?? 10,
                trackingUrl:
                  ticket.trackingUrl ||
                  (ticket.accessToken
                    ? `${process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://qmova.yqbuddy.com'}/customer/status/${ticket.accessToken}`
                    : ''),
                journeyStages: ticket.journeyStages,
              },
            );
            subject = compiled.subject;
            html = compiled.html;
            text = compiled.text;
          } else if (
            eventType === 'APPOINTMENT_REMINDER_24H' &&
            ticket.scheduledTime
          ) {
            const start = new Date(ticket.scheduledTime);
            const end = new Date(start.getTime() + 30 * 60 * 1000);
            const compiled =
              await this.templateEngine.compileAppointmentReminder(tenantId, {
                appointmentId: ticket.id,
                customerName: ticket.customerName || 'Valued Patient',
                serviceName: ticket.serviceName || 'Consultation',
                staffName: ticket.staffName,
                locationName: ticket.locationName || 'Main Clinic',
                locationAddress: ticket.locationAddress,
                scheduledStart: start,
                scheduledEnd: end,
                hoursUntil: 24,
                confirmUrl: ticket.trackingUrl
                  ? `${ticket.trackingUrl}?action=confirm`
                  : undefined,
                rescheduleUrl: ticket.trackingUrl
                  ? `${ticket.trackingUrl}?action=reschedule`
                  : undefined,
              });
            subject = compiled.subject;
            html = compiled.html;
            text = compiled.text;
          } else if (eventType === 'VISIT_COMPLETED_REVIEW') {
            const defaultRatingUrl =
              ticket.ratingBaseUrl ||
              ticket.trackingUrl ||
              (ticket.accessToken
                ? `${process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://qmova.yqbuddy.com'}/customer/status/${ticket.accessToken}`
                : '');
            const compiled = await this.templateEngine.compileVisitFeedback(
              tenantId,
              {
                ticketId: ticket.id,
                customerName: ticket.customerName || 'Valued Patient',
                serviceName: ticket.serviceName || 'Service',
                locationName: ticket.locationName || 'Main Clinic',
                staffName: ticket.staffName,
                ratingBaseUrl: defaultRatingUrl,
                visitDate: new Date(),
              },
            );
            subject = compiled.subject;
            html = compiled.html;
            text = compiled.text;
          } else if (
            eventType === 'DOCTOR_DELAY_CASCADE' &&
            ticket.scheduledTime
          ) {
            const original = new Date(ticket.scheduledTime);
            const delayMin = ticket.delayMinutes || 20;
            const revised = new Date(original.getTime() + delayMin * 60000);
            const compiled = await this.templateEngine.compileScheduleDelay(
              tenantId,
              {
                ticketId: ticket.id,
                displayId: ticket.displayId,
                customerName: ticket.customerName || 'Valued Patient',
                serviceName: ticket.serviceName || 'Consultation',
                staffName: ticket.staffName,
                originalTime: original,
                revisedEstimatedTime: revised,
                delayMinutes: delayMin,
                trackingUrl: ticket.trackingUrl,
              },
            );
            subject = compiled.subject;
            html = compiled.html;
            text = compiled.text;
          } else {
            // General transactional branded email for VISIT_STARTED, STAGE_TRANSITION,
            // TICKET_CALLED, VISIT_CANCELLED, VISIT_MISSED, FORM_REQUIRED, PAYMENT_REQUIRED,
            // APPOINTMENT_RESCHEDULED, APPOINTMENT_REMINDER_2H, APPOINTMENT_LATE_NUDGE, INVOICE_RECEIPT
            const { brand, templateOverrides } =
              await this.templateEngine.getTenantBrandConfig(tenantId);
            const override =
              lookupKeys
                .map((k) => templateOverrides[k])
                .find((v) => v && (v.subject || v.customBody)) || {};
            if (override.subject) {
              subject = interpolateChannelTemplate(
                override.subject,
                templateVars,
              );
            }
            const rawEmailBody = override.customBody
              ? interpolateChannelTemplate(override.customBody, templateVars)
              : payload.message || '';
            const safeBody = rawEmailBody
              .replace(/\*(.*?)\*/g, '<strong>$1</strong>')
              .replace(/\n/g, '<br/>');
            const ctaBlock = ticket.trackingUrl
              ? `<p style="margin-top:20px;"><a href="${ticket.trackingUrl}" style="display:inline-block;padding:12px 24px;background:${brand.brandColor || '#4E8C3E'};color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">View Live Status</a></p>`
              : '';
            html = createBrandEmailLayout({
              title: subject,
              preheader: payload.title,
              headerTitle: brand.displayName,
              brandColor: brand.brandColor,
              logoUrl: brand.logoUrl,
              content: `<h2 style="color:#0f172a;margin-top:0;font-size:20px;font-weight:700;">${payload.title}</h2>
                <p style="color:#334155;line-height:1.6;font-size:14px;">${safeBody}</p>
                ${ctaBlock}`,
            });
          }
        } catch (templateErr: any) {
          this.logger.error(
            `Template engine compilation error for ${eventType}: ${templateErr.message}`,
          );
        }
      }

      if (html) {
        const emailResult = await this.emailService.sendEmail({
          tenantId,
          to: ticket.customerEmail,
          subject,
          html,
          text,
          icsContent,
          calendarEvent,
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
      }
    }

    // =========================================================================
    // LAYER 3: Surgical WhatsApp ($0.0095 - Controlled by Matrix + Guardrails)
    // =========================================================================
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
        const maxPerVisit = policy.waterfallRules.maxWhatsAppPerVisit ?? 2;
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

    let whatsappSent = false;
    if (shouldSendWhatsApp && ticket.customerPhone) {
      let resolvedWhatsAppBody = payload.message;
      if (
        !payload.skipTemplateOverride &&
        this.prisma.whatsAppTemplate?.findMany
      ) {
        try {
          const customRows = await this.prisma.whatsAppTemplate.findMany({
            where: {
              tenantId,
              key: { in: lookupKeys },
              isActive: true,
              active: true,
            },
            select: { key: true, content: true },
          });
          const matchedWa = lookupKeys
            .map((k) => customRows.find((r) => r.key === k))
            .find((r) => r?.content?.trim());
          if (matchedWa?.content) {
            resolvedWhatsAppBody = interpolateChannelTemplate(
              matchedWa.content,
              templateVars,
            );
          }
        } catch {}
      }

      const waResult = await this.whatsappGateway.send({
        tenantId,
        to: ticket.customerPhone,
        body: resolvedWhatsAppBody,
        ticketId: ticket.id,
        stageId: ticket.currentStageName || 'current',
        eventType,
      });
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
        estimatedCostUsd: waResult.estimatedCostUsd,
        errorCode: waResult.error,
      });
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

    // SMS is intentionally not a supported channel (no SMS layer).
    const smsSent = false;

    return {
      success: true,
      channels: {
        webPush: pushSent,
        email: emailSent,
        activeOnTab: isActiveOnTab,
        whatsappSent,
        smsSent,
      },
    };
  }
}
