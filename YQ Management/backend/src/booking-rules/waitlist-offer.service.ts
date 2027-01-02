import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import { PrismaService } from '../prisma/prisma.service';
import {
  scopeWhere,
  type BranchScopedUser,
} from '../membership/branch-scope.util';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import { slotHasCapacity } from './slot-availability';
import {
  computeOfferExpiry,
  FreedSlot,
  selectBestWaitlistEntry,
} from './waitlist-matching';

export interface FreedSlotInput extends FreedSlot {
  tenantId: string;
  /** The cancelled appointment this slot came from. Makes offering idempotent. */
  sourceAppointmentId?: string | null;
}

export const offerSelect = {
  id: true,
  entryId: true,
  sourceAppointmentId: true,
  serviceId: true,
  locationId: true,
  staffId: true,
  slotStart: true,
  slotEnd: true,
  status: true,
  expiresAt: true,
  resultingAppointmentId: true,
  notifiedAt: true,
  respondedAt: true,
  createdAt: true,
} satisfies Prisma.WaitlistOfferSelect;

export type OfferView = Prisma.WaitlistOfferGetPayload<{
  select: typeof offerSelect;
}>;

const MAX_CANDIDATE_ATTEMPTS = 5;

/**
 * Finds the best waiting customer for a freed slot and records an offer
 * with an expiry. Never books anything: accepting is a separate step
 * (WaitlistService.acceptOffer) that goes through the normal booking path.
 */
@Injectable()
export class WaitlistOfferService {
  private readonly logger = new Logger(WaitlistOfferService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly orchestrator?: NotificationOrchestratorService,
  ) {}

