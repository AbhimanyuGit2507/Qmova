import {
  BILL_INCLUDE,
  billOf,
  type BillableVisit,
} from '../invoice/visit-bill';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
  Optional,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  DomainEvents,
  StageRuleNotificationEvent,
  VisitPaidEvent,
} from '../events/domain-events';
import { markAwaitingPayment } from '../visit/awaiting-payment';
import { DEFAULT_PAYMENT_TIMING } from '../visit/payment-gate';
import { InvoiceService } from '../invoice/invoice.service';
import { customerCanSkip, mainLine, routeFrom } from './stage-route';
import { assertMayDo, doerOf, mayDo, stageFor, teamOf } from './stage-doer';
import { AdvanceStepDto } from './dto/advance-step.dto';
import { RedeemEntitlementDto } from './dto/redeem-entitlement.dto';
import {
  Prisma,
  type FlowStepTemplate,
  type Visit,
  type VisitStep,
} from '@prisma/client';
import { toUserId } from './actor-id';
import type { Db } from '../common/tx-options';
import {
  assertLocationAllowed,
  BranchScopedUser,
  getBranchScope,
} from '../membership/branch-scope.util';
import { resolveStageAllocation } from './step-allocation.helper';
import { resolveStageNotificationText } from './stage-notification.helper';

const MAX_REPEAT_PER_STEP = 5;

@Injectable()
export class VisitStepService {
  private readonly logger = new Logger(VisitStepService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    @Optional() private readonly invoiceService?: InvoiceService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  private async dispatchStageRuleNotification(
    tenantId: string,
    visit: {
      id: string;
      accessToken?: string | null;
      displayId?: string | null;
      serviceId?: string | null;
      locationId?: string | null;
      customer?: {
        name?: string | null;
        phone?: string | null;
        email?: string | null;
      } | null;
      service?: { name?: string | null } | null;
      location?: { name?: string | null } | null;
    },
    step: { id: string; name: string; templateStepId?: string | null },
    text: string,
  ) {
    if (this.events) {
      this.events.emit(
        DomainEvents.StageRuleNotification,
        new StageRuleNotificationEvent(
          tenantId,
          {
            id: visit.id,
            accessToken: visit.accessToken ?? undefined,
            displayId: visit.displayId ?? undefined,
            customerName: visit.customer?.name ?? undefined,
            customerPhone: visit.customer?.phone ?? undefined,
            customerEmail: visit.customer?.email ?? undefined,
            serviceId: visit.serviceId ?? undefined,
            serviceName: visit.service?.name ?? undefined,
            locationId: visit.locationId ?? undefined,
            locationName: visit.location?.name ?? undefined,
            stageTemplateId: step.templateStepId ?? undefined,
            currentStageName: step.name,
          },
          `${step.name} Update`,
          text,
        ),
      );
      return;
    }

    if (visit.customer?.phone) {
      await this.notificationsService.sendWhatsAppMessage(
        visit.customer.phone,
        text,
        tenantId,
      );
    }
  }

  // ── Branch scope ────────────────────────────────────────────────────────────
  // A visit's journey steps belong to the visit's branch. A caller limited to
  // some branches gets 403 on another branch's visit. Unknown ids pass so the
  // handler returns its usual 404.

  async assertVisitInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    visitId: string,
  ) {
    if (getBranchScope(user).all) return;
    const visit = await this.prisma.visit.findFirst({
      where: { id: visitId, tenantId },
      select: { locationId: true },
    });
    assertLocationAllowed(user, visit?.locationId);
  }

