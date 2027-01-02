import {
  Injectable,
  Logger,
  Inject,
  forwardRef,
  Optional,
  NotFoundException,
} from '@nestjs/common';
import {
  asksForRatings,
  planLook,
  showsPoweredBy,
  takesOnlinePayments,
} from '@yq/shared';
import { PrismaService } from '../prisma/prisma.service';
import { normalizePhoneZA } from '../utils/phone.util';
import { portalUrl, ticketUrl } from '../utils/portal-url';
import { queuePlace } from '../visit/queue-place';
import { isCalledNow } from '../visit/called-marker';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import type {
  DispatchPayload,
  DispatchTicketContext,
  NotificationEventType,
} from '../notifications/notification-orchestrator.service';
import { RealtimeBus } from '../events/realtime.bus';
import { refundRequestAlertBody } from '../visit/customer-cancel';
import {
  ASKED_FOR_RATING,
  DEFAULT_LONG_WAIT_MINS,
  googleReviewUrl,
  longWaitAlertBody,
  raiseRecoveryAlert,
  waitMinutes,
} from './csat-recovery';
import { formatMoney } from '../utils/money';
import { amountToAsk, payLink } from '../tenant-payments/pay-link';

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
  stepId?: string;
  /** CHAT: the customer did it on WhatsApp and was answered there. */
  source?: string;
  /** Nothing to tell: one of a series that was announced already. */
  quiet?: boolean;
}

const BOOKED_STATES = ['CREATED', 'SCHEDULED'];

/**
 * Tells customers what happens to their visit. This decides if there is
 * something to say and collects the facts; the words live in `@yq/shared`
 * (or are the owner's own) and the orchestrator picks the channels.
 */
