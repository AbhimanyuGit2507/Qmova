import { seatingOpenSince } from '../seating/seating.limits';
import {
  asksForRatings,
  normalizeCustomerExperience,
  planLook,
  ratingsInPlan,
} from '@yq/shared';
import { assertNearBranch } from './near-branch';
import { billOf } from '../invoice/visit-bill';
import { awaitingPayment } from './awaiting-payment';
import { isCalledNow } from './called-marker';
import { holdsMoneyFor, refundIsOpen } from './customer-cancel';
import {
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Injectable,
  Optional,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import {
  AppointmentStatusChangedEvent,
  DomainEvents,
  RealtimePeopleEvent,
} from '../events/domain-events';
import { queuePlace } from './queue-place';
import { getPhoneVariants } from '../common/phone.util';
import { ServiceService } from '../service/service.service';
import { assertCheckInDay } from './check-in-day';
import { claimSlot } from '../booking/slot-capacity';
import { customerCanSkip } from '../visit-step/stage-route';
import { RealtimeBus } from '../events/realtime.bus';
import {
  googleReviewUrl,
  isLowCsat,
  lowScoreAlertBody,
  raiseRecoveryAlert,
} from '../communication/csat-recovery';
import { RedisService } from '../redis/redis.service';
import { movedTicketNumber } from './display-id';

/** What a customer can do with their own ticket link: look it up, track it, cancel it, reschedule it, rate it. */
const RUNNING_LATE_MINUTES = [5, 10, 15, 30];
const RUNNING_LATE_STATES = ['SCHEDULED', 'CREATED', 'CHECKED_IN', 'WAITING'];

/**
 * Answers to the business's own questions, kept under the wording the customer
 * saw. Anything that is not one of its questions is dropped: this comes from a
 * public page.
 */
function answersByQuestion(
  customerExperience: unknown,
  given?: Record<string, unknown>,
): Record<string, string> | null {
  if (!given || typeof given !== 'object') return null;
  const kept: Record<string, string> = {};
  const questions =
    normalizeCustomerExperience(customerExperience).feedback?.questions ?? [];
  for (const q of questions) {
    const answer = given[q.id || q.label];
    const text =
      answer === true
        ? 'Yes'
        : Array.isArray(answer)
          ? answer.map(String).join(', ')
          : typeof answer === 'string' || typeof answer === 'number'
            ? String(answer).trim()
            : '';
    if (!text) continue;
    kept[q.label] =
      q.type === 'rating' ? `${text} out of 5` : text.slice(0, 1000);
  }
  return Object.keys(kept).length ? kept : null;
}

@Injectable()
export class VisitPublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
    private readonly redis: RedisService,
    @Optional()
    @Inject(forwardRef(() => ServiceService))
    private readonly serviceService?: ServiceService,
  ) {}

  async findVisitsByPhone(phone: string) {
    const clean = phone.trim();
    const isEmail = clean.includes('@');
    if (isEmail) {
      return this.findVisitsByContact(clean);
    }
    const { variants, digits } = getPhoneVariants(clean);
    const conditions: any[] = [{ phone: { in: variants } }];
    if (digits.length >= 7) {
      conditions.push({ phone: { contains: digits.slice(-10) } });
    }

    return this.prisma.visit.findMany({
      where: { customer: { OR: conditions } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        accessToken: true,
        displayId: true,
        currentState: true,
        scheduledTime: true,
        waitingStart: true,
        service: { select: { name: true } },
        queue: { select: { name: true, location: { select: { name: true } } } },
        tenant: { select: { name: true } },
      },
    });
  }

  /**
   * INTERNAL ONLY. Returns bearer access tokens — never expose the result of
   * this method directly on an unauthenticated endpoint. The public lookup
   * delivers these links to the contact itself (see PublicVisitController).
   */
  async findVisitsByContact(contact: string) {
    const clean = contact.trim();
    const isEmail = clean.includes('@');
    let customerWhere: any;
    if (isEmail) {
      customerWhere = { email: { equals: clean, mode: 'insensitive' } };
    } else {
      const { variants, digits } = getPhoneVariants(clean);
      const conditions: any[] = [{ phone: { in: variants } }];
      if (digits.length >= 7) {
        conditions.push({ phone: { contains: digits.slice(-10) } });
      }
      customerWhere = { OR: conditions };
    }

    return this.prisma.visit.findMany({
      where: { customer: customerWhere },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        tenantId: true,
        accessToken: true,
        displayId: true,
        currentState: true,
        scheduledTime: true,
        waitingStart: true,
        service: { select: { name: true } },
        queue: { select: { name: true, location: { select: { name: true } } } },
        tenant: {
          select: {
            name: true,
            subdomain: true,
            customPortalDomain: true,
            customPortalDomainStatus: true,
          },
        },
      },
    });
  }

  private async assertNotLegacyVisitId(tokenOrId: string): Promise<void> {
    const legacy = await this.prisma.visit.findFirst({
      where: { id: tokenOrId },
      select: { id: true },
    });
    if (legacy) {
      throw new ForbiddenException(
        'This ticket link is outdated and no longer supported. Please use Find My Bookings to receive your private tracking link.',
      );
    }
  }

  async findOnePublic(accessToken: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      select: {
        id: true,
        queueId: true,
        serviceId: true,
        displayId: true,
        accessToken: true,
        currentState: true,
        waitingStart: true,
        createdAt: true,
        completedAt: true,
        serviceStart: true,
        serviceEnd: true,
        rating: true,
        feedbackText: true,
        accompanyingGuests: true,
        cancelReason: true,
        cancelledBy: true,
        metadata: true,
        lineItems: true,
        customer: { select: { name: true } },
        service: {
          select: {
            name: true,
            expectedDuration: true,
            requireManualCheckIn: true,
            basePrice: true,
            asksPartySize: true,
            priceCurrency: true,
            enableCatalog: true,
            // A seating list with a day is over a few days later.
            seatingPlans: {
              where: {
                open: true,
                OR: [
                  { eventDate: null },
                  { eventDate: { gt: seatingOpenSince() } },
                ],
              },
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { code: true, kind: true },
            },
            catalog: {
              select: {
                items: {
                  where: { isAvailable: true },
                  orderBy: { sortOrder: 'asc' },
                  select: {
                    id: true,
                    name: true,
                    description: true,
                    category: true,
                    unitPrice: true,
                    currency: true,
                    imageUrl: true,
                    maxQty: true,
                  },
                },
              },
            },
            serviceFlow: {
              select: {
                isActive: true,
                paymentTiming: true,
                checkinPayMode: true,
                autoSendInvoice: true,
                allowUnpaidCheckout: true,
              },
            },
          },
        },
        queue: { select: { name: true, status: true } },
        location: {
          select: {
            id: true,
            name: true,
            slug: true,
            address: true,
            city: true,
            timezone: true,
            latitude: true,
            longitude: true,
            checkinRadiusMeters: true,
            googlePlaceId: true,
          },
        },
        bookingPayments: {
          select: {
            status: true,
            amount: true,
            refundedAmount: true,
            method: true,
          },
        },
        visitInvoice: {
          select: {
            id: true,
            invoiceNumber: true,
            subtotal: true,
            totalTax: true,
            total: true,
            currency: true,
            status: true,
            lineItemsSnap: true,
            taxLines: true,
            paidAt: true,
          },
        },
        scheduledTime: true,
        language: true,
        tenant: {
          select: {
            id: true,
            name: true,
            subdomain: true,
            branding: true,
            whatsappConnected: true,
            supportEmail: true,
            supportPhone: true,
            showSupportInfo: true,
            taxConfig: true,
            enableSmartReviews: true,
            reviewWaitThresholdMins: true,
            customerExperience: true,
            communicationConfig: true,
            emailSettings: { select: { googleReviewUrl: true } },
            customPortalDomainStatus: true,
            subscriptions: {
              select: {
                status: true,
                metadata: true,
                plan: { select: { features: true } },
              },
            },
            paymentAccount: {
              select: {
                connectedAccountId: true,
                chargesEnabled: true,
                provider: true,
                paystackSubaccountCode: true,
                accountStatus: true,
              },
            },
          },
        },
        visitSteps: {
          select: {
            id: true,
            stepOrder: true,
            name: true,
            type: true,
            status: true,
            deferredUntil: true,
            templateStep: {
              select: {
                type: true,
                trigger: true,
                isOptional: true,
                customerInstruction: true,
                locationDescription: true,
                floorNumber: true,
                roomNumber: true,
                buildingWing: true,
                stepPrice: true,
                stepPriceCurrency: true,
                isPriceVariable: true,
                customerView: true,
                formConfig: true,
                notifyCustomerOnActivation: true,
                orderItems: true,
                orderMultiSelect: true,
                orderShowPrices: true,
                orderCatalogId: true,
              },
            },
            paymentStatus: true,
          },
          orderBy: { stepOrder: 'asc' },
        },
      },
    });
    if (!visit) {
      await this.assertNotLegacyVisitId(accessToken);
      throw new NotFoundException(
        `Visit with accessToken ${accessToken} not found`,
      );
    }

    let position = 0;
    let ewt = 0;

    if (
      visit.currentState === 'WAITING' ||
      visit.currentState === 'CHECKED_IN'
    ) {
      const place = await queuePlace(this.prisma, visit);
      position = place.position;
      ewt = place.waitMinutes;
    }

    const isTerminal = ['CANCELLED', 'NO_SHOW', 'MISSED'].includes(
      visit.currentState,
    );

    const mappedSteps = (visit.visitSteps || []).map((step: any) => {
      let orderItems = step.templateStep?.orderItems;
      if (
        (step.type === 'ORDER' || step.templateStep?.type === 'ORDER') &&
        (!orderItems ||
          (Array.isArray(orderItems) && orderItems.length === 0)) &&
        visit.service?.catalog?.items?.length
      ) {
        orderItems = visit.service.catalog.items;
      }

      // If the visit is in a terminal non-completed state (NO_SHOW, CANCELLED, MISSED),
      // any step that was not finished (i.e. not DONE) is marked as SKIPPED / closed
      let stepStatus = step.status;
      if (isTerminal && stepStatus !== 'DONE') {
        stepStatus = 'SKIPPED';
      }

      return {
        ...step,
        status: stepStatus,
        templateStep: step.templateStep
          ? {
              ...step.templateStep,
              isOptional: customerCanSkip(step.templateStep),
              orderItems,
            }
          : undefined,
      };
    });

    // metadata can hold staff notes and triage: only what the page shows leaves here.
    const { metadata, lineItems, bookingPayments, ...shown } = visit;
    const meta = (metadata ?? {}) as {
      lastAnnouncedAt?: string;
      calledTo?: string | null;
      runningLate?: unknown;
    };

    const { subscriptions, ...tenant } = shown.tenant;
    const look = planLook({ ...tenant, subscriptions });
    const asks = asksForRatings(shown.tenant);

    return {
      token: {
        ...shown,
        tenant: {
          ...tenant,
          branding: look.customBranding ? tenant.branding : null,
          planFeatures: look,
          enableSmartReviews: asks,
          emailSettings: {
            googleReviewUrl: asks ? googleReviewUrl(visit) : null,
          },
        },
        seatCode: visit.service?.seatingPlans?.[0]?.code ?? null,
        seatKind: visit.service?.seatingPlans?.[0]?.kind ?? null,
        calledTo: meta.calledTo ?? null,
        payAtDesk: Boolean(awaitingPayment(visit.currentState, metadata)),
        bill: billOf({ ...shown, metadata, lineItems, bookingPayments }),
        refundToDecide: refundIsOpen(visit),
        visitSteps: mappedSteps,
        status: visit.currentState,
        customerName: visit.customer?.name,
        scheduledFor: visit.scheduledTime,
        checkedIn: visit.currentState !== 'SCHEDULED',
        cancelReason: visit.cancelReason,
        cancelledBy: visit.cancelledBy,
        metadata: {
          lastAnnouncedAt: isCalledNow(visit.currentState, metadata)
            ? meta.lastAnnouncedAt
            : undefined,
          runningLate: meta.runningLate,
        },
        queue: {
          name: visit.queue?.name,
          status: visit.queue?.status,
          requireManualCheckIn: visit.service?.requireManualCheckIn || false,
        },
      },
      position,
      estimatedWaitTime: ewt,
      isScheduled: !!visit.scheduledTime,
      isQueuePaused:
        visit.queue?.status === 'PAUSED' ||
        visit.queue?.status === 'PAUSED_FOR_EMERGENCY',
    };
  }

  async findMultiplePublic(accessTokens: string[]) {
    const visits = await this.prisma.visit.findMany({
      where: { accessToken: { in: accessTokens } },
      select: {
        id: true,
        queueId: true,
        displayId: true,
        accessToken: true,
        currentState: true,
        priority: true,
        waitingStart: true,
        createdAt: true,
        completedAt: true,
        serviceStart: true,
        scheduledTime: true,
        appointmentId: true,
        accompanyingGuests: true,
        metadata: true,
        lineItems: true,
        customer: { select: { name: true } },
        service: {
          select: {
            id: true,
            name: true,
            expectedDuration: true,
            emaExpectedDuration: true,
            basePrice: true,
            asksPartySize: true,
            priceCurrency: true,
            serviceFlow: {
              select: {
                isActive: true,
                paymentTiming: true,
                checkinPayMode: true,
              },
            },
          },
        },
        // timezone: the passes page shows times in the branch zone, not the viewer's.
        location: { select: { name: true, address: true, timezone: true } },
        tenant: { select: { name: true, taxConfig: true } },
        queue: { select: { status: true } },
        bookingPayments: {
          select: {
            id: true,
            status: true,
            amount: true,
            refundedAmount: true,
            currency: true,
            method: true,
            createdAt: true,
          },
        },
        visitInvoice: {
          select: {
            id: true,
            invoiceNumber: true,
            subtotal: true,
            totalTax: true,
            total: true,
            currency: true,
            status: true,
            lineItemsSnap: true,
            taxLines: true,
            paidAt: true,
          },
        },
        visitSteps: {
          select: {
            id: true,
            stepOrder: true,
            name: true,
            status: true,
            selectedItems: true,
            templateStep: {
              select: {
                type: true,
                customerInstruction: true,
                locationDescription: true,
                stepPrice: true,
                stepPriceCurrency: true,
                isPriceVariable: true,
                orderItems: true,
                orderMultiSelect: true,
                orderShowPrices: true,
                orderCatalogId: true,
              },
            },
            amountCharged: true,
            paymentStatus: true,
          },
          orderBy: { stepOrder: 'asc' },
        },
      },
    });

    return Promise.all(
      // metadata can hold staff notes: only the time of the call leaves here.
      visits.map(async ({ metadata, lineItems, ...visit }) => {
        let position = 0;
        let ewt = 0;

        if (
          visit.currentState === 'WAITING' ||
          visit.currentState === 'CHECKED_IN'
        ) {
          const place = await queuePlace(this.prisma, visit);
          position = place.position;
          ewt = place.waitMinutes;
        }

        return {
          ...visit,
          position,
          estimatedWaitTime: ewt,
          isScheduled: !!visit.scheduledTime,
          calledAt: isCalledNow(visit.currentState, metadata)
            ? (metadata as { lastAnnouncedAt: string }).lastAnnouncedAt
            : null,
          calledTo:
            (metadata as { calledTo?: string } | null)?.calledTo ?? null,
          payAtDesk: Boolean(awaitingPayment(visit.currentState, metadata)),
          bill: billOf({ ...visit, metadata, lineItems }),
          refundToDecide: refundIsOpen({ ...visit, metadata }),
        };
      }),
    );
  }

  async cancelPublicVisit(accessToken: string, reason?: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      include: {
        queue: { include: { location: true } },
        customer: true,
        tenant: true,
      },
    });

    if (!visit) {
      await this.assertNotLegacyVisitId(accessToken);
      throw new NotFoundException('Visit not found');
    }

    if (
      visit.currentState === 'COMPLETED' ||
      visit.currentState === 'CANCELLED' ||
      visit.currentState === 'MISSED'
    ) {
      throw new BadRequestException(
        `Visit is already ${visit.currentState.toLowerCase()}`,
      );
    }

    // The work has started, or is done and still to be paid for.
    if (visit.currentState === 'IN_SERVICE') {
      throw new BadRequestException(
        'Your visit has already started. Please talk to our team.',
      );
    }

    const existingMeta =
      typeof visit.metadata === 'object' && visit.metadata !== null
        ? (visit.metadata as Record<string, any>)
        : {};
    const formattedReason = reason?.trim() || 'Cancelled by customer';

    const result = await this.prisma.$transaction(async (tx) => {
      // Take the visit first: a second press, or staff who start at the same
      // moment, find it changed. A payment that lands now sees it cancelled.
      const { count } = await tx.visit.updateMany({
        where: { id: visit.id, currentState: visit.currentState },
        data: { currentState: 'CANCELLED', completedAt: new Date() },
      });
      if (count === 0) {
        throw new ConflictException(
          'Your visit has just changed. Please check it and try again.',
        );
      }
      const refundRequested = await holdsMoneyFor(tx, visit.id);
      const updated = await tx.visit.update({
        where: { id: visit.id },
        data: {
          cancelledBy: 'CUSTOMER',
          cancelReason: formattedReason,
          metadata: {
            ...existingMeta,
            cancellation: {
              reason: formattedReason,
              category: 'CUSTOMER_REQUEST',
              cancelledAt: new Date().toISOString(),
              cancelledBy: 'CUSTOMER',
              refundRequested,
            },
          },
        },
        include: { customer: true, queue: true, service: true, tenant: true },
      });
      if (visit.appointmentId) {
        await tx.appointment.updateMany({
          // REJECTED = never paid for: not a cancellation, so no fee.
          where: { id: visit.appointmentId, status: { not: 'REJECTED' } },
          data: { status: 'CANCELLED' },
        });
      }
      await tx.outboxEvent.create({
        data: {
          type: 'VISIT_CANCELLED',
          payload: {
            visitId: updated.id,
            queueId: updated.queueId,
            tenantId: updated.tenantId,
            cancelledBy: 'CUSTOMER',
            cancelReason: formattedReason,
            reasonCategory: 'CUSTOMER_REQUEST',
            refundRequested,
          },
        },
      });
      return { updated, refundRequested };
    });

    return {
      success: true,
      visit: result.updated,
      refundRequested: result.refundRequested,
    };
  }

  /**
   * Customer-submitted CSAT rating (public, validated by accessToken).
   * One-time only — silently ignores if already rated.
   * Looks up the visit by its unique accessToken UUID.
   */
  async rateVisit(
    accessToken: string,
    rating: number,
    feedbackText?: string,
    feedbackAnswers?: Record<string, unknown>,
  ) {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      select: {
        id: true,
        tenantId: true,
        displayId: true,
        rating: true,
        currentState: true,
        metadata: true,
        customer: { select: { phone: true } },
        tenant: {
          select: {
            customerExperience: true,
            subscriptions: {
              select: {
                status: true,
                metadata: true,
                plan: { select: { features: true } },
              },
            },
          },
        },
      },
    });

    if (!visit) {
      await this.assertNotLegacyVisitId(accessToken);
      throw new NotFoundException('Visit not found or invalid token');
    }
    // Only allow rating completed visits; ignore if already rated
    if (visit.rating !== null) return { success: true, alreadyRated: true };
    if (visit.currentState !== 'COMPLETED') {
      return { success: false, message: 'Visit is not yet completed' };
    }

    const clampedRating = Math.min(5, Math.max(1, Math.round(rating)));
    const existingMeta =
      typeof visit.metadata === 'object' && visit.metadata !== null
        ? (visit.metadata as Record<string, unknown>)
        : {};
    const answers = answersByQuestion(
      visit.tenant?.customerExperience,
      feedbackAnswers,
    );
    await this.prisma.visit.update({
      where: { id: visit.id },
      data: {
        rating: clampedRating,
        feedbackText: feedbackText?.trim().slice(0, 2000) || null,
        ...(answers
          ? { metadata: { ...existingMeta, feedbackAnswers: answers } as any }
          : {}),
      },
    });

    const bus = new RealtimeBus(this.events);
    bus.visitRated(visit.tenantId, visit.id);

    // Low score: alert the manager privately. The customer's rating is already saved either way.
    if (isLowCsat(clampedRating) && ratingsInPlan(visit.tenant)) {
      await raiseRecoveryAlert(
        this.prisma,
        {
          tenantId: visit.tenantId,
          customerPhone: visit.customer?.phone,
          visitId: visit.id,
          body: lowScoreAlertBody(clampedRating, visit.displayId, feedbackText),
        },
        bus,
      ).catch(() => undefined);
    }

    return { success: true, rating: clampedRating };
  }

  async confirmPublicVisit(
    accessToken: string,
    coords?: { latitude?: number; longitude?: number },
  ) {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      select: {
        id: true,
        tenantId: true,
        queueId: true,
        currentState: true,
        waitingStart: true,
        scheduledTime: true,
        metadata: true,
        location: {
          select: {
            id: true,
            name: true,
            timezone: true,
            latitude: true,
            longitude: true,
            checkinRadiusMeters: true,
          },
        },
        tenant: {
          select: {
            customerExperience: true,
          },
        },
      },
    });
    if (!visit) {
      await this.assertNotLegacyVisitId(accessToken);
      throw new NotFoundException('Visit not found');
    }

    const canTransitionCheckIn =
      visit.currentState === 'SCHEDULED' || visit.currentState === 'CREATED';
    if (canTransitionCheckIn && visit.scheduledTime) {
      assertCheckInDay(visit.scheduledTime, visit.location?.timezone);
    }

    assertNearBranch(visit.tenant?.customerExperience, visit.location, coords);

    const existingMeta =
      typeof visit.metadata === 'object' && visit.metadata !== null
        ? (visit.metadata as Record<string, unknown>)
        : {};
    const nextState = canTransitionCheckIn ? 'CHECKED_IN' : visit.currentState;

    await this.prisma.visit.update({
      where: { id: visit.id },
      data: {
        ...(canTransitionCheckIn
          ? {
              currentState: 'CHECKED_IN',
              waitingStart: visit.waitingStart || new Date(),
            }
          : {}),
        metadata: {
          ...existingMeta,
          customerConfirmedAt: new Date().toISOString(),
          ...(coords?.latitude != null && coords?.longitude != null
            ? { checkinCoords: { lat: coords.latitude, lng: coords.longitude } }
            : {}),
        },
      },
    });
    if (visit.queueId) {
      await this.prisma.outboxEvent.create({
        data: {
          type: 'VISIT_UPDATED',
          payload: {
            visitId: visit.id,
            tenantId: visit.tenantId,
            queueId: visit.queueId,
            currentState: nextState,
          },
        },
      });
    }
    return {
      success: true,
      currentState: nextState,
    };
  }

  async getRescheduleAvailableDatesPublic(
    accessToken: string,
    month?: number,
    year?: number,
  ): Promise<string[]> {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      select: { serviceId: true },
    });
    if (!visit || !visit.serviceId) {
      if (!visit) await this.assertNotLegacyVisitId(accessToken);
      throw new NotFoundException('Scheduled booking not found');
    }
    if (!this.serviceService) {
      return [];
    }
    const now = new Date();
    const targetMonth =
      month && month >= 1 && month <= 12 ? month : now.getUTCMonth() + 1;
    const targetYear =
      year && year >= 2020 && year <= 2100 ? year : now.getUTCFullYear();
    return this.serviceService.getAvailableDates(
      visit.serviceId,
      targetMonth,
      targetYear,
    );
  }

  async getRescheduleSlotsPublic(accessToken: string, date: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      select: {
        serviceId: true,
        assignedStaffId: true,
        service: { select: { expectedDuration: true } },
      },
    });
    if (!visit || !visit.serviceId) {
      if (!visit) await this.assertNotLegacyVisitId(accessToken);
      throw new NotFoundException('Scheduled booking not found');
    }
    if (!this.serviceService) {
      return [];
    }
    return this.serviceService.getAvailableSlots(
      visit.serviceId,
      date,
      visit.assignedStaffId || undefined,
    );
  }

  async reschedulePublicVisit(accessToken: string, scheduledTimeIso: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      include: {
        customer: { select: { name: true, phone: true } },
        service: {
          select: {
            id: true,
            name: true,
            expectedDuration: true,
            appointmentGranularityMins: true,
            bufferDuration: true,
            concurrentSlots: true,
            locationId: true,
            location: { select: { name: true, timezone: true } },
          },
        },
      },
    });
    if (!visit) {
      await this.assertNotLegacyVisitId(accessToken);
      throw new NotFoundException('Visit not found');
    }
    if (
      visit.currentState !== 'SCHEDULED' &&
      visit.currentState !== 'CREATED'
    ) {
      throw new BadRequestException(
        'Only upcoming scheduled appointments can be rescheduled online.',
      );
    }
    const nextDate = new Date(scheduledTimeIso);
    if (Number.isNaN(nextDate.getTime()) || nextDate <= new Date()) {
      throw new BadRequestException('Please choose a valid future time slot.');
    }

    if (visit.service) {
      // Capacity is checked by claimSlot, which ignores this visit's own
      // appointment; here only require a time the service actually offers.
      await this.assertOfferedSlot(
        visit.service,
        nextDate,
        visit.assignedStaffId,
        { requireAvailable: false },
      );
    }

    const durationMins = visit.service?.expectedDuration || 30;
    const nextEnd = new Date(nextDate.getTime() + durationMins * 60000);
    const existingMeta =
      typeof visit.metadata === 'object' && visit.metadata !== null
        ? (visit.metadata as Record<string, any>)
        : {};

    const performReschedule = async (tx: any) => {
      if (visit.service) {
        await claimSlot(tx, visit.service, nextDate, {
          end: nextEnd,
          excludeAppointmentId: visit.appointmentId || undefined,
          staffId: visit.assignedStaffId || undefined,
        });
      }

      const updatedVisit = await tx.visit.update({
        where: { id: visit.id },
        data: {
          scheduledTime: nextDate,
          displayId: await movedTicketNumber(
            tx,
            this.redis.client,
            visit,
            nextDate,
          ),
          metadata: {
            ...existingMeta,
            rescheduledByCustomerAt: new Date().toISOString(),
            rescheduleCount: Number(existingMeta.rescheduleCount || 0) + 1,
          },
        },
      });

      if (visit.appointmentId) {
        await tx.appointment
          .update({
            where: { id: visit.appointmentId },
            data: {
              scheduledStart: nextDate,
              scheduledEnd: nextEnd,
              status: 'RESCHEDULED',
              reminderStatus: null,
            },
          })
          .catch(() => null);
      }

      if (visit.queueId) {
        await tx.outboxEvent.create({
          data: {
            type: 'VISIT_UPDATED',
            payload: {
              visitId: updatedVisit.id,
              tenantId: updatedVisit.tenantId,
              queueId: visit.queueId,
              scheduledTime: nextDate.toISOString(),
            },
          },
        });
      }

      return updatedVisit;
    };

    if (typeof (this.prisma as any).$transaction === 'function') {
      await (this.prisma as any).$transaction(performReschedule);
    } else {
      await performReschedule(this.prisma);
    }

    this.events.emit(
      DomainEvents.AppointmentStatusChanged,
      new AppointmentStatusChangedEvent('RESCHEDULED', { visitId: visit.id }),
    );

    return {
      success: true,
      scheduledTime: nextDate.toISOString(),
    };
  }

  /**
   * Same gate as booking intake: the time must be a slot the service offers
   * on that local date (business hours, grid, block-offs, maxDaysInAdvance).
   * Fails closed when slot lookup is unavailable.
   */
  private async assertOfferedSlot(
    service: { id: string; location?: { timezone?: string | null } | null },
    when: Date,
    staffId: string | null | undefined,
    opts: { requireAvailable: boolean },
  ) {
    if (!this.serviceService) {
      throw new BadRequestException(
        'Online booking changes are unavailable right now.',
      );
    }
    const localDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: service.location?.timezone || 'UTC',
    }).format(when);
    const slots = await this.serviceService.getAvailableSlots(
      service.id,
      localDate,
      staffId || undefined,
    );
    const iso = when.toISOString();
    const ok = slots.some(
      (s) => s.time === iso && (!opts.requireAvailable || s.available),
    );
    if (!ok) {
      throw new BadRequestException(
        'That time is not available. Please pick another slot.',
      );
    }
  }

  /**
   * Customer heads-up that they are running late. Does not change the
   * visit state; the desk sees a badge from metadata.runningLate.
   */
  async markRunningLatePublic(accessToken: string, minutes: number) {
    if (!RUNNING_LATE_MINUTES.includes(minutes)) {
      throw new BadRequestException('Choose 5, 10, 15 or 30 minutes.');
    }
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      select: {
        id: true,
        tenantId: true,
        queueId: true,
        displayId: true,
        currentState: true,
        metadata: true,
        customer: { select: { name: true } },
      },
    });
    if (!visit) {
      await this.assertNotLegacyVisitId(accessToken);
      throw new NotFoundException('Visit not found');
    }
    if (!RUNNING_LATE_STATES.includes(visit.currentState)) {
      throw new BadRequestException('This visit can no longer be updated.');
    }
    const existingMeta =
      typeof visit.metadata === 'object' && visit.metadata !== null
        ? (visit.metadata as Record<string, any>)
        : {};
    const runningLate = { minutes, at: new Date().toISOString() };
    await this.prisma.visit.update({
      where: { id: visit.id },
      data: { metadata: { ...existingMeta, runningLate } },
    });
    if (visit.queueId) {
      await this.prisma.outboxEvent.create({
        data: {
          type: 'VISIT_UPDATED',
          payload: {
            visitId: visit.id,
            tenantId: visit.tenantId,
            queueId: visit.queueId,
            runningLate,
          },
        },
      });
    }
    // Also alert front desk / managers in real time via Team Chat
    if ((this.prisma as any).internalMessage?.create) {
      const custName = visit.customer?.name || 'Visitor';
      const createdMsg = await (this.prisma as any).internalMessage
        .create({
          data: {
            tenantId: visit.tenantId,
            senderId: null,
            senderName: custName,
            senderRole: 'CUSTOMER',
            channel: 'MANAGERS',
            visitId: visit.id,
            body: `Running ~${minutes} min late for ${visit.displayId || 'their booking'}.`,
            readByIds: [],
          },
        })
        .catch(() => null);
      if (createdMsg) {
        this.events.emit(
          DomainEvents.RealtimePeople,
          new RealtimePeopleEvent(
            visit.tenantId,
            { managers: true },
            'INTERNAL_MESSAGE',
            {
              ...createdMsg,
              visit: {
                id: visit.id,
                displayId: visit.displayId,
                customerName: custName,
                serviceName: null,
              },
            },
          ),
        );
      }
    }
    return { success: true, runningLate };
  }

  /**
   * Turns a waiting walk-in into a scheduled booking in one transaction.
   * The visit (and its accessToken) is kept, so pass links keep working.
   */
  async convertToBookingPublic(accessToken: string, scheduledTimeIso: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { accessToken },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            expectedDuration: true,
            appointmentGranularityMins: true,
            bufferDuration: true,
            concurrentSlots: true,
            locationId: true,
            allowAppointments: true,
            requireManualCheckIn: true,
            location: { select: { timezone: true } },
          },
        },
      },
    });
    if (!visit) {
      await this.assertNotLegacyVisitId(accessToken);
      throw new NotFoundException('Visit not found');
    }
    if (visit.currentState !== 'WAITING' || visit.scheduledTime) {
      throw new BadRequestException(
        'Only walk-ins still waiting in line can switch to a booking.',
      );
    }
    if (!visit.service || visit.service.allowAppointments === false) {
      throw new BadRequestException(
        'This service does not take bookings online.',
      );
    }
    const nextDate = new Date(scheduledTimeIso);
    if (Number.isNaN(nextDate.getTime()) || nextDate <= new Date()) {
      throw new BadRequestException('Please choose a valid future time slot.');
    }
    const service = visit.service;
    await this.assertOfferedSlot(service, nextDate, visit.assignedStaffId, {
      requireAvailable: true,
    });
    const durationMins = service.expectedDuration || 30;
    const nextEnd = new Date(nextDate.getTime() + durationMins * 60000);
    const nextState = service.requireManualCheckIn ? 'CREATED' : 'SCHEDULED';
    const existingMeta =
      typeof visit.metadata === 'object' && visit.metadata !== null
        ? (visit.metadata as Record<string, any>)
        : {};

    const performConvert = async (tx: any) => {
      await claimSlot(tx, service, nextDate, {
        end: nextEnd,
        staffId: visit.assignedStaffId || undefined,
      });
      const updated = await tx.visit.updateMany({
        // Re-check state inside the transaction: the desk may have called
        // this customer in the meantime.
        where: { id: visit.id, currentState: 'WAITING' },
        data: {
          scheduledTime: nextDate,
          displayId: await movedTicketNumber(
            tx,
            this.redis.client,
            visit,
            nextDate,
          ),
          currentState: nextState,
          waitingStart: null,
          // Rank like other appointments once the customer arrives.
          priority: 10,
          metadata: {
            ...existingMeta,
            convertedFromWalkInAt: new Date().toISOString(),
          },
        },
      });
      if (updated.count === 0) {
        throw new ConflictException(
          'Your turn has already started, so this can no longer be changed.',
        );
      }
      if (!visit.appointmentId && visit.locationId) {
        const appointment = await tx.appointment.create({
          data: {
            tenantId: visit.tenantId,
            customerId: visit.customerId,
            locationId: visit.locationId,
            serviceId: service.id,
            staffId: visit.assignedStaffId,
            scheduledStart: nextDate,
            scheduledEnd: nextEnd,
            status: 'SCHEDULED',
          },
        });
        await tx.visit.update({
          where: { id: visit.id },
          data: { appointmentId: appointment.id },
        });
      }
      if (visit.queueId) {
        await tx.outboxEvent.create({
          data: {
            type: 'VISIT_UPDATED',
            payload: {
              visitId: visit.id,
              tenantId: visit.tenantId,
              queueId: visit.queueId,
              currentState: nextState,
              scheduledTime: nextDate.toISOString(),
            },
          },
        });
      }
    };

    if (typeof (this.prisma as any).$transaction === 'function') {
      await (this.prisma as any).$transaction(performConvert);
    } else {
      await performConvert(this.prisma);
    }
    return {
      success: true,
      currentState: nextState,
      scheduledTime: nextDate.toISOString(),
    };
  }

  async recordPortalEvent(data: {
    tenantId: string;
    locationId?: string;
    serviceId?: string;
    sessionId: string;
    eventType: string;
    path?: string;
    source?: string;
    deviceType?: string;
    hasGeolocation?: boolean;
    metadata?: Record<string, unknown>;
  }) {
    if (!data.tenantId || !data.sessionId || !data.eventType) {
      return { ok: false };
    }
    try {
      await this.prisma.portalEvent.create({
        data: {
          tenantId: data.tenantId,
          locationId: data.locationId || null,
          serviceId: data.serviceId || null,
          sessionId: String(data.sessionId).slice(0, 128),
          eventType: String(data.eventType).slice(0, 64),
          path: data.path ? String(data.path).slice(0, 255) : null,
          source: data.source ? String(data.source).slice(0, 64) : null,
          deviceType: data.deviceType
            ? String(data.deviceType).slice(0, 32)
            : null,
          hasGeolocation: Boolean(data.hasGeolocation),
          metadata: (data.metadata ?? undefined) as any,
        },
      });
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }
}
