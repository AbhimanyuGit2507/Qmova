import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, VisitSource } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AppointmentService } from '../appointment/appointment.service';
import type { CreateAppointmentDto } from '../appointment/dto/create-appointment.dto';
import { assertTenantOwns } from '../common/tenant-ownership';
import { WaitlistOfferService } from './waitlist-offer.service';

const entrySelect = {
  id: true,
  serviceId: true,
  locationId: true,
  staffId: true,
  customerId: true,
  windowStart: true,
  windowEnd: true,
  status: true,
  notes: true,
  bookedAppointmentId: true,
  createdAt: true,
} satisfies Prisma.WaitlistEntrySelect;

export interface CreateEntryInput {
  serviceId: string;
  locationId: string;
  customerId: string;
  staffId?: string;
  windowStart?: string;
  windowEnd?: string;
  notes?: string;
}

@Injectable()
export class WaitlistService {
  private readonly logger = new Logger(WaitlistService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentService,
    private readonly offers: WaitlistOfferService,
  ) {}

  async createEntry(
    tenantId: string,
    actorId: string | null,
    input: CreateEntryInput,
  ) {
    const windowStart = input.windowStart ? new Date(input.windowStart) : null;
    const windowEnd = input.windowEnd ? new Date(input.windowEnd) : null;
    if (windowStart && windowEnd && windowEnd <= windowStart) {
      throw new BadRequestException('windowEnd must be after windowStart');
    }
    if (windowEnd && windowEnd.getTime() <= Date.now()) {
      throw new BadRequestException('The preferred window is already over');
    }
    await assertTenantOwns(this.prisma, tenantId, {
      customerId: input.customerId,
      locationId: input.locationId,
      serviceId: input.serviceId,
      staffId: input.staffId,
    });

    const duplicate = await this.prisma.waitlistEntry.findFirst({
      where: {
        tenantId,
        customerId: input.customerId,
        serviceId: input.serviceId,
        locationId: input.locationId,
        status: { in: ['WAITING', 'OFFERED'] },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException(
        'This customer is already on the waitlist for this service and location',
      );
    }

    return this.prisma.waitlistEntry.create({
      data: {
        tenantId,
        serviceId: input.serviceId,
        locationId: input.locationId,
        customerId: input.customerId,
        staffId: input.staffId ?? null,
        windowStart,
        windowEnd,
        notes: input.notes?.trim() || null,
        createdBy: actorId,
      },
      select: entrySelect,
    });
  }

  list(
    tenantId: string,
    filter: {
      status?: 'WAITING' | 'OFFERED' | 'BOOKED' | 'CANCELLED' | 'EXPIRED';
      serviceId?: string;
      locationId?: string;
    } = {},
  ) {
    return this.prisma.waitlistEntry.findMany({
      where: {
        tenantId,
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.serviceId ? { serviceId: filter.serviceId } : {}),
        ...(filter.locationId ? { locationId: filter.locationId } : {}),
      },
      select: entrySelect,
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
  }

  /** Withdraws a customer from the waitlist and cancels any open offer. */
  async cancelEntry(tenantId: string, entryId: string) {
    const { count } = await this.prisma.waitlistEntry.updateMany({
      where: { id: entryId, tenantId, status: { in: ['WAITING', 'OFFERED'] } },
      data: { status: 'CANCELLED' },
    });
    if (count !== 1) {
      const exists = await this.prisma.waitlistEntry.findFirst({
        where: { id: entryId, tenantId },
        select: { id: true },
      });
      if (!exists) throw new NotFoundException('Waitlist entry not found');
      throw new ConflictException('This waitlist entry is already closed');
    }
    await this.offers.cancelOffersForEntry(tenantId, entryId);
  }

  listOffers(
    tenantId: string,
    filter: {
      status?: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED';
      entryId?: string;
    } = {},
  ) {
    return this.offers.list(tenantId, filter);
  }

  declineOffer(tenantId: string, offerId: string) {
    return this.offers.decline(tenantId, offerId);
  }

  /**
   * Staff confirm that the customer wants the offered slot. The booking goes
   * through the normal AppointmentService.create, so capacity and staff
   * double-booking are checked again at this moment.
   */
  async acceptOffer(tenantId: string, offerId: string) {
    const offer = await this.prisma.waitlistOffer.findFirst({
      where: { id: offerId, tenantId },
      select: {
        id: true,
        entryId: true,
        status: true,
        expiresAt: true,
        serviceId: true,
        locationId: true,
        staffId: true,
        slotStart: true,
        slotEnd: true,
        entry: { select: { customerId: true } },
      },
    });
    if (!offer) throw new NotFoundException('Offer not found');

    const now = new Date();
    if (offer.status !== 'PENDING') {
      throw new ConflictException('This offer is no longer open');
    }
    if (offer.expiresAt.getTime() <= now.getTime()) {
      throw new ConflictException('This offer has expired');
    }

    // Claim the offer first so two people accepting at once cannot both book.
    const claimed = await this.prisma.waitlistOffer.updateMany({
      where: {
        id: offerId,
        tenantId,
        status: 'PENDING',
        expiresAt: { gt: now },
      },
      data: { status: 'ACCEPTED', respondedAt: now },
    });
    if (claimed.count !== 1) {
      throw new ConflictException('This offer is no longer open');
    }

    let appointmentId: string;
    try {
      const appointment = await this.appointments.create({
        tenantId,
        customerId: offer.entry.customerId,
        locationId: offer.locationId,
        serviceId: offer.serviceId,
        staffId: offer.staffId ?? undefined,
        scheduledStart: offer.slotStart,
        scheduledEnd: offer.slotEnd,
        bookingSource: VisitSource.RECEPTION,
        customerNotes: 'Booked from the waitlist',
      });
      appointmentId = appointment.id;
    } catch (e) {
      // The slot was taken (or the booking failed): reopen the entry.
      await this.prisma.waitlistOffer.updateMany({
        where: { id: offerId, tenantId },
        data: { status: 'CANCELLED' },
      });
      await this.prisma.waitlistEntry.updateMany({
        where: { id: offer.entryId, tenantId, status: 'OFFERED' },
        data: { status: 'WAITING' },
      });
      this.logger.warn(
        `Waitlist offer ${offerId} could not be booked: ${(e as Error).message}`,
      );
      throw e;
    }

    await this.prisma.waitlistOffer.updateMany({
      where: { id: offerId, tenantId },
      data: { resultingAppointmentId: appointmentId },
    });
    await this.prisma.waitlistEntry.updateMany({
      where: { id: offer.entryId, tenantId },
      data: { status: 'BOOKED', bookedAppointmentId: appointmentId },
    });
    return { offerId, appointmentId };
  }
}
