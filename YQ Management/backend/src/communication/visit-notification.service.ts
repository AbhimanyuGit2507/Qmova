import {
  Injectable,
  Logger,
  Inject,
  forwardRef,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import {
  CommunicationLogService,
  CommunicationChannel,
  CommunicationStatus,
} from './logging/communication-log.service';
import { TemplateService } from './templates/template.service';
import * as QRCode from 'qrcode';
import { normalizePhoneZA } from '../utils/phone.util';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import type { NotificationEventType } from '../notifications/notification-orchestrator.service';
import { resolveTenantPortalBaseUrl } from '@yq/shared';
import { RealtimeBus } from '../events/realtime.bus';
import {
  DEFAULT_LONG_WAIT_MINS,
  buildReviewAsk,
  longWaitAlertBody,
  raiseRecoveryAlert,
  waitMinutes,
} from './csat-recovery';

/**
 * Supported visit lifecycle notification types.
 * Maps 1-to-1 with outbox event type strings.
 */
export type VisitNotificationType =
  | 'VISIT_CREATED'
  | 'VISIT_CHECKED_IN'
  | 'VISIT_CALLED'
  | 'VISIT_STARTED'
  | 'VISIT_CANCELLED'
  | 'VISIT_MISSED'
  | 'VISIT_COMPLETED'
  | 'VISIT_CSAT'
  | 'STEP_ACTIVATED';

/** Minimal payload shape from the outbox event. */
interface VisitEventPayload {
  visitId?: string;
  tenantId?: string;
  displayId?: string;
  visitStepId?: string;
}

/**
 * VisitNotificationService — single source of truth for all visit-triggered
 * WhatsApp notifications.
 *
 * Design principles:
 * - Each notification type is independently try/caught; a failing "called"
 *   handler cannot affect the "created" handler.
 * - ETA computation uses the service's `emaExpectedDuration` (or `expectedDuration`) from the DB.
 *   hardcoded constant.
 * - Phone normalization is centralized in `normalizePhone()`.
 * - All DB lookups include only the fields required by that notification type
 *   (minimal `select`) to keep queries fast.
 */
@Injectable()
export class VisitNotificationService {
  private readonly logger = new Logger(VisitNotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WhatsappService))
    private readonly whatsappService: WhatsappService,
    private readonly communicationLogService: CommunicationLogService,
    private readonly templateService: TemplateService,
    @Optional()
    @Inject(forwardRef(() => NotificationOrchestratorService))
    private readonly notificationOrchestrator?: NotificationOrchestratorService,
    @Optional() private readonly realtime?: RealtimeBus,
  ) {}

  /**
   * Public entry point. Delegates to the appropriate private handler.
   * Swallows errors at this level — each handler does its own error handling,
   * but if an unknown type is passed we simply log and return.
   */
  async notify(
    type: VisitNotificationType,
    payload: VisitEventPayload,
  ): Promise<void> {
    if (!payload.visitId || !payload.tenantId) {
      this.logger.debug(
        `notify(${type}): skipped — missing visitId or tenantId`,
      );
      return;
    }

    const handler = this.getHandler(type);
    if (!handler) {
      this.logger.warn(`notify: no handler for type "${type}"`);
      return;
    }

    try {
      await handler(payload);
    } catch (err: any) {
      this.logger.warn(
        `notify(${type}) failed for visitId=${payload.visitId}: ${err?.message}`,
      );
    }
  }

  private buildPortalBaseUrl(
    tenant?: {
      subdomain?: string | null;
      customPortalDomain?: string | null;
      customPortalDomainStatus?: string | null;
    } | null,
  ): string {
    const domainBase =
      process.env.DOMAIN_BASE ||
      process.env.NEXT_PUBLIC_DOMAIN_BASE ||
      'qmova.yqbuddy.com';
    return resolveTenantPortalBaseUrl(tenant, domainBase);
  }

  private buildTrackingUrl(visit: {
    id: string;
    accessToken?: string | null;
    tenant?: {
      subdomain?: string | null;
      customPortalDomain?: string | null;
      customPortalDomainStatus?: string | null;
    } | null;
  }): string {
    const base = this.buildPortalBaseUrl(visit.tenant);
    return `${base}/customer/status/${visit.accessToken || visit.id}`;
  }

  /**
   * Manually re-dispatch notification for an existing visit (used by staff drawers / dashboards).
   */
  async resendForVisit(
    visitId: string,
    tenantId: string,
    channel: 'ALL' | 'EMAIL' | 'WHATSAPP' | 'PUSH' = 'ALL',
  ) {
    const visit = await this.fetchVisitBase(visitId);
    if (!visit || visit.tenantId !== tenantId) {
      throw new Error('Visit not found for tenant');
    }

    const displayId = visit.displayId || visit.id.slice(0, 6).toUpperCase();
    const serviceName = visit.service?.name || 'the service';
    const statusUrl = this.buildTrackingUrl(visit);

    let eventType: NotificationEventType = visit.scheduledTime
      ? 'APPOINTMENT_BOOKED'
      : 'WALK_IN_CHECKIN';
    let title = visit.scheduledTime
      ? 'Appointment Confirmation'
      : `Ticket ${displayId} Update`;

    if (visit.currentState === 'CALLED') {
      eventType = 'TICKET_CALLED';
      title = `It's Your Turn! Ticket ${displayId}`;
    } else if (visit.currentState === 'IN_SERVICE') {
      eventType = 'VISIT_STARTED';
      title = `Service In Progress — ${displayId}`;
    } else if (visit.currentState === 'COMPLETED') {
      eventType = 'VISIT_COMPLETED_REVIEW';
      title = `Thank You for Visiting ${visit.tenant?.name || ''}`.trim();
    } else if (visit.currentState === 'CANCELLED') {
      eventType = 'VISIT_CANCELLED';
      title = `Booking Cancelled — ${displayId}`;
    } else if (
      visit.currentState === 'MISSED' ||
      visit.currentState === 'NO_SHOW'
    ) {
      eventType = 'VISIT_MISSED';
      title = `Missed Queue Call — ${displayId}`;
    }

    const message =
      `Hi ${visit.customer?.name || 'Customer'}, update for *${serviceName}* (Ticket *${displayId}*).` +
      (statusUrl ? `\n\nLive tracker: ${statusUrl}` : '');

    if (this.notificationOrchestrator) {
      const result = await this.notificationOrchestrator.dispatch(
        visit.tenantId,
        eventType,
        {
          id: visit.id,
          accessToken: visit.accessToken,
          displayId,
          customerName: visit.customer?.name || undefined,
          customerPhone: visit.customer?.phone || undefined,
          customerEmail: (visit.customer as any)?.email || undefined,
          serviceId: visit.serviceId,
          serviceName,
          locationId: visit.locationId,
          locationName: visit.location?.name,
          trackingUrl: statusUrl,
          scheduledTime: visit.scheduledTime
            ? new Date(visit.scheduledTime)
            : undefined,
        },
        {
          title,
          message,
          targetChannel: channel,
          forceWhatsApp: channel === 'WHATSAPP',
        },
      );
      return { success: true, eventType, channels: result.channels };
    }

    if (
      visit.customer?.phone &&
      (channel === 'ALL' || channel === 'WHATSAPP')
    ) {
      await this.sendMessage(visit, message, 'manual_resend');
      return {
        success: true,
        eventType,
        channels: {
          webPush: false,
          email: false,
          activeOnTab: false,
          whatsappSent: true,
          smsSent: false,
        },
      };
    }

    return {
      success: false,
      eventType,
      channels: {
        webPush: false,
        email: false,
        activeOnTab: false,
        whatsappSent: false,
        smsSent: false,
      },
    };
  }

  private getHandler(type: VisitNotificationType) {
    const handlers: Record<
      VisitNotificationType,
      (p: VisitEventPayload) => Promise<void>
    > = {
      VISIT_CREATED: (p) => this.handleVisitCreated(p),
      VISIT_CHECKED_IN: (p) => this.handleVisitCreated(p),
      VISIT_CALLED: (p) => this.handleVisitCalled(p),
      VISIT_STARTED: (p) => this.handleVisitStarted(p),
      VISIT_CANCELLED: (p) => this.handleVisitCancelled(p),
      VISIT_MISSED: (p) => this.handleVisitMissed(p),
      VISIT_COMPLETED: (p) => this.handleVisitCompleted(p),
      VISIT_CSAT: (p) => this.handleVisitCsat(p),
      STEP_ACTIVATED: (p) => this.handleStepActivated(p),
    };
    return handlers[type] ?? null;
  }

  // ─── Phone normalization ────────────────────────────────────────────────────

  /**
   * Normalizes a phone number to the format expected by the WhatsApp API.
   * Strips all non-digit characters. Handles both local and E.164 formats.
   */
  private normalizePhone(phone: string): string {
    return normalizePhoneZA(phone);
  }

  // ─── Shared DB fetch helpers ────────────────────────────────────────────────

  /** Fetches visit with minimal fields common to all notification types. */
  private async fetchVisitBase(visitId: string) {
    return this.prisma.visit.findUnique({
      where: { id: visitId },
      select: {
        id: true,
        tenantId: true,
        locationId: true,
        displayId: true,
        accessToken: true,
        scheduledTime: true,
        waitingStart: true,
        serviceStart: true,
        completedAt: true,
        queueId: true,
        serviceId: true,
        customerId: true,
        createdAt: true,
        currentState: true,
        cancelledBy: true,
        cancelReason: true,
        metadata: true,
        surveySent: true,
        rating: true,
        customer: { select: { name: true, phone: true, email: true } },
        service: {
          select: {
            name: true,
            expectedDuration: true,
            emaExpectedDuration: true,
          },
        },
        queue: { select: { name: true } },
        location: {
          select: { name: true, googlePlaceId: true, timezone: true },
        },
        tenant: {
          select: {
            name: true,
            subdomain: true,
            customPortalDomain: true,
            customPortalDomainStatus: true,
            whatsappConnected: true,
            whatsappInstanceId: true,
            smsConnected: true,
            smsProvider: true,
            enableSmartReviews: true,
            reviewWaitThresholdMins: true,
            subscriptions: {
              where: { status: { in: ['ACTIVE', 'TRIAL', 'PAST_DUE'] } },
              include: { plan: true },
            },
          },
        },
      },
    });
  }

  /** Returns false and logs the reason if the visit is not eligible for messaging. */
  private canSendMessage(
    visit: Awaited<ReturnType<typeof this.fetchVisitBase>>,
    type: string,
  ): visit is NonNullable<typeof visit> {
    if (!visit) {
      this.logger.debug(`${type}: visit not found`);
      return false;
    }
    if (visit.currentState === 'PENDING_PAYMENT') {
      this.logger.debug(
        `${type}: visit ${visit.id} is PENDING_PAYMENT, withholding confirmation message until paid.`,
      );
      return false;
    }
    // If NotificationOrchestrator is present, it handles per-channel eligibility (Web Push, Email, WhatsApp, SMS)
    if (this.notificationOrchestrator) {
      return true;
    }
    const hasWhatsapp =
      visit.tenant?.whatsappConnected && visit.tenant?.whatsappInstanceId;
    if (!hasWhatsapp) {
      this.logger.debug(
        `${type}: Messaging not connected for tenant ${visit.tenantId}`,
      );
      return false;
    }
    if (!visit.customer?.phone) {
      this.logger.debug(`${type}: no customer phone for visit ${visit.id}`);
      return false;
    }
    return true;
  }

  /** Helper to dispatch via omnichannel orchestrator, falling back to legacy sendMessage only if orchestrator is unavailable/errors */
  private async dispatchOrFallback(
    visit: NonNullable<Awaited<ReturnType<typeof this.fetchVisitBase>>>,
    eventType: NotificationEventType,
    title: string,
    message: string,
    legacyType: string,
    extraContext: Partial<{
      stageTemplateId: string;
      currentStageName: string;
      queuePosition: number;
      estimatedWaitMinutes: number;
      trackingUrl: string;
    }> = {},
    qrDataUrl?: string,
  ): Promise<void> {
    const statusUrl = extraContext.trackingUrl || this.buildTrackingUrl(visit);

    if (this.notificationOrchestrator) {
      try {
        const res = await this.notificationOrchestrator.dispatch(
          visit.tenantId,
          eventType,
          {
            id: visit.id,
            accessToken: visit.accessToken,
            displayId: visit.displayId || undefined,
            customerName: visit.customer?.name || undefined,
            customerPhone: visit.customer?.phone || undefined,
            customerEmail: (visit.customer as any)?.email || undefined,
            serviceId: visit.serviceId,
            serviceName: visit.service?.name,
            locationId: visit.locationId,
            locationName: visit.location?.name,
            trackingUrl: statusUrl,
            scheduledTime: visit.scheduledTime
              ? new Date(visit.scheduledTime)
              : undefined,
            stageTemplateId: extraContext.stageTemplateId,
            currentStageName: extraContext.currentStageName,
            queuePosition: extraContext.queuePosition,
            estimatedWaitMinutes: extraContext.estimatedWaitMinutes,
          },
          {
            title,
            message,
          },
        );
        if (res?.success) return;
      } catch (err: any) {
        this.logger.warn(
          `Omnichannel dispatch failed for ${eventType}, checking legacy fallback: ${err?.message}`,
        );
      }
    }

    const hasLegacy =
      (visit.tenant?.whatsappConnected && visit.tenant?.whatsappInstanceId) ||
      visit.tenant?.smsConnected;
    if (hasLegacy && visit.customer?.phone) {
      await this.sendMessage(visit, message, legacyType, qrDataUrl);
    }
  }

  /** Centralized send function that uses Whatsapp or SMS based on config */
  private async sendMessage(
    visit: NonNullable<Awaited<ReturnType<typeof this.fetchVisitBase>>>,
    message: string,
    type: string,
    qrDataUrl?: string,
  ): Promise<void> {
    const hasWhatsapp =
      visit.tenant?.whatsappConnected && visit.tenant?.whatsappInstanceId;

    let result: any = { success: false, error: 'No provider attempted' };
    let channel: CommunicationChannel = CommunicationChannel.WHATSAPP;

    if (hasWhatsapp) {
      channel = CommunicationChannel.WHATSAPP;
      if (qrDataUrl) {
        try {
          const qrBase64 = qrDataUrl.split(',')[1] || qrDataUrl;
          result = await this.whatsappService.sendMediaMessage(
            visit.tenant.whatsappInstanceId!,
            visit.customer.phone!,
            qrBase64,
            'image',
            message,
          );
        } catch (err: any) {
          this.logger.warn(
            `WhatsApp QR send failed (${err.message}), falling back to text`,
          );
          result = await this.whatsappService.sendMessage(
            visit.tenant.whatsappInstanceId!,
            visit.customer.phone!,
            message,
          );
        }
      } else {
        result = await this.whatsappService.sendMessage(
          visit.tenant.whatsappInstanceId!,
          visit.customer.phone!,
          message,
        );
      }
    }

    await this.communicationLogService.log({
      tenantId: visit.tenantId,
      channel,
      type,
      recipient: visit.customer.phone!,
      body: message,
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: hasWhatsapp ? 'evolution' : visit.tenant.smsProvider || 'sms',
      providerId: result.providerId,
      errorMessage: result.error,
    });

    if (!result.success) {
      try {
        const existingMeta = (visit.metadata as Record<string, any>) || {};
        await this.prisma.visit.update({
          where: { id: visit.id },
          data: {
            metadata: {
              ...existingMeta,
              whatsappDeliveryFailed: true,
              whatsappError: result.error || 'Failed to send message',
              whatsappFailedAt: new Date().toISOString(),
            },
          },
        });
      } catch (err: any) {
        this.logger.warn(
          `Failed to update visit metadata on message failure: ${err?.message}`,
        );
      }
    } else {
      const existingMeta = (visit.metadata as Record<string, any>) || {};
      if (existingMeta.whatsappDeliveryFailed) {
        try {
          const {
            whatsappDeliveryFailed,
            whatsappError,
            whatsappFailedAt,
            ...cleanMeta
          } = existingMeta;
          await this.prisma.visit.update({
            where: { id: visit.id },
            data: { metadata: cleanMeta },
          });
        } catch {
          // non-critical
        }
      }
    }
  }

  /** Builds the Qmova watermark based on the tenant's subscription plan. */
  private buildWatermark(
    visit: NonNullable<Awaited<ReturnType<typeof this.fetchVisitBase>>>,
  ): string {
    const sub = visit.tenant.subscriptions;
    let planFeatures: Record<string, unknown> = {};
    try {
      planFeatures =
        typeof sub?.plan?.features === 'string'
          ? (JSON.parse(sub.plan.features) as Record<string, unknown>)
          : ((sub?.plan?.features as Record<string, unknown>) ?? {});
    } catch {
      /* ignore */
    }

    const hasCustomBranding =
      sub?.status === 'TRIAL' || planFeatures.customBranding === true;
    return hasCustomBranding ? '' : '\n\nPowered by Qmova';
  }

  // ─── Handlers ────────────────────────────────────────────────────────────────

  /**
   * VISIT_CREATED: Sends a queue-joined confirmation with position, ETA, and a
   * QR code linking to the customer's live status page.
   *
   * ETA uses `service.expectedDuration` (from DB) per person ahead — not a
   * hardcoded constant.
   */
  private async handleVisitCreated(payload: VisitEventPayload): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_CREATED')) return;

    const locationText = visit.location?.name
      ? ` at ${visit.location.name}`
      : '';
    const serviceName = visit.service?.name || 'the service';
    const displayId = visit.displayId || payload.displayId || 'Unknown';
    // Use actual service duration for ETA, default to 10 only if unset
    const perPersonMins =
      visit.service?.emaExpectedDuration ??
      visit.service?.expectedDuration ??
      10;

    const watermark = this.buildWatermark(visit);

    const statusUrl = this.buildTrackingUrl(visit);
    const linkText = statusUrl ? `\n\nTrack your status: ${statusUrl}` : '';

    let message: string;
    let queuePosition = 1;
    let estimatedWaitMinutes = 0;

    if (visit.scheduledTime) {
      // Scheduled appointment confirmation
      const formattedDate = new Intl.DateTimeFormat('en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: visit.location?.timezone || 'UTC',
      }).format(new Date((visit as any).scheduledTime));

      message =
        (await this.templateService.renderWhatsAppForWorkspace(
          visit.tenantId,
          'appointment_created',
          {
            name: visit.customer?.name || 'Customer',
            service_name: serviceName,
            location_name: visit.location?.name || '',
            date: formattedDate,
            token: displayId,
            link: statusUrl || '',
          },
        )) + watermark;
    } else {
      // Walk-in: calculate queue position and ETA
      if (visit.queueId) {
        const peopleAhead = await this.prisma.visit.count({
          where: {
            queueId: visit.queueId,
            currentState: 'WAITING',
            createdAt: { lt: visit.createdAt },
          },
        });
        queuePosition = peopleAhead + 1;
        estimatedWaitMinutes = peopleAhead * perPersonMins;
        message =
          (await this.templateService.renderWhatsAppForWorkspace(
            visit.tenantId,
            'queue_joined',
            {
              name: visit.customer?.name || 'Customer',
              position: queuePosition,
              queue_name: visit.queue?.name || serviceName,
              wait_time: estimatedWaitMinutes,
              link: statusUrl || '',
            },
            (visit.customer as any)?.preferredLanguage || 'en',
          )) + watermark;
      } else {
        message =
          (await this.templateService.renderWhatsAppForWorkspace(
            visit.tenantId,
            'queue_joined',
            {
              name: visit.customer?.name || 'Customer',
              position: 1,
              queue_name: serviceName,
              wait_time: 0,
              link: statusUrl || '',
            },
          )) + watermark;
      }
    }

    // Attempt to send QR code image if there's a status URL
    let qrDataUrl: string | undefined = undefined;
    if (statusUrl) {
      try {
        qrDataUrl = await QRCode.toDataURL(statusUrl);
      } catch (err: any) {
        this.logger.warn(`VISIT_CREATED QR generation failed (${err.message})`);
      }
    }

    await this.dispatchOrFallback(
      visit,
      visit.scheduledTime ? 'APPOINTMENT_BOOKED' : 'WALK_IN_CHECKIN',
      visit.scheduledTime
        ? 'Appointment Confirmed'
        : `Ticket ${displayId} Registered`,
      message,
      'queue_joined',
      {
        queuePosition,
        estimatedWaitMinutes,
        trackingUrl: statusUrl || undefined,
      },
      qrDataUrl,
    );
  }

  /** VISIT_CALLED: "It's your turn" notification. */
  private async handleVisitCalled(payload: VisitEventPayload): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_CALLED')) return;

    const statusUrl = this.buildTrackingUrl(visit);
    const displayId = visit.displayId || payload.displayId || 'Unknown';
    const message = await this.templateService.renderWhatsAppForWorkspace(
      visit.tenantId,
      'visit_called',
      {
        name: visit.customer?.name || 'Customer',
        token: displayId,
        service_name: visit.service?.name || 'your service',
      },
      (visit.customer as any)?.preferredLanguage || 'en',
    );

    await this.dispatchOrFallback(
      visit,
      'TICKET_CALLED',
      `It's Your Turn! Ticket ${displayId}`,
      message,
      'visit_called',
      { trackingUrl: statusUrl },
    );
  }

  /** VISIT_STARTED: "Your service has begun" notification. */
  private async handleVisitStarted(payload: VisitEventPayload): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_STARTED')) return;

    const watermark = this.buildWatermark(visit);
    const displayId = visit.displayId || payload.displayId || 'Unknown';
    const serviceName = visit.service?.name || 'your service';
    const locationName = visit.location?.name || visit.tenant?.name || '';

    const statusUrl = this.buildTrackingUrl(visit);

    // Find the first active/pending step to give the customer direction
    const activeStep = await this.prisma.visitStep.findFirst({
      where: {
        visitId: visit.id,
        status: { in: ['ACTIVE', 'PENDING', 'QUEUED'] },
      },
      select: {
        id: true,
        name: true,
        stepOrder: true,
        templateStep: {
          select: { customerInstruction: true },
        },
      },
      orderBy: { stepOrder: 'asc' },
    });

    let stepGuidance = '';
    if (activeStep?.templateStep?.customerInstruction) {
      stepGuidance = `\n\n📋 *Step ${activeStep.stepOrder}: ${activeStep.name}*\n${activeStep.templateStep.customerInstruction}`;
    } else if (activeStep) {
      stepGuidance = `\n\n📋 *Current Step:* ${activeStep.name}`;
    }

    const locationText = locationName ? ` at *${locationName}*` : '';
    const linkText = statusUrl ? `\n\n🔗 Track your journey: ${statusUrl}` : '';

    const message =
      `🟢 *Your service has started!*\n\n` +
      `Hi ${visit.customer?.name || 'Customer'}, your visit for *${serviceName}*${locationText} has now begun.` +
      `\n\n🎫 Ticket: *${displayId}*` +
      stepGuidance +
      linkText +
      watermark;

    await this.dispatchOrFallback(
      visit,
      'VISIT_STARTED',
      `Service Started — Ticket ${displayId}`,
      message,
      'visit_started',
      { currentStageName: activeStep?.name },
    );
  }

  /** VISIT_CANCELLED: Cancellation notification. */
  private async handleVisitCancelled(
    payload: VisitEventPayload & {
      cancelledBy?: string;
      cancelReason?: string;
      customMessage?: string;
      refundApplicable?: boolean;
    },
  ): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_CANCELLED')) return;

    const displayId = visit.displayId || payload.displayId || 'Unknown';
    const baseMsg = await this.templateService.renderWhatsAppForWorkspace(
      visit.tenantId,
      'visit_cancelled',
      {
        name: visit.customer?.name || 'Customer',
        token: displayId,
        service_name: visit.service?.name || 'the service',
      },
      (visit.customer as any)?.preferredLanguage || 'en',
    );

    const isCustomerCancelled =
      payload.cancelledBy === 'CUSTOMER' ||
      (visit as any).cancelledBy === 'CUSTOMER' ||
      (visit.metadata as any)?.cancellation?.cancelledBy === 'CUSTOMER';

    const defaultReason = isCustomerCancelled
      ? 'Cancelled by customer'
      : 'Cancelled by staff';

    let reason = payload.cancelReason || visit.cancelReason || defaultReason;

    if (isCustomerCancelled && reason === 'Cancelled by staff') {
      reason = 'Cancelled by customer';
    }
    const notes = payload.customMessage;
    const isRefund =
      payload.refundApplicable !== undefined
        ? payload.refundApplicable
        : (visit.metadata as any)?.cancellation?.refundApplicable;
    const refundText = isRefund
      ? '✅ Refund applicable and is being processed.'
      : 'No refund applicable.';

    let detailsMsg = `\n\n📌 *Reason:* ${reason}`;
    if (notes && notes !== reason) {
      detailsMsg += `\n📝 *Notes:* ${notes}`;
    }
    detailsMsg += `\n💳 *Refund Status:* ${refundText}`;

    await this.dispatchOrFallback(
      visit,
      'VISIT_CANCELLED',
      `Visit Cancelled — Ticket ${displayId}`,
      baseMsg + detailsMsg,
      'visit_cancelled',
    );
  }

  /** VISIT_MISSED: Missed turn notification. */
  private async handleVisitMissed(payload: VisitEventPayload): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_MISSED')) return;

    const displayId = visit.displayId || payload.displayId || 'Unknown';
    const message = await this.templateService.renderWhatsAppForWorkspace(
      visit.tenantId,
      'visit_missed',
      {
        name: visit.customer?.name || 'Customer',
        token: displayId,
        service_name: visit.service?.name || 'the service',
      },
      (visit.customer as any)?.preferredLanguage || 'en',
    );

    await this.dispatchOrFallback(
      visit,
      'VISIT_MISSED',
      `Missed Appointment / Turn — Ticket ${displayId}`,
      message,
      'visit_missed',
    );
  }

  /**
   * VISIT_COMPLETED: Post-Visit CSAT & Recovery.
   * When the workspace has it switched on, every completed visit gets the same
   * 1–5 rating ask, plus the branch's Google review link when a Place ID is set.
   * The ask never depends on how long the customer waited. A wait over the
   * workspace threshold alerts the manager privately instead.
   *
   * Also sets the chat session to step 20 so the chatbot knows to expect a
   * rating response. Phone normalization is consistent with the chatbot's
   * own session lookup.
   */
  private async handleVisitCompleted(
    payload: VisitEventPayload,
  ): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_COMPLETED')) return;

    const watermark = this.buildWatermark(visit);
    let message =
      (await this.templateService.renderWhatsAppForWorkspace(
        visit.tenantId,
        'visit_completed',
        {
          name: visit.customer?.name || 'Customer',
        },
      )) + watermark;
    const shouldRequestRating = !!visit.tenant.enableSmartReviews;

    if (shouldRequestRating) {
      message += buildReviewAsk(visit.location?.googlePlaceId);
      await this.alertManagerOnLongWait(visit);
    }

    await this.dispatchOrFallback(
      visit,
      'VISIT_COMPLETED_REVIEW',
      `Visit Completed — Thank You!`,
      message,
      'visit_completed',
    );

    if (shouldRequestRating && visit.customer?.phone) {
      // Set chat session to step 20 so the chatbot awaits a rating reply.
      try {
        const normalizedPhone = this.normalizePhone(visit.customer.phone);
        await this.prisma.chatSession.upsert({
          where: {
            tenantId_phone: {
              tenantId: visit.tenantId,
              phone: normalizedPhone,
            },
          },
          update: { step: 20, context: { locationId: visit.locationId } },
          create: {
            tenantId: visit.tenantId,
            phone: normalizedPhone,
            step: 20,
            context: { locationId: visit.locationId },
          },
        });
      } catch (err: any) {
        this.logger.error(
          `VISIT_COMPLETED: failed to set chat session step 20 — ${err.message}`,
        );
      }
    }
  }

  /** Private Inbox alert for the manager when the customer waited past the workspace threshold. Never blocks the customer message. */
  private async alertManagerOnLongWait(
    visit: NonNullable<Awaited<ReturnType<typeof this.fetchVisitBase>>>,
  ): Promise<void> {
    const waitMins = waitMinutes(visit.waitingStart, visit.serviceStart);
    const thresholdMins =
      visit.tenant.reviewWaitThresholdMins ?? DEFAULT_LONG_WAIT_MINS;
    if (waitMins === null || waitMins <= thresholdMins) return;

    try {
      await raiseRecoveryAlert(
        this.prisma,
        {
          tenantId: visit.tenantId,
          customerPhone: visit.customer?.phone,
          visitId: visit.id,
          body: longWaitAlertBody({
            customerName: visit.customer?.name,
            displayId: visit.displayId,
            waitMins,
            thresholdMins,
          }),
        },
        this.realtime,
      );
    } catch (err: any) {
      this.logger.error(
        `VISIT_COMPLETED: failed to file long-wait alert for visit ${visit.id} — ${err?.message}`,
      );
    }
  }

  private async handleVisitCsat(payload: VisitEventPayload) {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_CSAT')) return;

    if (visit.surveySent || visit.rating) {
      this.logger.log(
        `VISIT_CSAT: skipping for ${visit.id} — survey already sent or rating already exists`,
      );
      return;
    }

    // Check if a ReviewRequest was sent to this customer in the last 30 days
    const recentRequest = await this.prisma.reviewRequest.findFirst({
      where: {
        tenantId: visit.tenantId,
        customerId: visit.customerId,
        sentAt: {
          gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 days
        },
      },
    });

    if (recentRequest) {
      this.logger.log(
        `VISIT_CSAT: skipping for ${visit.id} — customer already asked for review recently`,
      );
      return;
    }

    const location = await this.prisma.location.findUnique({
      where: { id: visit.locationId },
      select: { googlePlaceId: true },
    });

    let reviewLink = '';
    if (location?.googlePlaceId) {
      reviewLink = `\n\nOr leave us a review directly on Google: https://search.google.com/local/writereview?placeid=${location.googlePlaceId}`;
    }

    const message = `Hi ${visit.customer.name}, it's been a little while since your visit. 🌟 *How did we do?*\n\nPlease reply with a number from *1 to 5* to rate your experience (5 being excellent). Your feedback is very important to us!${reviewLink}`;

    await this.sendMessage(visit, message, 'visit_csat');

    await this.prisma.reviewRequest.create({
      data: {
        tenantId: visit.tenantId,
        visitId: visit.id,
        customerId: visit.customerId,
        status: 'SENT',
        sentAt: new Date(),
      },
    });

    await this.prisma.visit.update({
      where: { id: visit.id },
      data: { surveySent: true },
    });

    try {
      const normalizedPhone = this.normalizePhone(visit.customer.phone!);
      await this.prisma.chatSession.upsert({
        where: {
          tenantId_phone: {
            tenantId: visit.tenantId,
            phone: normalizedPhone,
          },
        },
        update: { step: 20, context: { locationId: visit.locationId } },
        create: {
          tenantId: visit.tenantId,
          phone: normalizedPhone,
          step: 20,
          context: { locationId: visit.locationId },
        },
      });
    } catch (err: any) {
      this.logger.error(
        `VISIT_CSAT: failed to set chat session step 20 — ${err.message}`,
      );
    }
  }

  private async handleStepActivated(payload: VisitEventPayload) {
    const stepIdToLoad = payload.visitStepId || (payload as any).stepId;
    if (!stepIdToLoad) return;

    const step = await this.prisma.visitStep.findUnique({
      where: { id: stepIdToLoad },
      include: { templateStep: true },
    });

    if (!step) return;

    // NOTIFICATION, FORM, ORDER, and PAYMENT steps proactively message the customer upon activation,
    // OR if the step template explicitly requires it via notifyCustomerOnActivation.
    const isPaymentStep =
      step.templateStep.type === 'PAYMENT' || step.type === 'PAYMENT';

    const shouldNotify =
      step.templateStep.type === 'NOTIFICATION' ||
      step.templateStep.type === 'FORM' ||
      step.templateStep.type === 'ORDER' ||
      isPaymentStep ||
      step.templateStep.notifyCustomerOnActivation;

    if (!shouldNotify) return;

    const visit = await this.fetchVisitBase(step.visitId);
    if (!this.canSendMessage(visit, 'STEP_ACTIVATED')) return;

    const appBase = this.buildPortalBaseUrl(visit.tenant);
    const statusUrl = this.buildTrackingUrl(visit);

    // Resolve the message — priority: notificationTemplate > customerInstruction > FORM/PAYMENT URL > generic
    let rawTemplate =
      step.templateStep.notificationTemplate ||
      step.templateStep.customerInstruction ||
      '';

    if (!rawTemplate) {
      if (step.templateStep.type === 'FORM') {
        rawTemplate = `Hi {{customer_name}}, please complete the required form to proceed: ${appBase}/form/${visit.accessToken}/${step.id}`;
      } else if (step.templateStep.type === 'ORDER') {
        rawTemplate = `Hi {{customer_name}}, your menu is ready! 🛒 Please select and place your order for *{{step_name}}* at {{business_name}}:\n${statusUrl}`;
      } else if (isPaymentStep) {
        const dueAmount =
          step.amountCharged || step.templateStep.stepPrice || 0;
        let payUrl = statusUrl;
        if (dueAmount > 0 && this.prisma.bookingPayment?.findFirst) {
          let pendingPay = await this.prisma.bookingPayment.findFirst({
            where: { visitId: visit.id, status: 'PENDING' },
            orderBy: { createdAt: 'desc' },
          });
          if (!pendingPay && this.prisma.bookingPayment?.create) {
            pendingPay = await this.prisma.bookingPayment.create({
              data: {
                tenantId: visit.tenantId,
                visitId: visit.id,
                amount: dueAmount,
                currency: step.templateStep.stepPriceCurrency || 'ZAR',
                method: 'ONLINE',
                status: 'PENDING',
                description: `Stage payment: ${step.name}`,
              } as any,
            });
          }
          if (pendingPay?.id) {
            payUrl = `${appBase}/pay/${pendingPay.id}`;
          }
        }
        const amountStr = dueAmount
          ? `Amount: *${step.templateStep.stepPriceCurrency || 'ZAR'} ${(dueAmount / 100).toFixed(2)}*\n\n`
          : '';
        rawTemplate = `Hi {{customer_name}}, payment is required for *{{step_name}}* at {{business_name}}.\n\n${amountStr}💳 Pay securely online:\n${payUrl}`;
      } else {
        rawTemplate = `Hi {{customer_name}}, your visit has advanced to *{{step_name}}* at {{business_name}}.`;
      }
    }

    // Substitute template variables
    const locationHint =
      (step.templateStep as any).customerView?.locationHint ||
      step.templateStep.locationDescription ||
      visit.location?.name ||
      '';

    let etaStr = '';
    if (visit.queueId) {
      const ahead = await this.prisma.visit.count({
        where: {
          queueId: visit.queueId,
          currentState: { in: ['WAITING', 'CHECKED_IN'] },
          createdAt: { lt: visit.createdAt },
        },
      });
      const perMins =
        visit.service?.emaExpectedDuration ??
        visit.service?.expectedDuration ??
        10;
      etaStr = String(Math.max(1, ahead * perMins));
    }

    const message = rawTemplate
      .replace(/\{\{customer_name\}\}/g, visit.customer?.name || 'Customer')
      .replace(/\{\{step_name\}\}/g, step.name)
      .replace(/\{\{business_name\}\}/g, visit.tenant?.name || 'Us')
      .replace(
        /\{\{ticket_number\}\}/g,
        visit.displayId || visit.id.slice(-6).toUpperCase(),
      )
      .replace(/\{\{location\}\}/g, locationHint)
      .replace(/\{\{eta_minutes\}\}/g, etaStr);

    const linkSuffix = statusUrl
      ? `\n\n🔗 View your journey: ${statusUrl}`
      : '';

    const stageEventType: NotificationEventType =
      step.templateStep.type === 'FORM'
        ? 'FORM_REQUIRED'
        : isPaymentStep
          ? 'PAYMENT_REQUIRED'
          : 'STAGE_TRANSITION';

    await this.dispatchOrFallback(
      visit,
      stageEventType,
      `${step.name} — Next Step`,
      message.trim() + linkSuffix,
      'step_activated',
      {
        stageTemplateId: step.templateStepId,
        currentStageName: step.name,
      },
    );
  }
}
