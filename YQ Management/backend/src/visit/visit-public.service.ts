import {
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommunicationService } from '../communication/communication.service';
import { CommunicationEvent } from '../communication/events/communication-events.enum';
import { calculateAdvancedEWT } from '../utils/ewt.util';
import { getPhoneVariants } from '../common/phone.util';

/** What a customer can do with their own ticket link: look it up, track it, cancel it, rate it. */
@Injectable()
export class VisitPublicService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => CommunicationService))
    private readonly communicationService: CommunicationService,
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
        tenant: { select: { name: true } },
      },
    });
  }

  async findOnePublic(accessToken: string) {
    const visit = await this.prisma.visit.findFirst({
      where: {
        OR: [{ accessToken }, { id: accessToken }],
      },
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
        customer: { select: { name: true } },
        service: {
          select: {
            name: true,
            expectedDuration: true,
            requireManualCheckIn: true,
            basePrice: true,
            priceCurrency: true,
            enableCatalog: true,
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
        location: { select: { name: true, address: true } },
        bookingPayments: {
          select: {
            id: true,
            status: true,
            amount: true,
            currency: true,
            method: true,
            proofUrl: true,
            description: true,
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
        scheduledTime: true,
        language: true,
        tenant: {
          select: {
            id: true,
            name: true,
            whatsappConnected: true,
            paymentAccount: {
              select: { connectedAccountId: true, chargesEnabled: true },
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
            formData: true,
            selectedItems: true,
            templateStep: {
              select: {
                type: true,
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
                notifyCustomerOnActivation: true,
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
    if (!visit)
      throw new NotFoundException(
        `Visit with accessToken ${accessToken} not found`,
      );

    let position = 0;
    let ewt = 0;

    if (
      visit.currentState === 'WAITING' ||
      visit.currentState === 'CHECKED_IN'
    ) {
      const waitingAhead = await this.prisma.visit.count({
        where: {
          queueId: visit.queueId,
          currentState: { in: ['WAITING', 'CHECKED_IN'] },
          createdAt: { lt: visit.createdAt },
        },
      });
      position = waitingAhead + 1;

      ewt = await calculateAdvancedEWT(
        this.prisma,
        visit.queueId,
        visit.serviceId,
        waitingAhead,
        visit.service?.expectedDuration,
      );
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
              orderItems,
            }
          : undefined,
      };
    });

    return {
      token: {
        ...visit,
        visitSteps: mappedSteps,
        status: visit.currentState,
        customerName: visit.customer?.name,
        scheduledFor: visit.scheduledTime,
        checkedIn: visit.currentState !== 'SCHEDULED',
        cancelReason: visit.cancelReason,
        cancelledBy: visit.cancelledBy,
        metadata: visit.metadata,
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
        waitingStart: true,
        createdAt: true,
        completedAt: true,
        serviceStart: true,
        scheduledTime: true,
        appointmentId: true,
        accompanyingGuests: true,
        customer: { select: { name: true } },
        service: {
          select: {
            id: true,
            name: true,
            expectedDuration: true,
            emaExpectedDuration: true,
            basePrice: true,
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
        location: { select: { name: true, address: true } },
        tenant: { select: { name: true, taxConfig: true } },
        queue: { select: { status: true } },
        bookingPayments: {
          select: {
            id: true,
            status: true,
            amount: true,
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
      visits.map(async (visit) => {
        let position = 0;
        let ewt = 0;

        if (
          visit.currentState === 'WAITING' ||
          visit.currentState === 'CHECKED_IN'
        ) {
          const waitingAhead = await this.prisma.visit.count({
            where: {
              queueId: visit.queueId,
              currentState: { in: ['WAITING', 'CHECKED_IN'] },
              createdAt: { lt: visit.createdAt },
            },
          });
          position = waitingAhead + 1;
          ewt = await calculateAdvancedEWT(
            this.prisma,
            visit.queueId,
            visit.service?.id || null,
            waitingAhead,
            visit.service?.expectedDuration,
          );
        }

        return {
          ...visit,
          position,
          estimatedWaitTime: ewt,
          isScheduled: !!visit.scheduledTime,
        };
      }),
    );
  }

  async cancelPublicVisit(accessToken: string, reason?: string) {
    const visit = await this.prisma.visit.findFirst({
      where: {
        OR: [{ accessToken }, { id: accessToken }],
      },
      include: {
        queue: { include: { location: true } },
        customer: true,
        tenant: true,
      },
    });

    if (!visit) throw new NotFoundException('Visit not found');

    if (
      visit.currentState === 'COMPLETED' ||
      visit.currentState === 'CANCELLED' ||
      visit.currentState === 'MISSED'
    ) {
      throw new BadRequestException(
        `Visit is already ${visit.currentState.toLowerCase()}`,
      );
    }

    const hasPayment = await this.prisma.bookingPayment.findFirst({
      where: { visitId: visit.id, status: 'SUCCEEDED' },
    });
    if (hasPayment) {
      const tenantEmail = visit.tenant.supportEmail || 'the business directly';
      throw new BadRequestException(
        `This ticket has an active payment. Please contact ${tenantEmail} for assistance with cancellations and refunds.`,
      );
    }

    const existingMeta =
      typeof visit.metadata === 'object' && visit.metadata !== null
        ? (visit.metadata as Record<string, any>)
        : {};

    const formattedReason = reason?.trim() || 'Cancelled by customer';

    const updated = await this.prisma.visit.update({
      where: { id: visit.id },
      data: {
        currentState: 'CANCELLED',
        completedAt: new Date(),
        cancelledBy: 'CUSTOMER',
        cancelReason: formattedReason,
        metadata: {
          ...existingMeta,
          cancellation: {
            reason: formattedReason,
            category: 'CUSTOMER_REQUEST',
            cancelledAt: new Date().toISOString(),
            cancelledBy: 'CUSTOMER',
          },
        },
      },
      include: { customer: true, queue: true, service: true, tenant: true },
    });

    if (visit.appointmentId) {
      await this.prisma.appointment
        .update({
          where: { id: visit.appointmentId },
          data: { status: 'CANCELLED' },
        })
        .catch((e) =>
          console.error(
            'Failed to sync appointment status on cancelPublicVisit',
            e,
          ),
        );
    }

    await this.prisma.outboxEvent.create({
      data: {
        type: 'VISIT_CANCELLED',
        payload: {
          visitId: updated.id,
          queueId: updated.queueId,
          tenantId: updated.tenantId,
          cancelledBy: 'CUSTOMER',
          cancelReason: formattedReason,
          reasonCategory: 'CUSTOMER_REQUEST',
        },
      },
    });

    await this.communicationService.publish(
      CommunicationEvent.QUEUE_CANCELLED,
      {
        tenantId: updated.tenantId,
        visitId: updated.id,
        oldState: visit.currentState,
        newState: 'CANCELLED',
        customerPhone: updated.customer?.phone,
        customerName: updated.customer?.name,
        queueName: updated.queue?.name || updated.service?.name,
        cancelReason: formattedReason,
      },
    );

    return { success: true, visit: updated };
  }

  /**
   * Customer-submitted CSAT rating (public, validated by accessToken).
   * One-time only — silently ignores if already rated.
   * Looks up the visit by its unique accessToken UUID.
   */
  async rateVisit(accessToken: string, rating: number, feedbackText?: string) {
    const visit = await this.prisma.visit.findFirst({
      where: {
        OR: [{ accessToken }, { id: accessToken }],
      },
      select: { id: true, rating: true, currentState: true },
    });

    if (!visit) throw new NotFoundException('Visit not found or invalid token');
    // Only allow rating completed visits; ignore if already rated
    if (visit.rating !== null) return { success: true, alreadyRated: true };
    if (visit.currentState !== 'COMPLETED') {
      return { success: false, message: 'Visit is not yet completed' };
    }

    const clampedRating = Math.min(5, Math.max(1, Math.round(rating)));
    await this.prisma.visit.update({
      where: { id: visit.id },
      data: {
        rating: clampedRating,
        feedbackText: feedbackText?.trim() || null,
      },
    });

    return { success: true, rating: clampedRating };
  }
}