  async assertStepInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    stepId: string,
  ) {
    if (getBranchScope(user).all) return;
    const step = await this.prisma.visitStep.findFirst({
      where: { id: stepId, tenantId },
      select: { visit: { select: { locationId: true } } },
    });
    assertLocationAllowed(user, step?.visit?.locationId);
  }

  async assertAccessTokenInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    accessToken: string,
  ) {
    if (!accessToken || getBranchScope(user).all) return;
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken, tenantId },
      select: { locationId: true },
    });
    assertLocationAllowed(user, visit?.locationId);
  }

  resolveAllocation(
    template: {
      entitlementFixed?: number | null;
      entitlementFormula?: string | null;
    },
    context?: {
      accompanyingGuests?: number;
      metadata?: any;
      formResponses?: any;
    } | null,
  ): number | null {
    return resolveStageAllocation(template, context);
  }

  /**
   * Smart Wait Time Calculation (AI / Analytics-driven):
   * Computes dynamic stage preparation/waiting duration based on:
   * 1. Average duration of completed visits for the service today
   * 2. If first order of the day: 7-day historical average
   * 3. Fallback: tenant configured default or 5 minutes
   */
  async calculateSmartWaitTime(
    tenantId: string,
    serviceId?: string | null,
    fallbackMinutes: number = 5,
    db: Db = this.prisma,
  ): Promise<number> {
    if (!serviceId) return fallbackMinutes;

    try {
      const now = new Date();
      const startOfDay = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      );

      // 1. Check completed visits today
      const todayVisits = await db.visit.findMany({
        where: {
          tenantId,
          serviceId,
          currentState: 'COMPLETED',
          completedAt: { gte: startOfDay },
        },
        select: { createdAt: true, checkInTime: true, completedAt: true },
        take: 50,
      });

      if (todayVisits.length > 0) {
        const durations = todayVisits
          .map((v) => {
            const start = v.checkInTime || v.createdAt;
            if (!v.completedAt || !start) return null;
            return (v.completedAt.getTime() - start.getTime()) / 60000;
          })
          .filter((d): d is number => d !== null && d > 0 && d <= 180);

        if (durations.length > 0) {
          const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
          return Math.max(1, Math.round(avg));
        }
      }

      // 2. Fallback to 7-day average
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const pastVisits = await db.visit.findMany({
        where: {
          tenantId,
          serviceId,
          currentState: 'COMPLETED',
          completedAt: { gte: sevenDaysAgo },
        },
        select: { createdAt: true, checkInTime: true, completedAt: true },
        take: 100,
      });

      if (pastVisits.length > 0) {
        const pastDurations = pastVisits
          .map((v) => {
            const start = v.checkInTime || v.createdAt;
            if (!v.completedAt || !start) return null;
            return (v.completedAt.getTime() - start.getTime()) / 60000;
          })
          .filter((d): d is number => d !== null && d > 0 && d <= 180);

        if (pastDurations.length > 0) {
          const avg =
            pastDurations.reduce((a, b) => a + b, 0) / pastDurations.length;
          return Math.max(1, Math.round(avg));
        }
      }

      return Math.max(1, fallbackMinutes);
    } catch (err) {
      this.logger.error('Failed to calculate smart wait time', err);
      return Math.max(1, fallbackMinutes);
    }
  }

  async instantiateStepsForVisit(
    tenantId: string,
    visitId: string,
    serviceId: string,
    bookingContext?: {
      accompanyingGuests?: number;
      metadata?: Record<string, any>;
      formResponses?: Record<string, any>;
      selectedItems?: any[];
      orderSelections?: Record<string, number>;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const db = tx || this.prisma;
    const flow = await db.serviceFlow.findUnique({
      where: { serviceId },
      include: {
        steps: {
          include: { transitions: true },
          orderBy: { stepOrder: 'asc' },
        },
      },
    });

    if (flow) {
      // CHECK_IN / CHECK_OUT are system bookends (metadata) — never instantiated.
      flow.steps = flow.steps.filter(
        (s) => s.type !== 'CHECK_IN' && s.type !== 'CHECK_OUT',
      );
    }

    if (!flow || !flow.isActive || flow.steps.length === 0) {
      this.logger.debug(`No active flow found for service ${serviceId}.`);
      return;
    }

    const stepsToCreate = mainLine(flow.steps).map((template) => {
      const allocated = this.resolveAllocation(template, bookingContext);

      const isOrderPreSelected =
        template.type === 'ORDER' &&
        bookingContext?.selectedItems &&
        bookingContext.selectedItems.length > 0;

      const orderAmount =
        isOrderPreSelected && bookingContext?.selectedItems
          ? bookingContext.selectedItems.reduce(
              (sum: number, it: any) =>
                sum + (it.lineTotal || (it.unitPrice || 0) * (it.qty || 1)),
              0,
            )
          : null;

      let status = isOrderPreSelected ? 'DONE' : 'PENDING';
      let deferredUntil: Date | null = null;
      if (
        !isOrderPreSelected &&
        (template.deferredByDays || template.deferredByHours)
      ) {
        status = 'DEFERRED';
        deferredUntil = new Date(
          Date.now() +
            (template.deferredByDays || 0) * 24 * 60 * 60 * 1000 +
            (template.deferredByHours || 0) * 60 * 60 * 1000,
        );
      }

      return {
        visitId,
        tenantId,
        templateStepId: template.id,
        stepOrder: template.stepOrder,
        name: template.name,
        type: template.type,
        status: status,
        selectedItems: isOrderPreSelected
          ? (bookingContext.selectedItems as any)
          : null,
        amountCharged: orderAmount,
        completedAt: isOrderPreSelected ? new Date() : null,
        deferredUntil,
        serviceId: template.serviceId,
        queueId: template.queueId,
        quantityAllocated: allocated,
        expiresAt: template.expiresAfterDays
          ? new Date(
              Date.now() + template.expiresAfterDays * 24 * 60 * 60 * 1000,
            )
          : template.expiresAfterHours
            ? new Date(Date.now() + template.expiresAfterHours * 60 * 60 * 1000)
            : null,
      };
    });

    await db.visitStep.createMany({
      data: stepsToCreate as any,
    });

    const createdSteps = await db.visitStep.findMany({
      where: { visitId },
    });

    await db.visitStepEvent.createMany({
      data: createdSteps.map((s) => ({
        visitStepId: s.id,
        visitId,
        tenantId,
        eventType: 'UNLOCKED' as any,
        actorType: 'SYSTEM',
      })),
    });
  }

  async getVisitSteps(tenantId: string, visitId: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
    });
    if (!visit || visit.tenantId !== tenantId)
      throw new NotFoundException('Visit not found');

    return this.prisma.visitStep.findMany({
      where: { visitId },
      orderBy: { stepOrder: 'asc' },
      include: { templateStep: true },
    });
  }

  async handleScan(
    tenantId: string,
    accessToken: string,
    staffId: string,
    targetStepId?: string,
  ) {
    const visit = await this.prisma.visit.findUnique({
      where: { accessToken },
      include: {
        visitSteps: {
          include: { templateStep: true },
          orderBy: { stepOrder: 'asc' },
        },
      },
    });

    if (!visit || visit.tenantId !== tenantId) {
      throw new NotFoundException('Invalid or expired QR code.');
    }

    // ── PAYMENT GATE ────────────────────────────────────────────────────────
    // Before ANY step can be activated, check whether this visit has an
    // outstanding counter payment that must be collected first.
    // PENDING_COUNTER = customer chose "Pay at Counter" at booking time.
    // The operator must record payment in the service desk before the visit
    // can proceed through any stage.
    const pendingCounterPayment = await this.prisma.bookingPayment.findFirst({
      where: {
        visitId: visit.id,
        status: 'PENDING_COUNTER' as any,
      },
      select: {
        id: true,
        amount: true,
        currency: true,
        description: true,
      },
    });
    if (pendingCounterPayment) {
      return {
        action: 'PAYMENT_REQUIRED',
        payment: {
          id: pendingCounterPayment.id,
          amount: pendingCounterPayment.amount,
          currency: pendingCounterPayment.currency,
          description: pendingCounterPayment.description,
          visitId: visit.id,
          displayId: visit.displayId,
        },
      };
    }
    // ── END PAYMENT GATE ─────────────────────────────────────────────────────

    // First, sweep any expired steps for this visit
    const now = new Date();
    for (const step of visit.visitSteps) {
      if (
        (step.status === 'PENDING' ||
          step.status === 'ACTIVE' ||
          step.status === 'DEFERRED') &&
        step.expiresAt &&
        step.expiresAt < now
      ) {
        await this.prisma.visitStep.update({
          where: { id: step.id },
          data: { status: 'EXPIRED' },
        });
        await this.logEvent(
          step.id,
          step.visitId,
          tenantId,
          'EXPIRED',
          'SYSTEM',
        );
        step.status = 'EXPIRED'; // update in-memory for the filter below
      }
    }

    const actionableSteps = visit.visitSteps.filter(
      (s) =>
        s.status === 'PENDING' ||
        s.status === 'ACTIVE' ||
        s.status === 'DEFERRED',
    );

    if (actionableSteps.length === 0) {
      throw new BadRequestException(
        'This QR code currently has no active stages to complete.',
      );
    }

    let targetStep = actionableSteps[0];
    if (targetStepId) {
      const explicit = actionableSteps.find((s) => s.id === targetStepId);
      if (!explicit) {
        throw new BadRequestException(
          'The requested stage is not currently actionable for this customer.',
        );
      }
      targetStep = explicit;
    }

    if (targetStep.type === 'CHECKPOINT' || targetStep.type === 'SERVICE') {
      if (targetStep.status === 'ACTIVE') {
        // Scanning an already active step completes it
        return this.advanceStep(tenantId, targetStep.id, staffId, {});
      }
      return this.activateStep(tenantId, targetStep.id, staffId);
    }
    if (targetStep.type === 'COLLECTION') {
      return { action: 'PROMPT_COLLECTION', step: targetStep };
    }
    if (targetStep.type === 'PAYMENT') {
      return { action: 'PROMPT_PAYMENT', step: targetStep };
    }
    if (targetStep.type === 'FORM') {
      return { action: 'FORM_REQUIRED', step: targetStep };
    }
    return { action: 'MANUAL_ACTION_REQUIRED', step: targetStep };
  }

  async activateFirstPendingStep(
    tenantId: string,
    visitId: string,
    staffId?: string,
  ) {
    const steps = await this.prisma.visitStep.findMany({
      where: {
        visitId,
        tenantId,
        status: { in: ['PENDING', 'QUEUED'] },
      },
      orderBy: { stepOrder: 'asc' },
      take: 1,
    });
    if (steps.length > 0) {
      await this.activateStep(tenantId, steps[0].id, staffId || (null as any));
    }
  }

  async activateStep(tenantId: string, visitStepId: string, staffId: string) {
    const step = await this.prisma.visitStep.findUnique({
      where: { id: visitStepId },
      include: { templateStep: true },
    });
    if (!step || step.tenantId !== tenantId)
      throw new NotFoundException('Step not found');

    if (step.status !== 'PENDING' && step.status !== 'QUEUED') {
      throw new BadRequestException(
        `Cannot activate step in status: ${step.status}`,
      );
    }

    await assertMayDo(
      this.prisma,
      tenantId,
      staffId,
      step.templateStep?.allowedStaffRoles,
    );

    const actorUserRowId = await (async () => {
      const raw = toUserId(staffId);
      if (!raw) return null;
      const u = await this.prisma.user.findUnique({
        where: { id: raw },
        select: { id: true },
      });
      if (u) return u.id;
      const s = await this.prisma.staff.findUnique({
        where: { id: raw },
        select: { userId: true },
      });
      return s?.userId || null;
    })();

    const updated = await this.prisma.visitStep.update({
      where: { id: step.id },
      data: {
        status: 'ACTIVE',
        activatedAt: new Date(),
        assignedStaffId: toUserId(staffId),
      },
    });

    // Ensure parent visit currentState is IN_SERVICE, currentStepId is linked, and serviceStart is set
    const now = new Date();
    const parentVisit = await this.prisma.visit.findUnique({
      where: { id: step.visitId },
      select: { serviceStart: true },
    });
    await this.prisma.visit.update({
      where: { id: step.visitId },
      data: {
        currentState: 'IN_SERVICE',
        currentStepId: step.id,
        serviceStart: parentVisit?.serviceStart || now,
        ...(actorUserRowId ? { operatorId: actorUserRowId } : {}),
      },
    });

    await this.logEvent(
      step.id,
      step.visitId,
      tenantId,
      'ACTIVATED',
      toUserId(staffId)
        ? 'STAFF'
        : staffId === 'CUSTOMER'
          ? 'CUSTOMER'
          : 'SYSTEM',
      toUserId(staffId) ?? undefined,
    );

    let dispatchedStartRule = false;
    // Advanced Notifications: ON_START
    const rules = step.templateStep?.notificationRules as any;
    if (rules && Array.isArray(rules)) {
      const onStartRules = rules.filter((r: any) => r.trigger === 'ON_START');
      if (onStartRules.length > 0) {
        const visit = await this.prisma.visit.findUnique({
          where: { id: step.visitId },
          include: {
            customer: { select: { phone: true, name: true, email: true } },
            service: { select: { name: true } },
            location: { select: { name: true } },
          },
        });
        if (visit && (visit.customer?.phone || visit.customer?.email)) {
          dispatchedStartRule = true;
          for (const rule of onStartRules) {
            const text = await resolveStageNotificationText(
              this.prisma,
              tenantId,
              rule,
              {
                name: visit.customer?.name,
                token: visit.displayId,
                stage: step.name,
                service: visit.service?.name,
                location: visit.location?.name,
              },
            );
            this.dispatchStageRuleNotification(
              tenantId,
              visit,
              step,
              text,
            ).catch((e) =>
              this.logger.warn(
                `ON_START notification failed for step ${step.id}: ${e.message}`,
              ),
            );
          }
        }
      }
    }

    // Broadcast step activation so VisitNotificationService notifies the customer cleanly
    // unless an explicit ON_START notification rule already dispatched for this stage.
    const parentVisitFull = await this.prisma.visit.findUnique({
      where: { id: step.visitId },
      select: { queueId: true, accessToken: true },
    });
    if (step.templateStep?.type !== 'NOTIFICATION' && !dispatchedStartRule) {
      await this.prisma.outboxEvent.create({
        data: {
          type: 'STEP_ACTIVATED',
          payload: {
            visitId: step.visitId,
            visitStepId: step.id,
            stepId: step.id,
            tenantId,
            queueId: parentVisitFull?.queueId ?? undefined,
            accessToken: parentVisitFull?.accessToken ?? undefined,
            activatedAt: now,
          },
        },
      });
    }

    // If it's a notification, immediately advance it.
    // The WhatsApp message is handled asynchronously via the outbox event.
    if (step.templateStep.type === 'NOTIFICATION') {
      await this.advanceStep(tenantId, step.id, 'SYSTEM', { outcome: 'SENT' });
    }

    return updated;
  }

  async advanceStep(
    tenantId: string,
    visitStepId: string,
    staffId: string,
    dto: AdvanceStepDto,
  ) {
    const step = await this.prisma.visitStep.findUnique({
      where: { id: visitStepId },
      include: {
        templateStep: true,
        visit: {
          include: {
            customer: { select: { phone: true, name: true } },
            location: { select: { name: true } },
            service: { include: { serviceFlow: true } },
            tenant: BILL_INCLUDE.tenant,
            visitInvoice: BILL_INCLUDE.visitInvoice,
          },
        },
      },
    });
    if (!step || step.tenantId !== tenantId)
      throw new NotFoundException('Step not found');

    if (step.status === 'DONE' || step.status === 'SKIPPED') {
      throw new BadRequestException(`Step is already ${step.status}`);
    }

    if (step.type === 'ORDER') {
      throw new BadRequestException(
        'ORDER steps must be completed by submitting an order via /submit-order, not /advance.',
      );
    }

    // Payment Gate Check: If step is PAYMENT type or timing requires payment at this stage
    const isPaymentStep = step.type === 'PAYMENT';
    const visitFlow = (step.visit as any)?.service?.serviceFlow;
    const isCheckinPayment =
      step.type === 'CHECK_IN' && visitFlow?.paymentTiming === 'CHECKIN';
    const isCheckoutPayment =
      step.type === 'CHECK_OUT' && visitFlow?.paymentTiming === 'CHECKOUT';

    if (
      (isPaymentStep || isCheckinPayment || isCheckoutPayment) &&
      !dto.allowUnpaid
    ) {
      const payments = await this.prisma.bookingPayment.findMany({
        where: { visitId: step.visitId, tenantId },
      });
      const hasUnpaidPayment = payments.some(
        (p) => p.status === 'PENDING' || p.status === 'PENDING_COUNTER',
      );
      const succeededPayments = payments.filter(
        (p) => p.status === 'SUCCEEDED',
      );
      const totalPaid = succeededPayments.reduce(
        (sum, p) => sum + p.amount - (p.refundedAmount || 0),
        0,
      );
      // A stage with its own price asks for that; otherwise the whole bill is due.
      const stillDue = step.amountCharged
        ? Math.max(0, step.amountCharged - totalPaid)
        : billOf({
            ...(step.visit as unknown as BillableVisit),
            bookingPayments: payments,
          }).balanceDue;

      if (hasUnpaidPayment || stillDue > 0) {
        const currency = (step.visit as any)?.service?.priceCurrency || 'ZAR';
        const pendingPaymentRec = payments.find(
          (p) => p.status === 'PENDING_COUNTER' || p.status === 'PENDING',
        );
        const pendingAmount = stillDue || pendingPaymentRec?.amount || 0;
        const customerName = (step.visit as any)?.customer?.name || 'Customer';

        throw new HttpException(
          {
            statusCode: HttpStatus.PAYMENT_REQUIRED,
            code: 'PAYMENT_REQUIRED',
            message: `Payment of ${currency} ${(pendingAmount / 100).toFixed(2)} is pending for ${customerName} before advancing ${step.name}`,
            amountDue: pendingAmount,
            currency,
            customerName,
            stepId: step.id,
            stepName: step.name,
            pendingPaymentId: pendingPaymentRec?.id,
          },
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
    }

    await assertMayDo(
      this.prisma,
      tenantId,
      staffId,
      step.templateStep?.allowedStaffRoles,
    );

    const updated = await this.prisma.visitStep.update({
      where: { id: step.id },
      data: {
        status: 'DONE',
        completedAt: new Date(),
        outcome: dto.outcome,
        staffNotes: dto.staffNotes,
      },
    });

    await this.logEvent(
      step.id,
      step.visitId,
      tenantId,
      'COMPLETED',
      'STAFF',
      staffId,
      { outcome: dto.outcome },
    );

    // Advanced Notifications: ON_COMPLETE
    const rules = step.templateStep?.notificationRules as any;
    if (rules && Array.isArray(rules)) {
      const onCompleteRules = rules.filter(
        (r: any) => r.trigger === 'ON_COMPLETE',
      );
      if (onCompleteRules.length > 0) {
        const visitObj = step.visit as any;
        if (
          visitObj &&
          (visitObj.customer?.phone || visitObj.customer?.email)
        ) {
          for (const rule of onCompleteRules) {
            const text = await resolveStageNotificationText(
              this.prisma,
              tenantId,
              rule,
              {
                name: visitObj.customer?.name,
                token: visitObj.displayId,
                stage: step.name,
                service: visitObj.service?.name,
                location: visitObj.location?.name,
              },
            );
            this.dispatchStageRuleNotification(
              tenantId,
              visitObj,
              step,
              text,
            ).catch((e) =>
              this.logger.warn(
                `ON_COMPLETE notification failed for step ${step.id}: ${e.message}`,
              ),
            );
          }
        }
      }
    }

    await this.evaluateNextSteps(step.visitId, step.id, dto.outcome, staffId);

    return updated;
  }

  async skipStep(tenantId: string, visitStepId: string, staffId: string) {
    const step = await this.prisma.visitStep.findUnique({
      where: { id: visitStepId },
    });
    if (!step || step.tenantId !== tenantId)
      throw new NotFoundException('Step not found');

    if (step.status === 'DONE' || step.status === 'SKIPPED') {
      throw new BadRequestException(`Step is already ${step.status}`);
    }

    const updated = await this.prisma.visitStep.update({
      where: { id: step.id },
      data: {
        status: 'SKIPPED',
        completedAt: new Date(),
        staffNotes: 'Skipped manually by staff',
      },
    });

    await this.logEvent(
      step.id,
      step.visitId,
      tenantId,
      'SKIPPED',
      'STAFF',
      staffId,
    );

    await this.evaluateNextSteps(step.visitId, step.id, undefined, staffId);

    return updated;
  }

  /**
   * Staff-facing revert: undo a SKIPPED step and set it back to ACTIVE.
   * Cascades: any steps that were unlocked as a result of the skip are re-locked.
   */
  async revertStep(tenantId: string, visitStepId: string, staffId: string) {
    const step = await this.prisma.visitStep.findUnique({
      where: { id: visitStepId },
      include: { visit: true },
    });
    if (!step || step.tenantId !== tenantId)
      throw new NotFoundException('Step not found');

    if (step.status !== 'SKIPPED') {
      throw new BadRequestException('Only SKIPPED steps can be reverted');
    }

    if (
      step.visit.currentState === 'COMPLETED' ||
      step.visit.currentState === 'CANCELLED'
    ) {
      throw new BadRequestException(
        'Cannot revert a step on a completed or cancelled visit',
      );
    }

    // Find all steps that came after this one in the flow that may now need to be locked again
    const subsequentSteps = await this.prisma.visitStep.findMany({
      where: {
        visitId: step.visitId,
        stepOrder: { gt: step.stepOrder ?? 0 },
        status: { in: ['ACTIVE', 'PENDING', 'QUEUED', 'DEFERRED'] },
      },
    });

    await this.prisma.$transaction(async (tx) => {
      // Revert the step to ACTIVE
      await tx.visitStep.update({
        where: { id: step.id },
        data: {
          status: 'ACTIVE',
          completedAt: null,
          staffNotes: step.staffNotes
            ? `${step.staffNotes} | Reverted by staff`
            : 'Reverted by staff',
        },
      });

      // Lock any steps that were unlocked downstream
      if (subsequentSteps.length > 0) {
        await tx.visitStep.updateMany({
          where: { id: { in: subsequentSteps.map((s) => s.id) } },
          data: { status: 'LOCKED' },
        });
      }
    });

    await this.logEvent(
      step.id,
      step.visitId,
      tenantId,
      'ACTIVATED',
      'STAFF',
      staffId,
      { reverted: true },
    );

    return { success: true, stepId: step.id };
  }

  async redeemCollection(
    tenantId: string,
    visitStepId: string,
    staffId: string,
    dto: RedeemEntitlementDto,
  ) {
    const step = await this.prisma.visitStep.findUnique({
      where: { id: visitStepId },
      include: { templateStep: true },
    });
    if (!step || step.tenantId !== tenantId)
      throw new NotFoundException('Step not found');
    if (step.type !== 'COLLECTION')
      throw new BadRequestException('Not a collection step');

    const isUnlimited =
      step.templateStep?.entitlementFormula === 'unlimited' ||
      step.quantityAllocated === null;

    let result;
    if (isUnlimited) {
      result = await this.prisma.visitStep.updateMany({
        where: { id: step.id },
        data: {
          quantityRedeemed: { increment: dto.quantity },
          lastRedeemedAt: new Date(),
          lastRedeemedBy: staffId,
        },
      });
    } else {
      const totalAllowed = step.quantityAllocated ?? 1;

      // Use atomic update to prevent race conditions (over-redemption)
      result = await this.prisma.visitStep.updateMany({
        where: {
          id: step.id,
          quantityRedeemed: { lte: totalAllowed - dto.quantity },
        },
        data: {
          quantityRedeemed: { increment: dto.quantity },
          lastRedeemedAt: new Date(),
          lastRedeemedBy: staffId,
        },
      });

      if (result.count === 0) {
        throw new BadRequestException(
          `Cannot redeem ${dto.quantity}. Limit exceeded or already fulfilled.`,
        );
      }
    }

    // Fetch the updated step to check if it's completed
    const updated = await this.prisma.visitStep.findUnique({
      where: { id: step.id },
    });

    const newRedeemed = updated!.quantityRedeemed || 0;
    const isCompleted =
      !isUnlimited && newRedeemed >= (step.quantityAllocated ?? 1);

    if (isCompleted) {
      await this.prisma.visitStep.update({
        where: { id: step.id },
        data: {
          status: 'DONE',
          completedAt: new Date(),
          assignedStaffId:
            staffId && staffId !== 'SYSTEM' ? staffId : step.assignedStaffId,
          lastRedeemedBy:
            staffId && staffId !== 'SYSTEM' ? staffId : step.lastRedeemedBy,
        },
      });
    }

    await this.logEvent(
      step.id,
      step.visitId,
      tenantId,
      'ENTITLEMENT_REDEEMED',
      'STAFF',
      staffId,
      {
        redeemed: dto.quantity,
        remaining: isUnlimited
          ? 'UNLIMITED'
          : (step.quantityAllocated ?? 1) - newRedeemed,
        notes: dto.notes,
      },
    );

    if (isCompleted) {
      await this.evaluateNextSteps(step.visitId, step.id, undefined, staffId);
    }

    return updated;
  }

  async submitForm(
    tenantId: string,
    visitStepId: string,
    staffId: string,
    formData: any,
  ) {
    const step = await this.prisma.visitStep.findUnique({
      where: { id: visitStepId },
      include: { templateStep: true },
    });
    if (!step || step.tenantId !== tenantId)
      throw new NotFoundException('Step not found');
    if (step.type !== 'FORM') throw new BadRequestException('Not a form step');
    if (step.status === 'DONE' || step.status === 'SKIPPED')
      throw new BadRequestException(`Step is already ${step.status}`);

    const updated = await this.prisma.visitStep.update({
      where: { id: step.id },
      data: {
        status: 'DONE',
        completedAt: new Date(),
        formData,
      },
    });

    await this.logEvent(
      step.id,
      step.visitId,
      tenantId,
      'COMPLETED',
      'STAFF',
      staffId,
      { formData },
    );

    await this.evaluateNextSteps(step.visitId, step.id, undefined, staffId);
    return updated;
  }

  async submitOrder(
    tenantId: string,
    visitStepId: string,
    staffId: string,
    selectedItems: any[],
  ) {
    const step = await this.prisma.visitStep.findUnique({
      where: { id: visitStepId },
      include: { templateStep: true },
    });
    if (!step || step.tenantId !== tenantId)
      throw new NotFoundException('Step not found');
    if (step.type !== 'ORDER')
      throw new BadRequestException('Not an order step');
    if (step.status === 'DONE' || step.status === 'SKIPPED') {
      throw new BadRequestException(
        `Cannot submit order on step in status ${step.status}`,
      );
    }

    if (!Array.isArray(selectedItems) || selectedItems.length === 0) {
      throw new BadRequestException('Must select at least one item');
    }

    const requestedIds = Array.from(
      new Set(
        selectedItems
          .map((item) => item?.itemId || item?.id)
          .filter(
            (id): id is string => typeof id === 'string' && id.length > 0,
          ),
      ),
    );
    const catalogItems = requestedIds.length
      ? await this.prisma.serviceCatalogItem.findMany({
          where: {
            id: { in: requestedIds },
            catalog: { tenantId },
          },
          select: { id: true, name: true, category: true, unitPrice: true },
        })
      : [];
    const catalogById = new Map(catalogItems.map((c) => [c.id, c]));

    const templateOrderItems = Array.isArray(step.templateStep?.orderItems)
      ? (step.templateStep.orderItems as any[])
      : [];
    const customOrderByKey = new Map<string, any>();
    for (const oi of templateOrderItems) {
      const key = String(oi?.id || oi?.itemId || oi?.name || '').trim();
      if (key) customOrderByKey.set(key, oi);
    }

    let amountCharged = 0;
    const sanitizedItems = selectedItems.map((item) => {
      const itemId = item?.itemId || item?.id;
      const catalogItem = itemId ? catalogById.get(itemId) : undefined;
      const customItem =
        (!catalogItem && itemId
          ? customOrderByKey.get(String(itemId))
          : undefined) ||
        (!catalogItem && item?.name
          ? customOrderByKey.get(String(item.name).trim())
          : undefined);
      if (!catalogItem && !customItem) {
        if (staffId === 'CUSTOMER') {
          throw new BadRequestException(
            'Unknown catalog item in customer order',
          );
        }
        if (
          !step.templateStep?.isPriceVariable &&
          (parseInt(item.unitPrice || item.price, 10) || 0) > 0
        ) {
          throw new BadRequestException(
            'Ad-hoc item pricing is disabled unless the step allows variable pricing.',
          );
        }
      }
      const qty = Math.max(1, parseInt(item.qty || item.quantity, 10) || 1);
      const unitPrice = catalogItem
        ? Math.max(0, catalogItem.unitPrice)
        : customItem
          ? Math.max(
              0,
              parseInt(customItem.unitPrice ?? customItem.price, 10) || 0,
            )
          : Math.max(0, parseInt(item.unitPrice || item.price, 10) || 0);
      const lineTotal = qty * unitPrice;
      amountCharged += lineTotal;
      return {
        itemId,
        name:
          catalogItem?.name ||
          customItem?.name ||
          item.name ||
          item.itemName ||
          'Item',
        category:
          catalogItem?.category ||
          customItem?.category ||
          item.category ||
          undefined,
        qty,
        unitPrice,
        lineTotal,
      };
    });

    const updated = await this.prisma.visitStep.update({
      where: { id: step.id },
      data: {
        status: 'DONE',
        completedAt: new Date(),
        selectedItems: sanitizedItems as any,
        amountCharged,
        lastRedeemedBy: staffId,
      },
    });

    await this.logEvent(
      step.id,
      step.visitId,
      tenantId,
      'ORDER_SUBMITTED',
      staffId === 'CUSTOMER' ? 'CUSTOMER' : 'STAFF',
      staffId,
      { selectedItems: sanitizedItems, amountCharged },
    );

    if (this.invoiceService) {
      try {
        await this.invoiceService.appendOrderLineItems(
          step.visitId,
          sanitizedItems,
        );
      } catch (err: any) {
        this.logger.warn(
          `Could not append order line items to invoice for visit ${step.visitId}: ${err?.message}`,
        );
      }
    }

    const visit = await this.prisma.visit.findUnique({
      where: { id: step.visitId },
      select: { queueId: true },
    });
    if (visit?.queueId) {
      await this.prisma.outboxEvent.create({
        data: {
          type: 'VISIT_UPDATED',
          payload: {
            visitId: step.visitId,
            tenantId,
            queueId: visit.queueId,
            stepId: step.id,
            action: 'ORDER_SUBMITTED',
            amountCharged,
          },
        },
      });
    }

    await this.evaluateNextSteps(step.visitId, step.id, undefined, staffId);
    return updated;
  }

  /** Adds a stage to a visit, or reopens the one it already has. */
  private async openStage(
    tx: Prisma.TransactionClient,
    visit: Visit,
    stage: FlowStepTemplate,
  ): Promise<VisitStep> {
    const later = (days?: number | null, hours?: number | null) =>
      days || hours
        ? new Date(Date.now() + ((days || 0) * 24 + (hours || 0)) * 3_600_000)
        : null;
    const deferredUntil = later(stage.deferredByDays, stage.deferredByHours);
    const status = deferredUntil ? 'DEFERRED' : 'PENDING';
    const existing = await tx.visitStep.findFirst({
      where: { visitId: visit.id, templateStepId: stage.id },
      orderBy: { createdAt: 'desc' },
    });
    if (existing && ['PENDING', 'QUEUED', 'DEFERRED'].includes(existing.status))
      return existing;

    const step = existing
      ? await tx.visitStep.update({
          where: { id: existing.id },
          data: {
            status,
            deferredUntil,
            activatedAt: null,
            completedAt: null,
            outcome: null,
          },
        })
      : await tx.visitStep.create({
          data: {
            visitId: visit.id,
            tenantId: visit.tenantId,
            templateStepId: stage.id,
            stepOrder: stage.stepOrder,
            name: stage.name,
            type: stage.type,
            status,
            deferredUntil,
            serviceId: stage.serviceId,
            queueId: stage.queueId,
            quantityAllocated: this.resolveAllocation(stage, visit),
            expiresAt: stage.expiresAfterDays
              ? later(stage.expiresAfterDays)
              : later(0, stage.expiresAfterHours),
          },
        });
    await tx.visitStepEvent.create({
      data: {
        visitStepId: step.id,
        visitId: visit.id,
        tenantId: visit.tenantId,
        eventType: 'UNLOCKED',
        actorType: 'SYSTEM',
      },
    });
    return step;
  }

  /**
   * Follows a stage's rule. Stages it jumps over are marked skipped; going back
   * reopens everything from there up to the stage just finished. Returns null
   * when a visit has been sent back too often, so it carries on instead.
   */
  private async openRoutedStages(
    tx: Prisma.TransactionClient,
    args: {
      visit: Visit | null;
      completed: VisitStep;
      targets: FlowStepTemplate[];
      stages: FlowStepTemplate[];
      pending: VisitStep[];
    },
  ): Promise<{ next: VisitStep | null } | null> {
    const { visit, completed, targets, stages, pending } = args;
    if (!visit) return null;
    const first = targets[0];

    if (first && first.stepOrder <= completed.stepOrder) {
      const times = await tx.visitStepEvent.count({
        where: {
          visitId: visit.id,
          eventType: 'ACTIVATED',
          visitStep: { templateStepId: first.id },
        },
      });
      if (times >= MAX_REPEAT_PER_STEP) {
        this.logger.warn(
          `Visit ${visit.id} was sent back to stage ${first.id} ${times} times; carrying on.`,
        );
        return null;
      }
      const had = await tx.visitStep.findMany({
        where: { visitId: visit.id },
        select: { templateStepId: true },
      });
      const again = stages.filter(
        (s) =>
          s.stepOrder > first.stepOrder &&
          s.stepOrder <= completed.stepOrder &&
          had.some((h) => h.templateStepId === s.id),
      );
      for (const stage of again) await this.openStage(tx, visit, stage);
    }

    const jumped = pending.filter(
      (s) =>
        !targets.some((t) => t.id === s.templateStepId) &&
        (!first || s.stepOrder < first.stepOrder),
    );
    if (jumped.length > 0) {
      await tx.visitStep.updateMany({
        where: { id: { in: jumped.map((s) => s.id) } },
        data: { status: 'SKIPPED', completedAt: new Date() },
      });
      await tx.visitStepEvent.createMany({
        data: jumped.map((s) => ({
          visitStepId: s.id,
          visitId: visit.id,
          tenantId: visit.tenantId,
          eventType: 'SKIPPED' as const,
          actorType: 'SYSTEM',
        })),
      });
    }

    const opened: VisitStep[] = [];
    for (const stage of targets)
      opened.push(await this.openStage(tx, visit, stage));
    return { next: opened.find((s) => s.status !== 'DEFERRED') ?? null };
  }

  /** True when the next stage belongs to another person than the one who just finished. */
  private async isForSomeoneElse(
    tx: Prisma.TransactionClient,
    tenantId: string,
    done: FlowStepTemplate,
    next: FlowStepTemplate,
    actorId?: string,
  ): Promise<boolean> {
    // Handing something over or waiting for a timer keeps nobody in a line.
    if (!['SERVICE', 'CHECKPOINT'].includes(next.type)) return false;
    if (!next.allowedStaffRoles?.length) return false;
    const team = await teamOf(tx, tenantId);
    const forWhom = stageFor(next.allowedStaffRoles, team);
    if (forWhom.length === 0) return false;
    const actor = toUserId(actorId);
    const person = actor ? await doerOf(tx, tenantId, actor) : null;
    if (person?.role === 'STAFF') return !mayDo(person, forWhom);
    return (
      stageFor(done.allowedStaffRoles, team).sort().join() !==
      forWhom.sort().join()
    );
  }

  /** Back to waiting, now for whoever does the next stage. Their place in line is kept. */
  private async handOver(
    tx: Prisma.TransactionClient,
    visit: Visit,
    visitStepId: string,
  ) {
    const metadata = { ...((visit.metadata as Record<string, unknown>) || {}) };
    // The last call was for the stage that is now done.
    delete metadata.lastAnnouncedAt;
    await tx.visit.update({
      where: { id: visit.id },
      data: {
        currentState: 'WAITING',
        currentStepId: visitStepId,
        operatorId: null,
        metadata: metadata as Prisma.InputJsonValue,
      },
    });
    await tx.visitStep.update({
      where: { id: visitStepId },
      data: { status: 'QUEUED', queuedAt: new Date() },
    });
    await tx.outboxEvent.create({
      data: {
        type: 'VISIT_UPDATED',
        payload: {
          visitId: visit.id,
          tenantId: visit.tenantId,
          queueId: visit.queueId ?? undefined,
        },
      },
    });
  }

  public async evaluateNextSteps(
    visitId: string,
    completedVisitStepId?: string,
    outcome?: any,
    staffId?: string,
  ) {
    if (!completedVisitStepId) return;

    return this.prisma.$transaction(async (tx) => {
      // Lock the visit row to prevent parallel SEF branch race conditions
      await tx.$queryRaw`SELECT id FROM "Visit" WHERE id = ${visitId} FOR UPDATE`;

      const completedStep = await tx.visitStep.findUnique({
        where: { id: completedVisitStepId },
        include: { templateStep: { include: { transitions: true } } },
      });

      if (!completedStep || !completedStep.templateStep) return;

      // Check if there are other sibling steps actively executing in parallel
      const siblingActiveSteps = await tx.visitStep.findMany({
        where: {
          visitId,
          id: { not: completedVisitStepId },
          status: 'ACTIVE',
        },
      });
      if (siblingActiveSteps.length > 0) return; // Wait until all parallel active branches resolve

      const oldVisit = await tx.visit.findUnique({
        where: { id: visitId },
      });

      // 1. Check if there are already existing PENDING/QUEUED steps for this visit
      const pendingExistingSteps = await tx.visitStep.findMany({
        where: {
          visitId,
          id: { not: completedVisitStepId },
          status: { in: ['PENDING', 'QUEUED'] },
        },
        orderBy: { stepOrder: 'asc' },
      });

      // A stage taken out of the journey meanwhile has no journey any more:
      // the visit then keeps to the stages it was given.
      const { flowId } = completedStep.templateStep;
      const listed = flowId
        ? await tx.flowStepTemplate.findMany({
            where: { flowId },
            orderBy: { stepOrder: 'asc' },
          })
        : (
            await tx.visitStep.findMany({
              where: { visitId },
              include: { templateStep: true },
              orderBy: { stepOrder: 'asc' },
            })
          ).map((s) => s.templateStep);
      const stages = listed.filter(
        (s) => s.type !== 'CHECK_IN' && s.type !== 'CHECK_OUT',
      );
      const route = routeFrom(completedStep.templateStep.transitions ?? [], {
        outcome,
        formData: {
          ...((oldVisit?.formResponses as Record<string, unknown>) || {}),
          ...((completedStep.formData as Record<string, unknown>) || {}),
        },
        metadata: (oldVisit?.metadata as Record<string, unknown>) || null,
        tags: oldVisit?.tags ?? [],
        paymentStatus: completedStep.paymentStatus ?? null,
        accompanyingGuests: oldVisit?.accompanyingGuests ?? 0,
      });

      let nextStepToActivate: any;
      const routed =
        route &&
        (await this.openRoutedStages(tx, {
          visit: oldVisit,
          completed: completedStep,
          targets: stages.filter((s) => route.includes(s.id)),
          stages,
          pending: pendingExistingSteps,
        }));
      if (routed) {
        nextStepToActivate = routed.next;
      } else if (pendingExistingSteps.length > 0) {
        nextStepToActivate = pendingExistingSteps[0];
      } else {
        const following =
          stages[
            stages.findIndex((s) => s.id === completedStep.templateStepId) + 1
          ];
        const alreadyHad =
          following &&
          (await tx.visitStep.count({
            where: { visitId, templateStepId: following.id },
          })) > 0;
        nextStepToActivate =
          following && oldVisit && !alreadyHad
            ? await this.openStage(tx, oldVisit, following)
            : null;
      }
      // A stage that opens later wakes up by itself.
      if (nextStepToActivate?.status === 'DEFERRED') nextStepToActivate = null;

      // 3. Now handle activation or queue transfer for nextStepToActivate
      if (nextStepToActivate) {
        const oldQueueId = oldVisit?.queueId;
        const newQueueId = nextStepToActivate.queueId;
        const isTransferringQueue =
          newQueueId && oldQueueId && newQueueId !== oldQueueId;
        const nextStage = stages.find(
          (s) => s.id === nextStepToActivate.templateStepId,
        );

        if (
          !isTransferringQueue &&
          nextStage &&
          (await this.isForSomeoneElse(
            tx,
            completedStep.tenantId,
            completedStep.templateStep,
            nextStage,
            staffId,
          ))
        ) {
          await this.handOver(tx, oldVisit!, nextStepToActivate.id);
        } else if (isTransferringQueue) {
          // Customer transfers to another queue - wait there
          await tx.visit.update({
            where: { id: visitId },
            data: {
              queueId: newQueueId,
              serviceId: nextStepToActivate.serviceId || undefined,
              currentState: 'WAITING',
            },
          });

          await tx.visitStep.update({
            where: { id: nextStepToActivate.id },
            data: {
              status: 'QUEUED',
              queuedAt: new Date(),
            },
          });

          await tx.outboxEvent.create({
            data: {
              type: 'VISIT_UPDATED',
              payload: {
                visitId,
                tenantId: completedStep.tenantId,
                queueId: oldQueueId,
              },
            },
          });
          await tx.outboxEvent.create({
            data: {
              type: 'VISIT_UPDATED',
              payload: {
                visitId,
                tenantId: completedStep.tenantId,
                queueId: newQueueId,
              },
            },
          });
        } else {
          // Same queue / service desk session: ACTIVATE IMMEDIATELY!
          const activatedNow = new Date();
          const activeStaff =
            staffId || oldVisit?.operatorId || completedStep.assignedStaffId;

          let stepDeferredUntil = nextStepToActivate.deferredUntil;
          if (nextStepToActivate.type === 'WAITING_PERIOD') {
            const planned = (
              await tx.flowStepTemplate.findUnique({
                where: { id: nextStepToActivate.templateStepId },
                select: { expectedDuration: true },
              })
            )?.expectedDuration;
            const minutes =
              planned ||
              (await this.calculateSmartWaitTime(
                completedStep.tenantId,
                nextStepToActivate.serviceId || oldVisit?.serviceId,
                5,
                tx,
              ));
            stepDeferredUntil = new Date(
              activatedNow.getTime() + minutes * 60 * 1000,
            );
          }

          await tx.visitStep.update({
            where: { id: nextStepToActivate.id },
            data: {
              status: 'ACTIVE',
              activatedAt: activatedNow,
              unlockedAt: nextStepToActivate.unlockedAt || activatedNow,
              deferredUntil: stepDeferredUntil,
              assignedStaffId: toUserId(activeStaff),
            },
          });

          await tx.visitStepEvent.create({
            data: {
              visitStepId: nextStepToActivate.id,
              visitId,
              tenantId: completedStep.tenantId,
              eventType: 'ACTIVATED',
              actorType: toUserId(staffId) ? 'STAFF' : 'SYSTEM',
              actorId: toUserId(activeStaff) ?? undefined,
            },
          });

          const nextOperatorUserId = await (async () => {
            const raw = toUserId(activeStaff);
            if (!raw) return null;
            const u = tx.user?.findUnique
              ? await tx.user.findUnique({
                  where: { id: raw },
                  select: { id: true },
                })
              : null;
            if (u) return u.id;
            const s = tx.staff?.findUnique
              ? await tx.staff.findUnique({
                  where: { id: raw },
                  select: { userId: true },
                })
              : null;
            return s?.userId || null;
          })();

          await tx.visit.update({
            where: { id: visitId },
            data: {
              currentState: 'IN_SERVICE',
              serviceStart: oldVisit?.serviceStart || activatedNow,
              operatorId:
                nextOperatorUserId ?? (oldVisit?.operatorId || undefined),
              serviceId:
                nextStepToActivate.serviceId ||
                oldVisit?.serviceId ||
                undefined,
            },
          });

          // Broadcast step activated & visit updated so live UI receives new activatedAt timestamp
          await tx.outboxEvent.create({
            data: {
              type: 'STEP_ACTIVATED',
              payload: {
                visitId,
                visitStepId: nextStepToActivate.id,
                stepId: nextStepToActivate.id,
                tenantId: completedStep.tenantId,
                queueId: oldQueueId ?? undefined,
                activatedAt: activatedNow,
              },
            },
          });
          if (oldQueueId) {
            await tx.outboxEvent.create({
              data: {
                type: 'VISIT_UPDATED',
                payload: {
                  visitId,
                  tenantId: completedStep.tenantId,
                  queueId: oldQueueId,
                },
              },
            });
          }
        }
      } else {
        // Do not mark visit completed while DEFERRED steps are scheduled to wake up later
        const remainingDeferred = await tx.visitStep.count({
          where: { visitId, status: 'DEFERRED' },
        });
        if (remainingDeferred > 0) {
          return;
        }

        // No more steps to activate
        // Check if checkout payment is required
        const flow = await tx.serviceFlow.findUnique({
          where: flowId
            ? { id: flowId }
            : { serviceId: oldVisit?.serviceId ?? '' },
          select: { paymentTiming: true, allowUnpaidCheckout: true },
        });

        let balanceDue = 0;
        if ((flow?.paymentTiming ?? DEFAULT_PAYMENT_TIMING) === 'CHECKOUT') {
          const visitRecord = await tx.visit.findUnique({
            where: { id: visitId },
            include: BILL_INCLUDE,
          });
          if (visitRecord) balanceDue = billOf(visitRecord).balanceDue;
        }

        if (balanceDue > 0 && !flow?.allowUnpaidCheckout) {
          // Not PENDING_PAYMENT: that is a booking nobody paid for yet, which
          // the board hides and the cleanup cancels.
          const priced = await tx.visit.update({
            where: { id: visitId },
            data: {
              currentState: 'IN_SERVICE',
              balanceDue,
              currentStepId: null,
            },
            select: { service: { select: { priceCurrency: true } } },
          });
          await markAwaitingPayment(tx, visitId, completedStep.tenantId, {
            amount: balanceDue,
            currency: priced.service?.priceCurrency || 'ZAR',
          });
          const visit = await tx.visit.findUnique({ where: { id: visitId } });
          if (visit?.queueId) {
            await tx.outboxEvent.create({
              data: {
                type: 'VISIT_UPDATED',
                payload: {
                  visitId,
                  tenantId: completedStep.tenantId,
                  queueId: visit.queueId,
                  balanceDue,
                },
              },
            });
          }
        } else {
          // Mark entire visit completed
          const visitSteps = await tx.visitStep.findMany({
            where: { visitId },
            orderBy: { stepOrder: 'asc' },
          });
          const earliestActivated = visitSteps.find(
            (s) => s.activatedAt,
          )?.activatedAt;
          const stepOperator =
            (staffId && staffId !== 'SYSTEM' ? staffId : null) ||
            visitSteps.find(
              (s) => s.assignedStaffId && s.assignedStaffId !== 'SYSTEM',
            )?.assignedStaffId ||
            visitSteps.find(
              (s) => s.lastRedeemedBy && s.lastRedeemedBy !== 'SYSTEM',
            )?.lastRedeemedBy;

          const now = new Date();
          await tx.visit.update({
            where: { id: visitId },
            data: {
              currentState: 'COMPLETED',
              serviceStart: oldVisit?.serviceStart || earliestActivated || now,
              serviceEnd: now,
              completedAt: now,
              operatorId: oldVisit?.operatorId || (stepOperator ?? undefined),
              balanceDue: balanceDue > 0 ? balanceDue : 0,
            },
          });
          const visit = await tx.visit.findUnique({ where: { id: visitId } });
          if (visit?.queueId) {
            await tx.outboxEvent.create({
              data: {
                type: 'VISIT_COMPLETED',
                payload: {
                  visitId,
                  tenantId: completedStep.tenantId,
                  queueId: visit.queueId,
                },
              },
            });
          }
        }
      }
    }); // End of transaction
  }

  private async logEvent(
    visitStepId: string,
    visitId: string,
    tenantId: string,
    eventType: any,
    actorType: 'STAFF' | 'CUSTOMER' | 'SYSTEM',
    actorId?: string,
    payload?: any,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.visitStepEvent.create({
        data: {
          visitStepId,
          visitId,
          tenantId,
          eventType,
          actorType,
          actorId,
          payload,
        },
      });
      await tx.outboxEvent.create({
        data: {
          type: eventType,
          payload: {
            tenantId,
            visitId,
            visitStepId,
            eventType,
            actorId,
            ...payload,
          },
        },
      });
    });
  }

  private async findPublicStepByAccessToken(
    accessToken: string,
    stepId: string,
    include: Record<string, any>,
  ) {
    const step = await this.prisma.visitStep.findFirst({
      where: {
        id: stepId,
        visit: { accessToken },
      },
      include,
    });
    if (step) return step;

    const legacy = await this.prisma.visitStep.findFirst({
      where: {
        id: stepId,
        visit: { id: accessToken },
      },
      select: { id: true },
    });
    if (legacy) {
      throw new ForbiddenException(
        'This ticket link is outdated and no longer supported. Please use Find My Bookings to receive your private tracking link.',
      );
    }
    throw new NotFoundException('Step not found');
  }

  async skipStepPublic(accessToken: string, stepId: string) {
    const step: any = await this.findPublicStepByAccessToken(
      accessToken,
      stepId,
      { templateStep: true },
    );
    if (step.status !== 'ACTIVE' && step.status !== 'PENDING') {
      throw new BadRequestException(
        `Cannot skip step in status ${step.status}`,
      );
    }
    if (!customerCanSkip(step.templateStep)) {
      throw new BadRequestException('Only the team can skip this stage');
    }

    const updated = await this.prisma.visitStep.update({
      where: { id: step.id },
      data: {
        status: 'SKIPPED',
        completedAt: new Date(),
        staffNotes: 'Skipped by customer',
      },
    });

    await this.logEvent(
      step.id,
      step.visitId,
      step.tenantId,
      'SKIPPED',
      'CUSTOMER',
      'CUSTOMER',
    );

    await this.evaluateNextSteps(step.visitId, step.id);
    return updated;
  }

  async submitFormPublic(accessToken: string, stepId: string, formData: any) {
    const step: any = await this.findPublicStepByAccessToken(
      accessToken,
      stepId,
      { templateStep: true },
    );
    if (step.type !== 'FORM') throw new BadRequestException('Not a form step');
    if (step.status === 'DONE' || step.status === 'SKIPPED') {
      throw new BadRequestException(
        `Cannot submit form on step in status ${step.status}`,
      );
    }

    const updated = await this.prisma.visitStep.update({
      where: { id: step.id },
      data: {
        status: 'DONE',
        completedAt: new Date(),
        formData,
      },
    });

    await this.logEvent(
      step.id,
      step.visitId,
      step.tenantId,
      'COMPLETED',
      'CUSTOMER',
      'CUSTOMER',
      { formData },
    );

    await this.evaluateNextSteps(step.visitId, step.id);
    return updated;
  }

  async submitOrderPublic(
    accessToken: string,
    stepId: string,
    selectedItems: any[],
  ) {
    const step: any = await this.findPublicStepByAccessToken(
      accessToken,
      stepId,
      { templateStep: true },
    );
    return this.submitOrder(step.tenantId, step.id, 'CUSTOMER', selectedItems);
  }

  /**
   * Record a counter payment for a visit with an outstanding PENDING_COUNTER balance.
   * Called by the operator from the service desk sidebar when collecting cash/EFT.
   * Updates the BookingPayment status to SUCCEEDED so subsequent QR scans proceed.
   */
  async recordCounterPayment(
    tenantId: string,
    visitId: string,
    staffId: string,
    dto: {
      amount?: number;
      method?: string;
      proofUrl?: string;
      notes?: string;
      sendReceipt?: boolean;
    },
  ) {
    const payment = await this.prisma.bookingPayment.findFirst({
      where: { visitId, tenantId, status: 'PENDING_COUNTER' as any },
    });

    if (!payment) {
      throw new BadRequestException(
        'No pending counter payment found for this visit.',
      );
    }

    const updated = await this.prisma.bookingPayment.update({
      where: { id: payment.id },
      data: {
        status: 'SUCCEEDED',
        method: (dto.method as any) || payment.method || 'CASH',
        amount: dto.amount ?? payment.amount,
        tenantNetAmount: dto.amount ?? payment.amount,
        proofUrl: dto.proofUrl || null,
        recordedByStaffId: staffId,
        description: dto.notes
          ? `Counter payment collected — ${dto.notes}`
          : 'Counter payment collected',
        updatedAt: new Date(),
      },
    });

    // Log the payment event
    await this.prisma.outboxEvent.create({
      data: {
        type: 'PAYMENT_RECORDED',
        payload: {
          visitId,
          tenantId,
          paymentId: updated.id,
          amount: updated.amount,
          currency: updated.currency,
          method: updated.method,
          recordedBy: staffId,
        },
      },
    });
    await this.invoiceService?.refreshBill(visitId);
    await this.events?.emitAsync(
      DomainEvents.VisitPaid,
      new VisitPaidEvent(visitId, tenantId, staffId, {
        paymentId: updated.id,
        asked: dto.sendReceipt,
      }),
    );

    return {
      success: true,
      payment: updated,
      message: `Payment of ${updated.currency} ${(updated.amount / 100).toFixed(2)} recorded successfully.`,
    };
  }
}
