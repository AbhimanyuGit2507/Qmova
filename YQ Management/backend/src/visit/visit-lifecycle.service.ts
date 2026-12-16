import { markVisitCalled } from './called-marker';
import { BOOKING_TX } from '../common/tx-options';
import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { assertTransition } from './visit-lifecycle';
import {
  DomainEvents,
  VisitCancelledEvent,
  VisitCheckedInEvent,
  VisitCompletedEvent,
} from '../events/domain-events';
import { VisitStepService } from '../visit-step/visit-step.service';
import { VisitQueryService } from './visit-query.service';
import { isPaymentMandatory } from './payment-gate';

/** Moving a visit through its states once it exists: check-in, call, start, complete, skip, cancel, no-show and transfer. */
@Injectable()
export class VisitLifecycleService {
  private readonly logger = new Logger(VisitLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly visitStepService: VisitStepService,
    private readonly queryService: VisitQueryService,
    private readonly events: EventEmitter2,
  ) {}

  async checkIn(id: string, tenantId: string) {
    const visit = await this.queryService.findOne(id, tenantId);
    assertTransition(visit.currentState, 'CHECKED_IN');

    // A booking for a later day cannot be checked in today.
    if (visit.scheduledTime && visit.locationId) {
      const loc = await this.prisma.location.findFirst({
        where: { id: visit.locationId, tenantId },
        select: { timezone: true },
      });
      const day = (d: Date) =>
        new Intl.DateTimeFormat('en-CA', {
          timeZone: loc?.timezone || 'UTC',
        }).format(d);
      if (day(new Date(visit.scheduledTime)) > day(new Date())) {
        throw new BadRequestException(
          'This booking is for a later day. Check in on the day of the visit.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.visit.update({
        where: { id: visit.id, currentState: visit.currentState },
        data: {
          currentState: 'CHECKED_IN',
          waitingStart: new Date(),
          checkInTime: new Date(),
          priority: 10,
        },
      });

      await tx.outboxEvent.create({
        data: {
          type: 'VISIT_CHECKED_IN',
          payload: {
            visitId: u.id,
            queueId: u.queueId,
            tenantId: u.tenantId,
            source: 'RECEPTIONIST',
          },
        },
      });

      if (u.serviceId) {
        await this.visitStepService.instantiateStepsForVisit(
          u.tenantId,
          u.id,
          u.serviceId,
          {
            accompanyingGuests: u.accompanyingGuests || 0,
            formResponses:
              (u.formResponses as Record<string, any>) || undefined,
            metadata: (u.metadata as Record<string, any>) || undefined,
          },
          tx,
        );
      }

      return u;
    });

    // WhatsApp confirmation to the customer (receptionist scan flow) is a
    // listener on the whatsapp side.
    this.events.emit(
      DomainEvents.VisitCheckedIn,
      new VisitCheckedInEvent(updated.id, tenantId, 'RECEPTIONIST'),
    );

