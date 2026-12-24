import {
  Injectable,
  Logger,
  Inject,
  forwardRef,
  Optional,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import {
  CommunicationLogService,
  CommunicationChannel,
  CommunicationStatus,
} from './logging/communication-log.service';
import { TemplateService } from './templates/template.service';
import { normalizePhoneZA } from '../utils/phone.util';
import { hasWhatsApp } from '../whatsapp/whatsapp-provider';
import { queuePlace } from '../visit/queue-place';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import type { NotificationEventType } from '../notifications/notification-orchestrator.service';
import { resolveTenantPortalBaseUrl, takesOnlinePayments } from '@yq/shared';
import { RealtimeBus } from '../events/realtime.bus';
import {
  ASKED_FOR_RATING,
  DEFAULT_LONG_WAIT_MINS,
  buildReviewAsk,
  googleReviewUrl,
  longWaitAlertBody,
  raiseRecoveryAlert,
  waitMinutes,
} from './csat-recovery';
import { branchMoment } from '../utils/branch-time';
import { formatMoney } from '../utils/money';
import { payLink } from '../tenant-payments/pay-link';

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
  | 'STEP_ACTIVATED';

/** Minimal payload shape from the outbox event. */
interface VisitEventPayload {
  visitId?: string;
  tenantId?: string;
  displayId?: string;
  visitStepId?: string;
  /** CHAT: the customer did it on WhatsApp and was answered there. */
  source?: string;
}

/**
 * VisitNotificationService — single source of truth for all visit-triggered
 * WhatsApp notifications.
 *
 * Design principles:
 * - Each notification type is independently try/caught; a failing "called"
 *   handler cannot affect the "created" handler.
 * - Place in line and wait come from `queuePlace`, the same as every screen.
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
      throw new NotFoundException('Visit not found');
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
          resend: true,
        },
      );
      return { success: true, eventType, channels: result.channels };
    }

    if (
      visit.customer?.phone &&
      (channel === 'ALL' || channel === 'WHATSAPP')
    ) {
      await this.sendMessage(visit, message, 'manual_resend', eventType);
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
      VISIT_CHECKED_IN: (p) => this.handleVisitCheckedIn(p),
      VISIT_CALLED: (p) => this.handleVisitCalled(p),
      VISIT_STARTED: (p) => this.handleVisitStarted(p),
      VISIT_CANCELLED: (p) => this.handleVisitCancelled(p),
      VISIT_MISSED: (p) => this.handleVisitMissed(p),
      VISIT_COMPLETED: (p) => this.handleVisitCompleted(p),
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
        priority: true,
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
            whatsappProvider: true,
            metaCloudPhoneNumberId: true,
            smsConnected: true,
            smsProvider: true,
            enableSmartReviews: true,
            reviewWaitThresholdMins: true,
            emailSettings: { select: { googleReviewUrl: true } },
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
    if (!hasWhatsApp(visit.tenant)) {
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

    if (hasWhatsApp(visit.tenant) && visit.customer?.phone) {
      await this.sendMessage(visit, message, legacyType, eventType);
    }
  }

  /** Direct WhatsApp send, for messages that do not go through the orchestrator. */
  private async sendMessage(
    visit: NonNullable<Awaited<ReturnType<typeof this.fetchVisitBase>>>,
    message: string,
    type: string,
    eventType: NotificationEventType,
  ): Promise<void> {
    const result = await this.whatsappService.sendToTenant(
      visit.tenantId,
      visit.customer.phone!,
      message,
      {
        eventType,
        ticketId: visit.id,
        fallbackEmail: visit.customer.email || undefined,
        templateParameters: {
          customer_name: visit.customer.name || undefined,
          location: visit.location?.name || undefined,
          ticket: visit.displayId || undefined,
          link: this.buildTrackingUrl(visit),
        },
      },
    );

    await this.communicationLogService.log({
      tenantId: visit.tenantId,
      channel: CommunicationChannel.WHATSAPP,
      type,
      recipient: visit.customer.phone!,
      body: message,
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: result.provider.toLowerCase(),
      providerId: result.providerId,
      errorMessage: result.reason || result.error,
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
              whatsappError: result.reason || 'Failed to send message',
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
   * VISIT_CREATED: Sends a queue-joined confirmation with position, ETA and a
   * link to the customer's live status page.
   *
   * ETA uses `service.expectedDuration` (from DB) per person ahead — not a
   * hardcoded constant.
   */
  private async handleVisitCreated(payload: VisitEventPayload): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_CREATED')) return;
    if (
      (visit.metadata as { confirmedInChat?: boolean } | null)?.confirmedInChat
    )
      return;
    // Checked in by the time this runs: that has its own message.
    if (visit.currentState === 'CHECKED_IN') return;
    await this.sendTicket(visit, payload);
  }

  /** VISIT_CHECKED_IN: a booking became a place in the line. */
  private async handleVisitCheckedIn(
    payload: VisitEventPayload,
  ): Promise<void> {
    if (payload.source === 'CHAT') return;
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_CHECKED_IN')) return;
    await this.sendTicket(visit, payload);
  }

  /** The booking and its time, or the ticket and the place in the line. */
  private async sendTicket(
    visit: NonNullable<Awaited<ReturnType<typeof this.fetchVisitBase>>>,
    payload: VisitEventPayload,
  ): Promise<void> {
    const booked =
      visit.scheduledTime &&
      ['CREATED', 'SCHEDULED'].includes(visit.currentState);

    const locationText = visit.location?.name
      ? ` at ${visit.location.name}`
      : '';
    const serviceName = visit.service?.name || 'the service';
    const displayId = visit.displayId || payload.displayId || 'Unknown';
    const watermark = this.buildWatermark(visit);

    const statusUrl = this.buildTrackingUrl(visit);
    const linkText = statusUrl ? `\n\nTrack your status: ${statusUrl}` : '';

    let message: string;
    let queuePosition = 1;
    let estimatedWaitMinutes = 0;

    if (booked) {
      message =
        (await this.templateService.renderWhatsAppForWorkspace(
          visit.tenantId,
          'appointment_created',
          {
            name: visit.customer?.name || 'Customer',
            service_name: serviceName,
            location_name: visit.location?.name || '',
            date: branchMoment(visit.scheduledTime!, visit.location?.timezone),
            token: displayId,
            link: statusUrl || '',
          },
        )) + watermark;
    } else {
      // Walk-in: calculate queue position and ETA
      if (visit.queueId) {
        const place = await queuePlace(this.prisma, visit);
        queuePosition = place.position;
        estimatedWaitMinutes = place.waitMinutes;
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

    await this.dispatchOrFallback(
      visit,
      booked ? 'APPOINTMENT_BOOKED' : 'WALK_IN_CHECKIN',
      booked ? 'Appointment Confirmed' : `Ticket ${displayId} Registered`,
      message,
      'queue_joined',
      {
        queuePosition,
        estimatedWaitMinutes,
        trackingUrl: statusUrl || undefined,
      },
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
      reasonCategory?: string;
      refundApplicable?: boolean;
    },
  ): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.canSendMessage(visit, 'VISIT_CANCELLED')) return;
    if (payload.reasonCategory === 'CHAT') return;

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

    const cancellation = (
      visit.metadata as {
        cancellation?: { cancelledBy?: string; refundApplicable?: boolean };
      } | null
    )?.cancellation;
    const byCustomer = [
      payload.cancelledBy,
      visit.cancelledBy,
      cancellation?.cancelledBy,
    ].includes('CUSTOMER');
    // "Cancelled by staff" and the like say nothing the message has not said.
    const reason = [payload.cancelReason || visit.cancelReason].find(
      (r) => r && !byCustomer && !/^cancelled by /i.test(r),
    );
    const detailsMsg = [
      reason && `Reason: ${reason}`,
      payload.customMessage !== reason && payload.customMessage,
      (payload.refundApplicable ?? cancellation?.refundApplicable) &&
        'Your payment will be refunded.',
    ]
      .filter(Boolean)
      .map((line) => `\n${line}`)
      .join('');

    await this.dispatchOrFallback(
      visit,
      'VISIT_CANCELLED',
      `Visit Cancelled — Ticket ${displayId}`,
      detailsMsg ? `${baseMsg}\n${detailsMsg}` : baseMsg,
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
   * This is the only place that asks.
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
      message += buildReviewAsk(googleReviewUrl(visit));
      await this.alertManagerOnLongWait(visit);
    }

    await this.dispatchOrFallback(
      visit,
      'VISIT_COMPLETED_REVIEW',
      `Visit Completed — Thank You!`,
      message,
      'visit_completed',
    );

    if (shouldRequestRating) await this.expectRating(visit);
  }

  /**
   * Remembers that we asked, so a "4" sent back lands on this visit. Someone
   * who is talking to the team stays with the team.
   */
  private async expectRating(
    visit: NonNullable<Awaited<ReturnType<typeof this.fetchVisitBase>>>,
  ): Promise<void> {
    if (!visit.customer?.phone) return;
    try {
      const key = {
        tenantId: visit.tenantId,
        phone: this.normalizePhone(visit.customer.phone),
      };
      const session = await this.prisma.chatSession.findUnique({
        where: { tenantId_phone: key },
      });
      const context = {
        ...((session?.context as { isHumanPaused?: boolean } | null)
          ?.isHumanPaused
          ? (session!.context as object)
          : {}),
        visitId: visit.id,
      };
      await this.prisma.chatSession.upsert({
        where: { tenantId_phone: key },
        update: { step: ASKED_FOR_RATING, context },
        create: { ...key, step: ASKED_FOR_RATING, context },
      });
      await this.prisma.visit.update({
        where: { id: visit.id },
        data: { surveySent: true },
      });
      await this.prisma.reviewRequest.create({
        data: {
          tenantId: visit.tenantId,
          visitId: visit.id,
          customerId: visit.customerId,
          status: 'SENT',
        },
      });
    } catch (err: any) {
      this.logger.error(
        `VISIT_COMPLETED: could not note the rating request for ${visit.id}: ${err.message}`,
      );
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
        rawTemplate = `Hi {{customer_name}}, please pay for *{{step_name}}* at {{business_name}}.`;
        const account = await this.prisma.tenantPaymentAccount.findUnique({
          where: { tenantId: visit.tenantId },
        });
        const link = await payLink(
          this.prisma,
          visit.tenantId,
          visit.id,
          step.id,
        ).catch(() => null);
        if (link) {
          rawTemplate =
            `Hi {{customer_name}}, please pay *${formatMoney(link.amount, link.currency)}* for *{{step_name}}* at {{business_name}}.\n\n` +
            (takesOnlinePayments(account)
              ? `Pay here, or at the desk:\n${link.url}`
              : 'Please pay at the desk.');
        }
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
      const { waitMinutes } = await queuePlace(this.prisma, visit);
      etaStr = String(Math.max(1, waitMinutes));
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
