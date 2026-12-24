import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { RedisService } from '../redis/redis.service';
import { VisitStepService } from '../visit-step/visit-step.service';
import { movedTicketNumber, ticketNumber } from '../visit/display-id';
import { companions } from '../visit/party';

/** Visit states in which the customer has not arrived yet. */
export const UPCOMING_VISIT = [
  'CREATED' as const,
  'SCHEDULED' as const,
  'PENDING_PAYMENT' as const,
];

type Tx = Prisma.TransactionClient;

type Booking = {
  id: string;
  tenantId: string;
  customerId: string | null;
  locationId: string;
  serviceId: string;
  staffId: string | null;
  resourceId: string | null;
  scheduledStart: Date;
  customerNotes: string | null;
  accompanyingGuests: number | null;
  formData?: unknown;
};

/**
 * The visit behind a booking the team makes. It carries the ticket number and
 * the customer's own page, exactly as for a booking the customer makes online.
 */
@Injectable()
export class BookingVisitService {
  constructor(
    private readonly redis: RedisService,
    private readonly steps: VisitStepService,
  ) {}

  /**
   * False when the service has no line at this branch: the booking then stays
   * on the schedule only. "quiet" is for a series, where the first one tells.
   */
  async open(
    tx: Tx,
    booking: Booking,
    opts: { queueId?: string; quiet?: boolean } = {},
  ): Promise<boolean> {
    if (!booking.customerId) return false;
    const line = await this.line(tx, booking, opts.queueId);
    if (!line) return false;
    const customer = await tx.customer.findUnique({
      where: { id: booking.customerId },
      select: { name: true, phone: true },
    });
    const { age, gender } = (booking.formData ?? {}) as Record<string, any>;
    const visit = await tx.visit.create({
      data: {
        tenantId: booking.tenantId,
        customerId: booking.customerId,
        appointmentId: booking.id,
        locationId: booking.locationId,
        queueId: line.id,
        serviceId: booking.serviceId,
        assignedStaffId: booking.staffId,
        assignedResourceId: booking.resourceId,
        currentState: 'SCHEDULED',
        scheduledTime: booking.scheduledStart,
        priority: 10,
        source: 'APPOINTMENT',
        accompanyingGuests: companions(booking.accompanyingGuests),
        notes: booking.customerNotes,
        metadata: {
          customerName: customer?.name,
          phone: customer?.phone,
          ...(age ? { age } : {}),
          ...(gender ? { gender } : {}),
        },
      },
    });
    await this.steps.instantiateStepsForVisit(
      visit.tenantId,
      visit.id,
      visit.serviceId,
      { accompanyingGuests: visit.accompanyingGuests },
      tx,
    );
    const displayId = await ticketNumber(tx, this.redis.client, {
      tenantId: visit.tenantId,
      locationId: visit.locationId,
      timezone: line.location?.timezone,
      config: line.tokenDisplayConfig,
      day: visit.scheduledTime,
    });
    await tx.visit.update({ where: { id: visit.id }, data: { displayId } });
    await tx.outboxEvent.create({
      data: {
        type: 'VISIT_CREATED',
        payload: {
          visitId: visit.id,
          queueId: line.id,
          tenantId: visit.tenantId,
          displayId,
          quiet: opts.quiet,
        },
      },
    });
    return true;
  }

  /**
   * The booking changed before the customer came: so does the visit. Only what
   * changed, as the team may have noted or assigned more on the visit itself.
   */
  async follow(tx: Tx, before: Booking, booking: Booking): Promise<void> {
    const changed = (key: keyof Booking) =>
      String(before[key]) !== String(booking[key]);
    const data: Prisma.VisitUncheckedUpdateInput = {};
    if (changed('scheduledStart')) data.scheduledTime = booking.scheduledStart;
    if (changed('staffId')) data.assignedStaffId = booking.staffId;
    if (changed('resourceId')) data.assignedResourceId = booking.resourceId;
    if (changed('customerNotes')) data.notes = booking.customerNotes;
    if (changed('customerId') && booking.customerId)
      data.customerId = booking.customerId;
    if (changed('accompanyingGuests'))
      data.accompanyingGuests = companions(booking.accompanyingGuests);
    if (changed('serviceId') || changed('locationId')) {
      data.serviceId = booking.serviceId;
      data.locationId = booking.locationId;
      data.queueId = (await this.line(tx, booking))?.id ?? null;
    }
    if (!Object.keys(data).length) return;

    const visit = await tx.visit.findFirst({
      where: {
        appointmentId: booking.id,
        currentState: { in: UPCOMING_VISIT },
      },
      select: {
        id: true,
        tenantId: true,
        locationId: true,
        queueId: true,
        scheduledTime: true,
        createdAt: true,
      },
    });
    if (!visit) return;
    const displayId = await movedTicketNumber(
      tx,
      this.redis.client,
      visit,
      booking.scheduledStart,
    );
    if (displayId) data.displayId = displayId;
    await tx.visit.update({ where: { id: visit.id }, data });
    if (!changed('serviceId')) return;
    await tx.visitStep.deleteMany({ where: { visitId: visit.id } });
    await this.steps.instantiateStepsForVisit(
      booking.tenantId,
      visit.id,
      booking.serviceId,
      { accompanyingGuests: companions(booking.accompanyingGuests) },
      tx,
    );
  }

  /** The chosen line, else an open one, else any: the visit may be weeks away. */
  private async line(
    tx: Tx,
    booking: Pick<Booking, 'tenantId' | 'locationId' | 'serviceId'>,
    chosen?: string,
  ) {
    const lines = await tx.queue.findMany({
      where: {
        tenantId: booking.tenantId,
        locationId: booking.locationId,
        services: { some: { id: booking.serviceId } },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        status: true,
        tokenDisplayConfig: true,
        location: { select: { timezone: true } },
      },
    });
    return (
      lines.find((l) => l.id === chosen) ??
      lines.find((l) => l.status === 'ACTIVE') ??
      lines[0]
    );
  }
}