    return updated;
  }

  async startService(id: string, tenantId: string, operatorId?: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { id, tenantId },
      include: {
        customer: { select: { name: true } },
        service: { select: { name: true } },
        queue: { select: { name: true } },
      },
    });
    if (!visit) throw new NotFoundException(`Visit with ID ${id} not found`);
    assertTransition(visit.currentState, 'IN_SERVICE');

    const started = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.visit.updateMany({
        where: {
          id,
          tenantId,
          currentState: visit.currentState,
        },
        data: {
          currentState: 'IN_SERVICE',
          serviceStart: new Date(),
          operatorId: operatorId || undefined,
        },
      });

      if (count === 0) {
        throw new ConflictException(
          'Visit is already being served or has completed/cancelled.',
        );
      }

      const updated = await tx.visit.findUniqueOrThrow({
        where: { id },
      });
      // Contextual Flow Support: ensure steps are instantiated if not already done
      const stepCount = await tx.visitStep.count({
        where: { visitId: updated.id },
      });
      if (stepCount === 0 && updated.serviceId) {
        await this.visitStepService.instantiateStepsForVisit(
          updated.tenantId,
          updated.id,
          updated.serviceId,
          {
            accompanyingGuests: updated.accompanyingGuests || 0,
            formResponses:
              (updated.formResponses as Record<string, any>) || undefined,
            metadata: (updated.metadata as Record<string, any>) || undefined,
          },
          tx,
        );
      }

      await tx.outboxEvent.create({
        data: {
          type: 'VISIT_STARTED',
          payload: {
            visitId: updated.id,
            queueId: updated.queueId,
            tenantId: updated.tenantId,
            displayId: updated.displayId,
            customerName: visit.customer?.name,
            serviceName: visit.service?.name,
            queueName: visit.queue?.name,
            currentState: 'IN_SERVICE',
          },
        },
      });

      return updated;
    }, BOOKING_TX);

    // Step activation writes the visit row this transaction just locked and
    // opens its own transactions, so it must run after commit.
    await this.activateAfterCommit(started.tenantId, started.id, operatorId);
    return this.prisma.visit.findUniqueOrThrow({ where: { id: started.id } });
  }

  /**
   * Announce-only: fires a VISIT_CALLED outbox event (TV display + WhatsApp
   * "It's your turn" notification) WITHOUT changing the visit state.
   * Receptionist uses this to call a customer to the desk before formally
   * starting service (e.g., to verify ID or scan QR first).
   */
  async announceVisit(id: string, tenantId: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { id, tenantId },
      include: {
        customer: { select: { name: true, phone: true } },
        service: { select: { name: true } },
        queue: { select: { name: true } },
        tenant: {
          select: {
            id: true,
            whatsappConnected: true,
            whatsappInstanceId: true,
          },
        },
      },
    });
    if (!visit) throw new NotFoundException(`Visit with ID ${id} not found`);
    if (['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(visit.currentState)) {
      throw new ConflictException(
        `Cannot announce a ${visit.currentState} visit`,
      );
    }

    const calledAt = await markVisitCalled(
      this.prisma,
      visit.id,
      visit.tenantId,
    );
    await this.prisma.outboxEvent.create({
      data: {
        type: 'VISIT_CALLED',
        payload: {
          visitId: visit.id,
          queueId: visit.queueId,
          tenantId: visit.tenantId,
          displayId: visit.displayId,
          customerName: visit.customer?.name,
          serviceName: visit.service?.name,
          queueName: visit.queue?.name,
          calledAt,
          announceOnly: true,
        },
      },
    });

    const isWhatsappConnected = Boolean(
      visit.tenant?.whatsappConnected && visit.tenant?.whatsappInstanceId,
    );

    return {
      success: true,
      announced: true,
      visitId: id,
      displayId: visit.displayId,
      customerName: visit.customer?.name,
      whatsappConnected: isWhatsappConnected,
      hasCustomerPhone: Boolean(visit.customer?.phone),
      whatsappSent: isWhatsappConnected && Boolean(visit.customer?.phone),
    };
  }

  async completeService(
    id: string,
    tenantId?: string,
    operatorId?: string,
    opts: { allowUnpaid?: boolean; forceComplete?: boolean } = {},
  ) {
    // 1. Pre-flight check: Is this a SEF (Service Execution Flow) visit?
    const visitPreCheck = await this.prisma.visit.findUnique({
      where: { id },
      include: {
        customer: { select: { name: true, phone: true } },
        service: {
          include: {
            serviceFlow: {
              select: { paymentTiming: true, allowUnpaidCheckout: true },
            },
          },
        },
        visitSteps: {
          where: { status: { in: ['ACTIVE', 'PENDING', 'DEFERRED'] } },
          orderBy: { stepOrder: 'asc' },
        },
        flow: { select: { paymentTiming: true, allowUnpaidCheckout: true } },
      },
    });

    if (!visitPreCheck) throw new NotFoundException('Visit not found');
    if (tenantId && visitPreCheck.tenantId !== tenantId) {
      throw new NotFoundException('Visit not found');
    }

    assertTransition(visitPreCheck.currentState, 'COMPLETED');

    // Comprehensive Payment Gate Check:
    // Determine whether payment is mandatory upfront for this service or journey flow:
    // Visits do not always carry flowId, so fall back to the service's flow.
    const paymentFlow =
      visitPreCheck.flow ?? visitPreCheck.service?.serviceFlow ?? null;
    const mandatory = isPaymentMandatory(
      visitPreCheck.service?.requiresPayment === true,
      paymentFlow?.paymentTiming,
    );
    const allowUnpaid =
      opts.allowUnpaid ||
      paymentFlow?.allowUnpaidCheckout === true ||
      !mandatory;

    if (!allowUnpaid) {
      const pendingPayments = await this.prisma.bookingPayment.findMany({
        where: {
          visitId: id,
          tenantId: visitPreCheck.tenantId,
          status: { in: ['PENDING', 'PENDING_COUNTER'] },
        },
      });

      const bill = await this.queryService.getVisitBill(id, tenantId);

      if (pendingPayments.length > 0 || bill.balanceDue > 0) {
        const pendingAmount =
          bill.balanceDue > 0
            ? bill.balanceDue
            : pendingPayments[0]?.amount || 0;
        const currency =
          bill.currency || visitPreCheck.service?.priceCurrency || 'ZAR';
        const customerName = visitPreCheck.customer?.name || 'Customer';

        throw new HttpException(
          {
            statusCode: HttpStatus.PAYMENT_REQUIRED,
            code: 'PAYMENT_REQUIRED',
            message: `Payment of ${currency} ${(pendingAmount / 100).toFixed(2)} is pending for ${customerName}`,
            amountDue: pendingAmount,
            currency,
            customerName,
            bill,
            pendingPayments,
          },
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
    } else {
      try {
        const bill = await this.queryService.getVisitBill(id, tenantId);
        if (bill.balanceDue > 0) {
          await this.prisma.visit.update({
            where: { id },
            data: { balanceDue: bill.balanceDue },
          });
        }
      } catch {}
    }

    // 2. If it is a SEF visit and explicitly requested to advance only (forceComplete === false)
    if (
      opts.forceComplete === false &&
      visitPreCheck.visitSteps &&
      visitPreCheck.visitSteps.length > 0
    ) {
      // Find the first active/actionable step and advance it
      const activeStep =
        visitPreCheck.visitSteps.find((s) => s.status === 'ACTIVE') ||
        visitPreCheck.visitSteps[0];
      if (activeStep) {
        // This handles completion, transition, and visit updates automatically
        await this.visitStepService.advanceStep(
          visitPreCheck.tenantId,
          activeStep.id,
          operatorId || 'SYSTEM',
          {},
        );
        return this.prisma.visit.findUnique({ where: { id } });
      }
    }

    // 3. Complete the visit (and resolve any pending SEF steps)
    const result = await this.prisma.$transaction(async (tx) => {
      if (visitPreCheck.visitSteps && visitPreCheck.visitSteps.length > 0) {
        // Complete any active steps
        await tx.visitStep.updateMany({
          where: { visitId: id, status: 'ACTIVE' },
          data: { status: 'DONE', completedAt: new Date() },
        });
        // Skip any remaining uncompleted steps
        await tx.visitStep.updateMany({
          where: {
            visitId: id,
            status: { in: ['PENDING', 'QUEUED', 'DEFERRED', 'LOCKED'] },
          },
          data: {
            status: 'SKIPPED',
            staffNotes: 'Visit completed early by staff',
          },
        });
      }

      const visit = await tx.visit.findUnique({
        where: { id },
        include: {
          visitSteps: {
            orderBy: { stepOrder: 'asc' },
          },
        },
      });
      if (!visit) throw new NotFoundException('Visit not found');

      let nextState: any = 'COMPLETED';
      let nextQueueId = visit.queueId;
      let nextItinerary = visit.itinerary;

      if (Array.isArray(visit.itinerary)) {
        const currentIdx = visit.itinerary.findIndex(
          (i: any) => i.status === 'ACTIVE',
        );
        if (currentIdx !== -1)
          (visit.itinerary[currentIdx] as any).status = 'COMPLETED';

        if (opts.forceComplete === false) {
          const nextIdx = visit.itinerary.findIndex(
            (i: any) => i.status === 'PENDING',
          );
          if (nextIdx !== -1) {
            (visit.itinerary[nextIdx] as any).status = 'ACTIVE';
            nextQueueId = (visit.itinerary[nextIdx] as any).queueId;
            nextState = 'WAITING';
          }
        } else {
          // Conclude all stages in itinerary
          for (let i = 0; i < visit.itinerary.length; i++) {
            if ((visit.itinerary[i] as any).status === 'PENDING') {
              (visit.itinerary[i] as any).status = 'SKIPPED';
            }
          }
          nextState = 'COMPLETED';
        }
        nextItinerary = visit.itinerary;
      }

      // If serviceStart was not previously recorded, look for the earliest activated step in SEF flow
      let resolvedServiceStart = visit.serviceStart;
      if (
        !resolvedServiceStart &&
        visit.visitSteps &&
        visit.visitSteps.length > 0
      ) {
        const sortedActivated = visit.visitSteps
          .filter((s: any) => s.activatedAt)
          .sort(
            (a: any, b: any) =>
              new Date(a.activatedAt).getTime() -
              new Date(b.activatedAt).getTime(),
          );
        if (sortedActivated.length > 0) {
          resolvedServiceStart = sortedActivated[0].activatedAt;
        }
      }
      if (!resolvedServiceStart) {
        resolvedServiceStart = new Date();
      }

      const updated = await tx.visit.update({
        where: { id, currentState: visit.currentState },
        data: {
          currentState: nextState,
          completedAt:
            nextState === 'COMPLETED' ? new Date() : visit.completedAt,
          serviceEnd: new Date(),
          operatorId: operatorId || visit.operatorId,
          serviceStart: resolvedServiceStart,
          itinerary: nextItinerary as any,
          queueId: nextQueueId,
          currentStepId: nextState === 'COMPLETED' ? null : visit.currentStepId,
        },
      });

      if (nextState === 'COMPLETED') {
        const actualDurationMs =
          updated.completedAt!.getTime() - updated.serviceStart!.getTime();
        const actualDurationMins = Math.max(
          1,
          Math.round(actualDurationMs / 60000),
        );

        const service = await tx.service.findUnique({
          where: { id: updated.serviceId },
        });
        if (service) {
          const currentEma =
            service.emaExpectedDuration || service.expectedDuration || 30;
          const alpha = 0.2;
          const newEma = actualDurationMins * alpha + currentEma * (1 - alpha);

          await tx.service.update({
            where: { id: service.id },
            data: { emaExpectedDuration: parseFloat(newEma.toFixed(2)) },
          });
        }

        await tx.outboxEvent.create({
          data: {
            type: 'VISIT_COMPLETED',
            payload: {
              visitId: updated.id,
              queueId: updated.queueId,
              tenantId: updated.tenantId,
            },
          },
        });
        await tx.outboxEvent.create({
          data: {
            type: 'VISIT_UPDATED',
            payload: {
              visitId: updated.id,
              queueId: updated.queueId,
              tenantId: updated.tenantId,
            },
          },
        });
      } else {
        await tx.outboxEvent.create({
          data: {
            type: 'TOKEN_TRANSFERRED',
            payload: {
              visitId: updated.id,
              previousQueueId: visit.queueId,
              queueId: updated.queueId,
              tenantId: updated.tenantId,
            },
          },
        });
      }

      return updated;
    });

    // Fire-and-forget: the appointment side refreshes the rolling avg actual
    // duration for this service (non-critical).
    if (result?.serviceId && result?.tenantId) {
      this.events.emit(
        DomainEvents.VisitCompleted,
        new VisitCompletedEvent(result.id, result.tenantId, result.serviceId),
      );
    }

    return result;
  }

  /** Activates the first pending step once the visit transaction committed. Never throws. */
  private async activateAfterCommit(
    tenantId: string,
    visitId: string,
    operatorId?: string,
  ): Promise<void> {
    try {
      await this.visitStepService.activateFirstPendingStep(
        tenantId,
        visitId,
        operatorId,
      );
    } catch (e: any) {
      this.logger.error(
        `Step activation failed after commit for visit ${visitId}: ${e?.message}`,
        e?.stack,
      );
    }
  }

  async advanceTurn(queueId: string, operatorId?: string) {
    const called = await this.prisma.$transaction(async (tx) => {
      let operatorSkills: string[] = [];
      if (operatorId) {
        const user = await tx.user.findUnique({
          where: { id: operatorId },
          select: { skills: true },
        });
        if (user && user.skills) {
          operatorSkills = user.skills;
        }
      }

      const waitingVisits = await tx.visit.findMany({
        where: { queueId, currentState: { in: ['WAITING', 'CHECKED_IN'] } },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        include: {
          service: { select: { requiredSkills: true, name: true } },
          customer: { select: { name: true } },
          queue: { select: { name: true } },
        },
      });

      if (waitingVisits.length === 0) return null; // Queue is empty

      let selectedVisit = waitingVisits[0];

      // Skill-based matchmaking: Try to find the highest-priority visit that the operator is qualified for
      if (operatorSkills.length > 0) {
        const qualifiedVisit = waitingVisits.find((v) => {
          const req = v.service?.requiredSkills || [];
          if (req.length === 0) return true; // No skills required
          return req.every((skill) => operatorSkills.includes(skill));
        });
        if (qualifiedVisit) {
          selectedVisit = qualifiedVisit;
        }
      }

      const visit = await tx.visit.update({
        where: { id: selectedVisit.id },
        data: {
          currentState: 'IN_SERVICE',
          serviceStart: new Date(),
          operatorId,
        },
      });

      await tx.outboxEvent.create({
        data: {
          type: 'VISIT_CALLED',
          payload: {
            visitId: visit.id,
            queueId,
            tenantId: visit.tenantId,
            displayId: visit.displayId,
            customerName: selectedVisit.customer?.name,
            serviceName: selectedVisit.service?.name,
            queueName: selectedVisit.queue?.name,
          },
        },
      });

      return visit;
    }, BOOKING_TX);

    if (!called) return null;
    // Contextual Flow Support: activate the first pending step after commit.
    await this.activateAfterCommit(called.tenantId, called.id, operatorId);
    return this.prisma.visit.findUniqueOrThrow({ where: { id: called.id } });
  }

  async skipVisit(visitId: string, tenantId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const visit = await tx.visit.findUnique({ where: { id: visitId } });
      if (!visit || (tenantId && visit.tenantId !== tenantId)) {
        throw new NotFoundException('Visit not found');
      }
      assertTransition(visit.currentState, 'MISSED');

      const updated = await tx.visit.update({
        where: { id: visitId, currentState: visit.currentState },
        data: {
          currentState: 'MISSED',
          completedAt: new Date(),
        },
      });

      await tx.outboxEvent.create({
        data: {
          type: 'VISIT_MISSED',
          payload: {
            visitId: updated.id,
            queueId: updated.queueId,
            tenantId: updated.tenantId,
          },
        },
      });

      return updated;
    });
  }

  async cancelVisit(
    visitId: string,
    tenantId?: string,
    operatorId?: string,
    cancelledBy?: string,
    cancelReason?: string,
    options?: {
      reasonCategory?: string;
      notes?: string;
      refundApplicable?: boolean;
      customMessage?: string;
    },
  ) {
    let cancelledEvent: VisitCancelledEvent | undefined;
    const cancelled = await this.prisma.$transaction(async (tx) => {
      const visit = await tx.visit.findUnique({
        where: { id: visitId },
        include: { customer: true, queue: true, service: true, location: true },
      });
      if (!visit) throw new NotFoundException('Visit not found');

      if (tenantId && visit.tenantId !== tenantId) {
        throw new NotFoundException('Visit not found in this tenant');
      }

      assertTransition(visit.currentState, 'CANCELLED');

      const defaultReason =
        cancelledBy === 'CUSTOMER'
          ? 'Cancelled by customer'
          : 'Cancelled by staff';

      const formattedReason =
        cancelReason ||
        options?.notes ||
        options?.customMessage ||
        defaultReason;

      const existingMeta =
        typeof visit.metadata === 'object' && visit.metadata !== null
          ? (visit.metadata as Record<string, any>)
          : {};

      const updated = await tx.visit.update({
        where: { id: visitId, currentState: visit.currentState },
        data: {
          currentState: 'CANCELLED',
          completedAt: new Date(),
          operatorId: operatorId || visit.operatorId,
          cancelledBy: cancelledBy || 'MANAGER',
          cancelReason: formattedReason,
          metadata: {
            ...existingMeta,
            cancellation: {
              reason: formattedReason,
              category: options?.reasonCategory || 'OTHER',
              notes: options?.notes || null,
              refundApplicable: !!options?.refundApplicable,
              cancelledAt: new Date().toISOString(),
              cancelledBy: cancelledBy || 'MANAGER',
            },
          },
        },
        include: { customer: true, queue: true, service: true, location: true },
      });

      if (visit.appointmentId) {
        await tx.appointment
          .update({
            where: { id: visit.appointmentId },
            data: { status: 'CANCELLED' },
          })
          .catch(() => null);
      }

      await tx.outboxEvent.create({
        data: {
          type: 'VISIT_CANCELLED',
          payload: {
            visitId: updated.id,
            queueId: updated.queueId,
            tenantId: updated.tenantId,
            cancelledBy: updated.cancelledBy,
            cancelReason: updated.cancelReason,
            reasonCategory: options?.reasonCategory,
            refundApplicable: !!options?.refundApplicable,
            customMessage: options?.customMessage || options?.notes,
          },
        },
      });

      // Multi-channel customer messaging is a communication-side listener;
      // emitted after commit so a rolled-back cancel never notifies anyone.
      cancelledEvent = new VisitCancelledEvent(
        updated.tenantId,
        updated.id,
        visit.currentState,
        updated.customer?.phone,
        updated.customer?.name,
        updated.queue?.name || updated.service?.name,
        formattedReason,
        !!options?.refundApplicable,
      );

      return updated;
    });
    if (cancelledEvent) {
      this.events.emit(DomainEvents.VisitCancelled, cancelledEvent);
    }
    return cancelled;
  }

  async markNoShow(
    visitId: string,
    tenantId?: string,
    operatorId?: string,
    reason?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const visit = await tx.visit.findUnique({
        where: { id: visitId },
        include: { customer: true, queue: true, service: true, location: true },
      });
      if (!visit) throw new NotFoundException('Visit not found');

      if (tenantId && visit.tenantId !== tenantId) {
        throw new NotFoundException('Visit not found in this workspace');
      }

      assertTransition(visit.currentState, 'NO_SHOW');

      const noShowReason = reason || 'Customer did not show up (No-Show)';

      const existingMeta =
        typeof visit.metadata === 'object' && visit.metadata !== null
          ? (visit.metadata as Record<string, any>)
          : {};

      const updated = await tx.visit.update({
        where: { id: visitId, currentState: visit.currentState },
        data: {
          currentState: 'NO_SHOW',
          completedAt: new Date(),
          operatorId: operatorId || visit.operatorId,
          cancelReason: noShowReason,
          metadata: {
            ...existingMeta,
            noShow: {
              markedAt: new Date().toISOString(),
              operatorId: operatorId || visit.operatorId,
              reason: noShowReason,
            },
          },
        },
        include: { customer: true, queue: true, service: true, location: true },
      });

      await tx.outboxEvent.create({
        data: {
          type: 'VISIT_MISSED',
          payload: {
            visitId: updated.id,
            queueId: updated.queueId,
            tenantId: updated.tenantId,
            reason: noShowReason,
          },
        },
      });

      return updated;
    });
  }

  async transferVisit(
    visitId: string,
    nextQueueId: string,
    tenantId: string,
    operatorId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const visit = await tx.visit.findUnique({
        where: { id: visitId, tenantId },
      });
      if (!visit) throw new NotFoundException('Visit not found');

      const nextQueue = await tx.queue.findUnique({
        where: { id: nextQueueId, tenantId },
        include: { services: true },
      });
      if (!nextQueue) throw new NotFoundException('Target queue not found');

      assertTransition(visit.currentState, 'WAITING');

      // Unify Routing: Prevent manual transfer from breaking the ServiceFlow state machine
      const activeSteps = await tx.visitStep.count({
        where: { visitId, status: { in: ['PENDING', 'ACTIVE'] } },
      });

      if (activeSteps > 0) {
        throw new BadRequestException(
          'Cannot manually transfer a ticket that is active in a Service Flow. Please use the workflow actions (Complete/Skip) to progress this visit.',
        );
      }

      // Unify Routing: Update the serviceId if the target queue is dedicated to a single service.
      const serviceUpdate =
        nextQueue.services.length === 1
          ? nextQueue.services[0].id
          : visit.serviceId;

      const updated = await tx.visit.update({
        where: { id: visitId, currentState: visit.currentState },
        data: {
          queueId: nextQueueId,
          serviceId: serviceUpdate,
          currentState: 'WAITING',
        },
      });

      await tx.outboxEvent.create({
        data: {
          type: 'TOKEN_TRANSFERRED',
          payload: {
            visitId: updated.id,
            previousQueueId: visit.queueId,
            queueId: updated.queueId,
            tenantId: updated.tenantId,
          },
        },
      });
      return updated;
    });
  }
}
