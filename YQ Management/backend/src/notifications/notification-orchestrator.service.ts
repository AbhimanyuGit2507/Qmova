import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WebPushService } from './web-push.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import { EmailTemplateEngineService } from '../email/templates/email-template-engine.service';
import { WhatsAppGatewayService } from '../whatsapp/whatsapp-gateway.service';
import { CommunicationConfigResolverService } from './communication-config-resolver.service';
import Redis from 'ioredis';

export type NotificationEventType =
  | 'APPOINTMENT_BOOKED'
  | 'APPOINTMENT_REMINDER_24H'
  | 'WALK_IN_CHECKIN'
  | 'RECEPTIONIST_PHONE_BOOKING'
  | 'STAGE_TRANSITION'
  | 'DOCTOR_DELAY_CASCADE'
  | 'TICKET_CALLED'
  | 'VISIT_COMPLETED_REVIEW';

export interface DispatchTicketContext {
  id: string;
  displayId?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  serviceId?: string;
  serviceName?: string;
  locationId?: string;
  locationName?: string;
  locationAddress?: string;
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
}

@Injectable()
export class NotificationOrchestratorService {
  private readonly logger = new Logger(NotificationOrchestratorService.name);
  private readonly redisClient: Redis;

  constructor(
    private readonly prisma: PrismaService,
    private readonly webPushService: WebPushService,
    private readonly emailService: MultiTenantEmailService,
    private readonly templateEngine: EmailTemplateEngineService,
    private readonly whatsappGateway: WhatsAppGatewayService,
    private readonly configResolver: CommunicationConfigResolverService,
  ) {
    const redisHost = process.env.REDIS_HOST || 'localhost';
    const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
    this.redisClient = new Redis({
      host: redisHost,
      port: redisPort,
      lazyConnect: true,
    });
    this.redisClient.connect().catch(() => {});
  }

  /**
   * Check if the customer is actively viewing the live tracker web tab (heartbeat within 30s)
   */
  async isCustomerActiveOnTab(ticketId: string): Promise<boolean> {
    try {
      const presenceKey = `presence:ticket:${ticketId}`;
      const active = await this.redisClient.get(presenceKey);
      return active === '1';
    } catch {
      return false;
    }
  }

  /**
   * Update active presence heartbeat from client tracker
   */
  async updateTicketPresence(ticketId: string): Promise<void> {
    try {
      const presenceKey = `presence:ticket:${ticketId}`;
      await this.redisClient.set(presenceKey, '1', 'EX', 30); // 30s TTL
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

    // 1. Check Live Web Presence in Redis
    const isActiveOnTab = await this.isCustomerActiveOnTab(ticket.id);

    // =========================================================================
    // LAYER 1: Real-Time WebSockets & PWA Web Push ($0.00)
    // =========================================================================
    let pushSent = false;
    if (policy.channelsEnabled.webPush) {
      const pushResult = await this.webPushService.sendPushToTicket(
        tenantId,
        ticket.id,
        {
          title: payload.title,
          body: payload.message,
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
    const isEmailEligible =
      eventType === 'APPOINTMENT_BOOKED' ||
      eventType === 'WALK_IN_CHECKIN' ||
      eventType === 'APPOINTMENT_REMINDER_24H' ||
      eventType === 'VISIT_COMPLETED_REVIEW' ||
      eventType === 'DOCTOR_DELAY_CASCADE';

    if (
      policy.channelsEnabled.email &&
      isEmailEligible &&
      ticket.customerEmail
    ) {
      let subject = payload.emailSubject || payload.title;
      let html = payload.emailHtml;
      let text = payload.emailText;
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
          } else if (eventType === 'WALK_IN_CHECKIN') {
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
                  ticket.trackingUrl || `https://qmova.com/ticket/${ticket.id}`,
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
              ticket.ratingBaseUrl || `https://qmova.com/feedback/${ticket.id}`;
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
    // LAYER 3: Surgical WhatsApp ($0.0095 / ₹0.115 - RARE USE ONLY)
    // Criteria:
    // (a) Receptionist phone booking (customer has no ticket link yet), OR
    // (b) Urgent "Your Turn" / Ticket Called alert AND customer is NOT active on web tab AND web push didn't deliver, OR
    // (c) Explicit forceWhatsApp flag
    // =========================================================================
    const isUrgentTurnAlert = eventType === 'TICKET_CALLED';
    const isPhoneBooking = eventType === 'RECEPTIONIST_PHONE_BOOKING';

    const shouldSendWhatsApp =
      policy.channelsEnabled.whatsapp &&
      ticket.customerPhone &&
      (payload.forceWhatsApp ||
        isPhoneBooking ||
        (isUrgentTurnAlert &&
          (!isActiveOnTab || !policy.waterfallRules.skipWhatsAppIfTabActive) &&
          !pushSent));

    if (shouldSendWhatsApp && ticket.customerPhone) {
      const waResult = await this.whatsappGateway.send({
        tenantId,
        to: ticket.customerPhone,
        body: payload.message,
        ticketId: ticket.id,
        stageId: ticket.currentStageName || 'current',
        eventType,
      });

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
    } else if (isUrgentTurnAlert && isActiveOnTab) {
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

    return {
      success: true,
      channels: {
        webPush: pushSent,
        activeOnTab: isActiveOnTab,
        whatsappSent: shouldSendWhatsApp,
      },
    };
  }
}