@Injectable()
export class VisitNotificationService {
  private readonly logger = new Logger(VisitNotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => NotificationOrchestratorService))
    private readonly orchestrator: NotificationOrchestratorService,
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

  /** Staff press "Send again": the message that fits where the visit is now. */
  async resendForVisit(
    visitId: string,
    tenantId: string,
    channel: 'ALL' | 'EMAIL' | 'WHATSAPP' | 'PUSH' = 'ALL',
  ) {
    const visit = await this.fetchVisitBase(visitId);
    if (!visit || visit.tenantId !== tenantId) {
      throw new NotFoundException('Visit not found');
    }
    const options: DispatchPayload = {
      targetChannel: channel,
      forceWhatsApp: channel === 'WHATSAPP',
      resend: true,
    };
    const state = visit.currentState;
    const result =
      state === 'CALLED' || isCalledNow(state, visit.metadata)
        ? await this.sendCall(visit, options)
        : state === 'CANCELLED'
          ? await this.send(visit, 'VISIT_CANCELLED', {}, options)
          : state === 'MISSED' || state === 'NO_SHOW'
            ? await this.send(visit, 'VISIT_MISSED', {}, options)
            : state === 'COMPLETED'
              ? await this.sendThanks(visit, options)
              : state === 'IN_SERVICE'
                ? await this.send(
                    visit,
                    'STAGE_TRANSITION',
                    { currentStageName: await this.stageName(visit.id) },
                    options,
                  )
                : await this.sendTicket(visit, options);
    return { success: true, channels: result.channels };
  }

  private async stageName(visitId: string): Promise<string | undefined> {
    const stage = await this.prisma.visitStep.findFirst({
      where: { visitId, status: 'ACTIVE' },
      select: { name: true },
      orderBy: { stepOrder: 'asc' },
    });
    return stage?.name;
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

  // ─── Shared DB fetch helpers ────────────────────────────────────────────────

  /** Fetches visit with minimal fields common to all notification types. */
  async fetchVisitBase(visitId: string) {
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
        staff: { select: { name: true } },
        appointment: { select: { scheduledEnd: true } },
        location: {
          select: {
            name: true,
            address: true,
            googlePlaceId: true,
            timezone: true,
          },
        },
        tenant: {
          select: {
            name: true,
            subdomain: true,
            customPortalDomain: true,
            customPortalDomainStatus: true,
            customerExperience: true,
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

  /** Nothing is confirmed while a visit still has to be paid. */
  private maySend(visit: VisitRow | null): visit is VisitRow {
    return Boolean(visit) && visit!.currentState !== 'PENDING_PAYMENT';
  }

  private send(
    visit: VisitRow,
    event: NotificationEventType,
    facts: Partial<DispatchTicketContext> = {},
    payload: DispatchPayload = {},
  ) {
    return this.orchestrator.dispatch(
      visit.tenantId,
      event,
      {
        id: visit.id,
        accessToken: visit.accessToken,
        displayId: visit.displayId || undefined,
        customerName: visit.customer?.name || undefined,
        customerPhone: visit.customer?.phone || undefined,
        customerEmail: visit.customer?.email || undefined,
        serviceId: visit.serviceId,
        serviceName: visit.service?.name,
        staffName: visit.staff?.name,
        locationId: visit.locationId,
        locationName: visit.location?.name,
        locationAddress: visit.location?.address || undefined,
        locationTimezone: visit.location?.timezone || undefined,
        scheduledTime: visit.scheduledTime ?? undefined,
        scheduledEnd: visit.appointment?.scheduledEnd,
        trackingUrl: ticketUrl(visit),
        ...facts,
      },
      { footer: this.footer(visit), ...payload },
    );
  }

  /** "Powered by Qmova", unless the business hides it. */
  private footer(visit: VisitRow): string | undefined {
    const { tenant } = visit;
    return showsPoweredBy(planLook(tenant), tenant.customerExperience)
      ? 'Powered by Qmova'
      : undefined;
  }

  // ─── Handlers ────────────────────────────────────────────────────────────────

  private async handleVisitCreated(payload: VisitEventPayload): Promise<void> {
    if (payload.quiet) return;
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.maySend(visit)) return;
    if (
      (visit.metadata as { confirmedInChat?: boolean } | null)?.confirmedInChat
    )
      return;
    // Checked in by the time this runs: that has its own message.
    if (visit.currentState === 'CHECKED_IN') return;
    await this.sendTicket(visit);
  }

  /** A booking became a place in the line. */
  private async handleVisitCheckedIn(
    payload: VisitEventPayload,
  ): Promise<void> {
    if (payload.source === 'CHAT') return;
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.maySend(visit)) return;
    await this.sendTicket(visit);
  }

  /** The booking and its time, or the ticket and the place in the line. */
  private async sendTicket(visit: VisitRow, options: DispatchPayload = {}) {
    if (visit.scheduledTime && BOOKED_STATES.includes(visit.currentState))
      return this.send(visit, 'APPOINTMENT_BOOKED', {}, options);
    const place = visit.queueId ? await queuePlace(this.prisma, visit) : null;
    return this.send(
      visit,
      'WALK_IN_CHECKIN',
      {
        queuePosition: place?.position,
        estimatedWaitMinutes: place?.waitMinutes,
      },
      options,
    );
  }

  private async handleVisitCalled(payload: VisitEventPayload): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (this.maySend(visit)) await this.sendCall(visit);
  }

  private sendCall(visit: VisitRow, options: DispatchPayload = {}) {
    const call = (visit.metadata ?? {}) as {
      calledTo?: string | null;
      lastAnnouncedAt?: string;
    };
    return this.send(
      visit,
      'TICKET_CALLED',
      { roomName: call.calledTo || undefined, calledAt: call.lastAnnouncedAt },
      options,
    );
  }

  /**
   * Only worth a message when the first stage asks something of the customer.
   * Someone sitting in the chair knows that it has started.
   */
  private async handleVisitStarted(payload: VisitEventPayload): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.maySend(visit)) return;

    const stage = await this.prisma.visitStep.findFirst({
      where: {
        visitId: visit.id,
        status: { in: ['ACTIVE', 'PENDING', 'QUEUED'] },
      },
      select: {
        name: true,
        templateStep: {
          select: {
            customerInstruction: true,
            notifyCustomerOnActivation: true,
          },
        },
      },
      orderBy: { stepOrder: 'asc' },
    });
    const instruction = stage?.templateStep?.customerInstruction?.trim();
    // A stage that notifies by itself sends the same words.
    if (!instruction || stage?.templateStep?.notifyCustomerOnActivation) return;

    await this.send(
      visit,
      'VISIT_STARTED',
      { currentStageName: stage!.name },
      {
        message: `Hi {{customerName}}, your visit has started.\n\n*{{stepName}}*\n${instruction}\n\nFollow your visit:\n{{trackingUrl}}`,
        onlyThisWording: true,
      },
    );
  }

  private async handleVisitCancelled(
    payload: VisitEventPayload & {
      cancelledBy?: string;
      cancelReason?: string;
      customMessage?: string;
      reasonCategory?: string;
      refundApplicable?: boolean;
      refundRequested?: boolean;
    },
  ): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (visit && payload.refundRequested) await this.alertOnRefund(visit);
    if (!this.maySend(visit)) return;
    if (payload.reasonCategory === 'CHAT') return;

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
    await this.send(
      visit,
      'VISIT_CANCELLED',
      {},
      {
        note: [
          reason && `Reason: ${reason}`,
          payload.customMessage !== reason && payload.customMessage,
          (payload.refundApplicable ?? cancellation?.refundApplicable) &&
            'Your payment will be refunded.',
          payload.refundRequested &&
            'You already paid. Our team will tell you what happens with your money.',
        ]
          .filter(Boolean)
          .join('\n'),
      },
    );
  }

  /** A private Inbox note: the customer cancelled and the team has their money. */
  private async alertOnRefund(visit: VisitRow): Promise<void> {
    try {
      await raiseRecoveryAlert(
        this.prisma,
        {
          tenantId: visit.tenantId,
          customerPhone: visit.customer?.phone,
          visitId: visit.id,
          body: refundRequestAlertBody({
            customerName: visit.customer?.name,
            displayId: visit.displayId,
          }),
        },
        this.realtime,
      );
    } catch (err: any) {
      this.logger.error(
        `VISIT_CANCELLED: no refund note for visit ${visit.id}: ${err?.message}`,
      );
    }
  }

  private async handleVisitMissed(payload: VisitEventPayload): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (this.maySend(visit)) await this.send(visit, 'VISIT_MISSED');
  }

  /**
   * Every completed visit gets the same thank you and, when the business asks
   * for ratings, the same 1 to 5 ask, plus the Google review link when there
   * is one. The ask never depends on how long the customer waited. A wait over
   * the threshold alerts the manager privately instead.
   */
  private async handleVisitCompleted(
    payload: VisitEventPayload,
  ): Promise<void> {
    const visit = await this.fetchVisitBase(payload.visitId!);
    if (!this.maySend(visit)) return;
    const asks = asksForRatings(visit.tenant);
    if (asks) await this.alertManagerOnLongWait(visit);
    await this.sendThanks(visit);
    if (asks) await this.expectRating(visit);
  }

  private sendThanks(visit: VisitRow, options: DispatchPayload = {}) {
    const askForRating = asksForRatings(visit.tenant);
    const google = askForRating && googleReviewUrl(visit);
    return this.send(
      visit,
      'VISIT_COMPLETED_REVIEW',
      { askForRating },
      {
        ...(askForRating
          ? {}
          : {
              title: 'Thank you for your visit',
              message:
                'Hi {{customerName}}, thank you for visiting {{businessName}}.',
            }),
        note: google
          ? `You can also write a review on Google:\n${google}`
          : undefined,
        ...options,
      },
    );
  }

  /**
   * Remembers that we asked, so a "4" sent back lands on this visit. Someone
   * who is talking to the team stays with the team.
   */
  private async expectRating(visit: VisitRow): Promise<void> {
    if (!visit.customer?.phone) return;
    try {
      const key = {
        tenantId: visit.tenantId,
        phone: normalizePhoneZA(visit.customer.phone),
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
  private async alertManagerOnLongWait(visit: VisitRow): Promise<void> {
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

  /** A stage that needs something from the customer, or that says so itself. */
  private async handleStepActivated(payload: VisitEventPayload): Promise<void> {
    const stepId = payload.visitStepId || payload.stepId;
    if (!stepId) return;
    const step = await this.prisma.visitStep.findUnique({
      where: { id: stepId },
      include: { templateStep: true },
    });
    if (!step) return;

    const stage = step.templateStep;
    const isPayment = stage.type === 'PAYMENT' || step.type === 'PAYMENT';
    if (
      !['NOTIFICATION', 'FORM', 'ORDER'].includes(stage.type) &&
      !isPayment &&
      !stage.notifyCustomerOnActivation
    )
      return;

    const visit = await this.fetchVisitBase(step.visitId);
    if (!this.maySend(visit)) return;

    const facts: Partial<DispatchTicketContext> = {
      stageTemplateId: step.templateStepId,
      currentStageName: step.name,
    };
    if (visit.queueId)
      facts.estimatedWaitMinutes = Math.max(
        1,
        (await queuePlace(this.prisma, visit)).waitMinutes,
      );

    let event: NotificationEventType = 'STAGE_TRANSITION';
    let words: DispatchPayload = {};
    if (stage.type === 'FORM') {
      event = 'FORM_REQUIRED';
      facts.trackingUrl = `${portalUrl(visit.tenant)}/form/${visit.accessToken}/${step.id}`;
    } else if (stage.type === 'ORDER') {
      words = {
        title: 'Please choose',
        message:
          'Hi {{customerName}}, please make your choice for *{{stepName}}* at {{businessName}}:\n\n{{trackingUrl}}',
        onlyThisWording: true,
      };
    } else if (isPayment) {
      event = 'PAYMENT_REQUIRED';
      const online = takesOnlinePayments(
        await this.prisma.tenantPaymentAccount.findUnique({
          where: { tenantId: visit.tenantId },
        }),
      );
      const where = [this.prisma, visit.tenantId, visit.id, step.id] as const;
      // A link is only made, and listed as asked for, where it can be paid.
      const link = online ? await payLink(...where).catch(() => null) : null;
      const owed = link ?? (await amountToAsk(...where).catch(() => null));
      facts.amountPaid = owed
        ? formatMoney(owed.amount, owed.currency)
        : undefined;
      if (link) facts.trackingUrl = link.url;
      else
        words = {
          title: 'Please pay at the desk',
          message: `Hi {{customerName}}, please pay ${owed ? '*{{amountPaid}}* ' : ''}for {{serviceName}} at the desk.`,
        };
    }

    // The stage's own message wins over the general wording.
    const own =
      stage.notificationTemplate?.trim() || stage.customerInstruction?.trim();
    if (own) {
      const where =
        (stage as { customerView?: { locationHint?: string } }).customerView
          ?.locationHint ||
        stage.locationDescription ||
        visit.location?.name ||
        '';
      words = {
        ...words,
        title: '{{stepName}}',
        message: `${own.replace(/\{\{\s*location\s*\}\}/g, where)}\n\nFollow your visit:\n{{trackingUrl}}`,
        onlyThisWording: true,
      };
    }
    await this.send(visit, event, facts, words);
  }
}

type VisitRow = NonNullable<
  Awaited<ReturnType<VisitNotificationService['fetchVisitBase']>>
>;