  async offerFreedSlot(
    slot: FreedSlotInput,
    now: Date = new Date(),
  ): Promise<OfferView | null> {
    const expiresAt = computeOfferExpiry(now, slot.start);
    if (!expiresAt) return null;

    const service = await this.prisma.service.findFirst({
      where: { id: slot.serviceId, tenantId: slot.tenantId },
      select: {
        id: true,
        name: true,
        expectedDuration: true,
        appointmentGranularityMins: true,
        bufferDuration: true,
        concurrentSlots: true,
      },
    });
    if (!service) return null;

    // The slot may already have been taken by someone else.
    const free = await slotHasCapacity(
      this.prisma,
      service,
      slot.start,
      slot.end,
      {
        staffId: slot.staffId,
        excludeAppointmentId: slot.sourceAppointmentId ?? undefined,
      },
    );
    if (!free) return null;

    const [entries, previous] = await Promise.all([
      this.prisma.waitlistEntry.findMany({
        where: {
          tenantId: slot.tenantId,
          status: 'WAITING',
          serviceId: slot.serviceId,
          locationId: slot.locationId,
        },
        orderBy: { createdAt: 'asc' },
        take: 200,
      }),
      slot.sourceAppointmentId
        ? this.prisma.waitlistOffer.findMany({
            where: { sourceAppointmentId: slot.sourceAppointmentId },
            select: { entryId: true },
          })
        : Promise.resolve([] as { entryId: string }[]),
    ]);
    if (!entries.length) return null;

    const customers = await this.prisma.customer.findMany({
      where: {
        tenantId: slot.tenantId,
        id: { in: [...new Set(entries.map((e) => e.customerId))] },
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        isBlocked: true,
      },
    });
    const byId = new Map(customers.map((c) => [c.id, c]));
    // A customer that no longer exists in this business cannot be offered.
    const candidates = entries
      .filter((e) => byId.has(e.customerId))
      .map((e) => ({
        ...e,
        customerBlocked: byId.get(e.customerId)!.isBlocked,
      }));

    const tried = new Set(previous.map((p) => p.entryId));
    for (let attempt = 0; attempt < MAX_CANDIDATE_ATTEMPTS; attempt++) {
      const best = selectBestWaitlistEntry(slot, candidates, {
        now,
        alreadyOfferedEntryIds: tried,
      });
      if (!best) return null;
      tried.add(best.id);

      let offer: OfferView | null = null;
      let taken = false;
      try {
        offer = await this.prisma.$transaction(async (tx) => {
          // A cancellation and the regular check can both see the free time:
          // one place is offered to one person at a time.
          const place =
            slot.sourceAppointmentId ??
            `${slot.serviceId}:${slot.staffId ?? ''}:${slot.start.toISOString()}`;
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`waitlist:${place}`}))`;
          const open = await tx.waitlistOffer.count({
            where: {
              tenantId: slot.tenantId,
              ...(slot.sourceAppointmentId
                ? {
                    status: { in: ['PENDING', 'ACCEPTED'] },
                    sourceAppointmentId: slot.sourceAppointmentId,
                  }
                : {
                    status: 'PENDING',
                    serviceId: slot.serviceId,
                    staffId: slot.staffId ?? null,
                    slotStart: slot.start,
                  }),
            },
          });
          if (open > 0) {
            taken = true;
            return null;
          }
          const claimed = await tx.waitlistEntry.updateMany({
            where: { id: best.id, tenantId: slot.tenantId, status: 'WAITING' },
            data: { status: 'OFFERED' },
          });
          if (claimed.count !== 1) return null;
          return tx.waitlistOffer.create({
            data: {
              tenantId: slot.tenantId,
              entryId: best.id,
              sourceAppointmentId: slot.sourceAppointmentId ?? null,
              serviceId: slot.serviceId,
              locationId: slot.locationId,
              staffId: slot.staffId ?? null,
              slotStart: slot.start,
              slotEnd: slot.end,
              expiresAt,
            },
            select: offerSelect,
          });
        });
      } catch (e) {
        // The same entry was offered this slot by a concurrent request.
        if ((e as { code?: string })?.code === 'P2002') continue;
        throw e;
      }
      if (taken) return null;
      if (!offer) continue;

      const customer = byId.get(best.customerId)!;
      void this.notify(slot.tenantId, offer, service.name, customer).catch(
        (err: Error) =>
          this.logger.error(
            `Waitlist offer ${offer.id} notification failed: ${err.message}`,
          ),
      );
      return offer;
    }
    return null;
  }

  private async notify(
    tenantId: string,
    offer: OfferView,
    serviceName: string,
    customer: {
      name: string;
      phone: string | null;
      email: string | null;
    },
  ): Promise<void> {
    if (!this.orchestrator) return;
    if (!customer.phone && !customer.email) return;

    const location = await this.prisma.location.findFirst({
      where: { id: offer.locationId, tenantId },
      select: { name: true, address: true, timezone: true },
    });
    const tz = location?.timezone || 'UTC';
    const when = formatInTimeZone(offer.slotStart, tz, "EEE d MMM 'at' HH:mm");
    const until = formatInTimeZone(offer.expiresAt, tz, 'HH:mm');

    await this.orchestrator.dispatch(
      tenantId,
      'WAITLIST_OFFER',
      {
        id: offer.id,
        customerName: customer.name,
        customerPhone: customer.phone ?? undefined,
        customerEmail: customer.email ?? undefined,
        serviceId: offer.serviceId,
        serviceName,
        locationId: offer.locationId,
        locationName: location?.name,
        locationAddress: location?.address ?? undefined,
        scheduledTime: offer.slotStart,
      },
      {
        title: `A ${serviceName} slot has opened up`,
        message: `Hello ${customer.name}, a ${serviceName} slot has opened up on ${when}. Please contact us by ${until} to take it, otherwise it will be offered to someone else.`,
      },
    );
    await this.prisma.waitlistOffer.updateMany({
      where: { id: offer.id, tenantId },
      data: { notifiedAt: new Date() },
    });
  }

  async list(
    tenantId: string,
    filter: { status?: OfferView['status']; entryId?: string } = {},
    /** Only the branches this person works at. */
    viewer?: BranchScopedUser,
  ) {
    const where = {
      tenantId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.entryId ? { entryId: filter.entryId } : {}),
    };
    return this.prisma.waitlistOffer.findMany({
      where: viewer ? scopeWhere(viewer, where) : where,
      select: offerSelect,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  /** Closes a pending offer, puts the customer back in the queue, and re-offers the slot. */
  private async closeOffer(
    tenantId: string,
    offerId: string,
    to: 'DECLINED' | 'EXPIRED',
    now: Date,
  ): Promise<boolean> {
    const offer = await this.prisma.waitlistOffer.findFirst({
      where: { id: offerId, tenantId },
      select: { ...offerSelect, tenantId: true },
    });
    if (!offer) throw new NotFoundException('Offer not found');

    const closed = await this.prisma.waitlistOffer.updateMany({
      where: { id: offerId, tenantId, status: 'PENDING' },
      data: { status: to, respondedAt: now },
    });
    if (closed.count !== 1) return false;

    await this.prisma.waitlistEntry.updateMany({
      where: { id: offer.entryId, tenantId, status: 'OFFERED' },
      data: { status: 'WAITING' },
    });

    // Pass the slot on to the next person in line.
    const cancelled = offer.sourceAppointmentId
      ? await this.prisma.appointment.findFirst({
          where: { id: offer.sourceAppointmentId, tenantId },
          select: { customerId: true },
        })
      : null;
    await this.offerFreedSlot(
      {
        tenantId,
        sourceAppointmentId: offer.sourceAppointmentId,
        serviceId: offer.serviceId,
        locationId: offer.locationId,
        staffId: offer.staffId,
        start: offer.slotStart,
        end: offer.slotEnd,
        cancelledCustomerId: cancelled?.customerId,
      },
      now,
    );
    return true;
  }

  /** The customer said no (recorded by staff). */
  async decline(tenantId: string, offerId: string, now = new Date()) {
    const ok = await this.closeOffer(tenantId, offerId, 'DECLINED', now);
    if (!ok) throw new ConflictException('This offer is no longer open');
  }

  /** Cancels any open offers when an entry is withdrawn. */
  async cancelOffersForEntry(tenantId: string, entryId: string) {
    await this.prisma.waitlistOffer.updateMany({
      where: { tenantId, entryId, status: 'PENDING' },
      data: { status: 'CANCELLED', respondedAt: new Date() },
    });
  }

  /** Expires overdue offers and passes each slot on. Returns how many expired. */
  async expireDue(now: Date = new Date()): Promise<number> {
    const due = await this.prisma.waitlistOffer.findMany({
      where: { status: 'PENDING', expiresAt: { lte: now } },
      select: { id: true, tenantId: true },
      take: 100,
    });
    let expired = 0;
    for (const o of due) {
      try {
        if (await this.closeOffer(o.tenantId, o.id, 'EXPIRED', now)) expired++;
      } catch (e) {
        this.logger.error(
          `Failed to expire offer ${o.id}: ${(e as Error).message}`,
        );
      }
    }
    // A waiting entry whose window is over can never match again.
    await this.prisma.waitlistEntry.updateMany({
      where: { status: 'WAITING', windowEnd: { lt: now } },
      data: { status: 'EXPIRED' },
    });
    return expired;
  }
}
