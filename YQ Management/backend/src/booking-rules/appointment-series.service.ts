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
import type { UpdateAppointmentDto } from '../appointment/dto/update-appointment.dto';
import { assertTenantOwns } from '../common/tenant-ownership';
import {
  expandRecurrence,
  RecurrenceFrequency,
  RecurrenceRule,
} from './recurrence';
import { slotHasCapacity } from './slot-availability';
import {
  scopeWhere,
  type BranchScopedUser,
} from '../membership/branch-scope.util';

export interface SeriesInput {
  serviceId: string;
  locationId: string;
  customerId: string;
  staffId?: string;
  firstStart: string;
  durationMins?: number;
  frequency: RecurrenceFrequency;
  interval?: number;
  weekdays?: number[];
  occurrences?: number;
  until?: string;
  notes?: string;
}

/** Looking at the dates needs no customer yet. */
export type SeriesDates = Omit<SeriesInput, 'customerId'> & {
  customerId?: string;
};

/** Appointment statuses that can still be cancelled as part of a series. */
const CANCELLABLE_STATUSES = [
  'SCHEDULED',
  'CONFIRMED',
  'RESCHEDULED',
  'PENDING_APPROVAL',
  'PENDING_VERIFICATION',
] as const;

const seriesSelect = {
  id: true,
  serviceId: true,
  locationId: true,
  staffId: true,
  customerId: true,
  frequency: true,
  interval: true,
  weekdays: true,
  occurrences: true,
  until: true,
  firstStart: true,
  durationMins: true,
  timezone: true,
  status: true,
  notes: true,
  createdAt: true,
} satisfies Prisma.AppointmentSeriesSelect;

@Injectable()
export class AppointmentSeriesService {
  private readonly logger = new Logger(AppointmentSeriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentService,
  ) {}

  /** Validates the request and expands it into concrete start/end times. */
  private async plan(tenantId: string, input: SeriesDates) {
    const [service, location] = await Promise.all([
      this.prisma.service.findFirst({
        where: { id: input.serviceId, tenantId },
        select: {
          id: true,
          name: true,
          expectedDuration: true,
          appointmentGranularityMins: true,
          bufferDuration: true,
          concurrentSlots: true,
        },
      }),
      this.prisma.location.findFirst({
        where: { id: input.locationId, tenantId },
        select: { id: true, timezone: true },
      }),
    ]);
    if (!service) throw new BadRequestException('Service not found');
    if (!location) throw new BadRequestException('Location not found');
    await assertTenantOwns(this.prisma, tenantId, {
      customerId: input.customerId,
      staffId: input.staffId,
    });

    if (input.frequency !== 'WEEKLY' && input.weekdays?.length) {
      throw new BadRequestException('weekdays can only be used with WEEKLY');
    }
    if (input.occurrences === undefined && !input.until) {
      throw new BadRequestException('Give either occurrences or until');
    }

    const firstStart = new Date(input.firstStart);
    if (Number.isNaN(firstStart.getTime())) {
      throw new BadRequestException('firstStart is not a valid date');
    }
    if (firstStart.getTime() < Date.now() - 5 * 60_000) {
      throw new BadRequestException('The first appointment is in the past');
    }
    const until = input.until ? new Date(input.until) : undefined;
    if (until && until.getTime() < firstStart.getTime()) {
      throw new BadRequestException('until is before the first appointment');
    }

    const durationMins =
      input.durationMins ??
      service.expectedDuration ??
      service.appointmentGranularityMins ??
      30;
    const rule: RecurrenceRule = {
      frequency: input.frequency,
      interval: input.interval ?? 1,
      weekdays: input.weekdays,
      count: input.occurrences,
      until,
    };

    let starts: Date[];
    try {
      starts = expandRecurrence(firstStart, location.timezone, rule);
    } catch (e) {
      if (e instanceof RangeError) throw new BadRequestException(e.message);
      throw e;
    }
    return {
      service,
      timezone: location.timezone,
      firstStart,
      until,
      durationMins,
      occurrences: starts.map((start, index) => ({
        index,
        start,
        end: new Date(start.getTime() + durationMins * 60_000),
      })),
    };
  }

  /** What a series would look like, and which dates look taken. Writes nothing. */
  async preview(tenantId: string, input: SeriesDates) {
    const plan = await this.plan(tenantId, input);
    const occurrences = [];
    for (const o of plan.occurrences) {
      const available = await slotHasCapacity(
        this.prisma,
        plan.service,
        o.start,
        o.end,
        { staffId: input.staffId },
      );
      occurrences.push({
        occurrenceIndex: o.index,
        scheduledStart: o.start,
        scheduledEnd: o.end,
        available,
      });
    }
    return {
      timezone: plan.timezone,
      total: occurrences.length,
      conflicts: occurrences.filter((o) => !o.available).length,
      occurrences,
    };
  }

  /**
   * Creates the series and one appointment per occurrence, each through the
   * normal AppointmentService.create (capacity + staff checks). An
   * occurrence that conflicts is skipped and reported; the rest are booked.
   * Only the first appointment sends a confirmation to the customer.
   */
  async create(tenantId: string, actorId: string | null, input: SeriesInput) {
    const plan = await this.plan(tenantId, input);

    const series = await this.prisma.appointmentSeries.create({
      data: {
        tenantId,
        serviceId: input.serviceId,
        locationId: input.locationId,
        staffId: input.staffId ?? null,
        customerId: input.customerId,
        frequency: input.frequency,
        interval: input.interval ?? 1,
        weekdays: input.weekdays ?? [],
        occurrences: input.occurrences ?? null,
        until: plan.until ?? null,
        firstStart: plan.firstStart,
        durationMins: plan.durationMins,
        timezone: plan.timezone,
        notes: input.notes?.trim() || null,
        createdBy: actorId,
      },
      select: { id: true },
    });

    let created = 0;
    for (const o of plan.occurrences) {
      try {
        const appt = await this.appointments.create(
          {
            tenantId,
            customerId: input.customerId,
            locationId: input.locationId,
            serviceId: input.serviceId,
            staffId: input.staffId,
            scheduledStart: o.start,
            scheduledEnd: o.end,
            bookingSource: VisitSource.RECEPTION,
            customerNotes: input.notes,
            formData: { seriesId: series.id, occurrenceIndex: o.index },
          },
          { suppressNotification: o.index > 0 },
        );
        await this.prisma.appointmentSeriesItem.create({
          data: {
            tenantId,
            seriesId: series.id,
            occurrenceIndex: o.index,
            scheduledStart: o.start,
            appointmentId: appt.id,
            status: 'CREATED',
          },
        });
        created++;
      } catch (e) {
        if (e instanceof ConflictException) {
          await this.prisma.appointmentSeriesItem.create({
            data: {
              tenantId,
              seriesId: series.id,
              occurrenceIndex: o.index,
              scheduledStart: o.start,
              status: 'SKIPPED_CONFLICT',
              skipReason: e.message,
            },
          });
          continue;
        }
        this.logger.error(
          `Series ${series.id} stopped at occurrence ${o.index}: ${(e as Error).message}`,
        );
        // Nothing was booked: do not leave an empty series behind.
        if (created === 0) {
          await this.prisma.appointmentSeries.deleteMany({
            where: { id: series.id, tenantId },
          });
        }
        throw e;
      }
    }

    if (created === 0) {
      await this.prisma.appointmentSeries.updateMany({
        where: { id: series.id, tenantId },
        data: { status: 'CANCELLED' },
      });
    }
    return this.get(tenantId, series.id);
  }

  async list(
    user: BranchScopedUser & { tenantId: string },
    status?: 'ACTIVE' | 'CANCELLED',
  ) {
    return this.prisma.appointmentSeries.findMany({
      where: scopeWhere(user, {
        tenantId: user.tenantId,
        ...(status ? { status } : {}),
      }),
      select: seriesSelect,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async get(tenantId: string, seriesId: string) {
    const series = await this.prisma.appointmentSeries.findFirst({
      where: { id: seriesId, tenantId },
      select: {
        ...seriesSelect,
        items: {
          select: {
            occurrenceIndex: true,
            scheduledStart: true,
            appointmentId: true,
            status: true,
            skipReason: true,
          },
          orderBy: { occurrenceIndex: 'asc' },
        },
      },
    });
    if (!series) throw new NotFoundException('Series not found');

    const ids = series.items
      .map((i) => i.appointmentId)
      .filter((id): id is string => Boolean(id));
    const appts = ids.length
      ? await this.prisma.appointment.findMany({
          where: { id: { in: ids }, tenantId },
          select: { id: true, status: true },
        })
      : [];
    const statusById = new Map(appts.map((a) => [a.id, a.status]));
    const { items, ...rest } = series;
    return {
      ...rest,
      booked: items.filter((i) => i.status === 'CREATED').length,
      skipped: items.filter((i) => i.status === 'SKIPPED_CONFLICT').length,
      items: items.map((i) => ({
        ...i,
        appointmentStatus: i.appointmentId
          ? (statusById.get(i.appointmentId) ?? null)
          : null,
      })),
    };
  }

  private async cancelAppointment(
    tenantId: string,
    appointmentId: string,
    reason?: string,
  ) {
    await this.appointments.update(appointmentId, tenantId, {
      status: 'CANCELLED',
      cancelReason: reason?.trim() || 'Cancelled as part of a recurring series',
    });
  }

  /** Closes the series once none of its appointments can still happen. */
  private async closeSeriesIfDone(tenantId: string, seriesId: string) {
    const items = await this.prisma.appointmentSeriesItem.findMany({
      where: { tenantId, seriesId, appointmentId: { not: null } },
      select: { appointmentId: true },
    });
    const open = await this.prisma.appointment.count({
      where: {
        tenantId,
        id: {
          in: items.map((i) => i.appointmentId).filter((x): x is string => !!x),
        },
        status: {
          notIn: ['CANCELLED', 'NO_SHOW', 'MISSED', 'REJECTED', 'COMPLETED'],
        },
        scheduledEnd: { gt: new Date() },
      },
    });
    if (open === 0) {
      await this.prisma.appointmentSeries.updateMany({
        where: { id: seriesId, tenantId },
        data: { status: 'CANCELLED' },
      });
    }
  }

  /** Cancels a single occurrence; the rest of the series is untouched. */
  async cancelOne(
    tenantId: string,
    seriesId: string,
    appointmentId: string,
    reason?: string,
  ) {
    const item = await this.prisma.appointmentSeriesItem.findFirst({
      where: { tenantId, seriesId, appointmentId },
      select: { appointmentId: true },
    });
    if (!item) throw new NotFoundException('Appointment is not in this series');

    const appt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, tenantId },
      select: { status: true },
    });
    if (!appt) throw new NotFoundException('Appointment not found');
    if (!(CANCELLABLE_STATUSES as readonly string[]).includes(appt.status)) {
      throw new ConflictException(
        `A ${appt.status.toLowerCase()} appointment cannot be cancelled`,
      );
    }
    await this.cancelAppointment(tenantId, appointmentId, reason);
    await this.closeSeriesIfDone(tenantId, seriesId);
    return { cancelled: [appointmentId] };
  }

  /**
   * Cancels every upcoming occurrence from a given appointment (or from
   * now) onwards. Occurrences already checked in, finished or cancelled
   * are left alone.
   */
  async cancelRest(
    tenantId: string,
    seriesId: string,
    opts: { fromAppointmentId?: string; reason?: string } = {},
  ) {
    const series = await this.prisma.appointmentSeries.findFirst({
      where: { id: seriesId, tenantId },
      select: { id: true },
    });
    if (!series) throw new NotFoundException('Series not found');

    let from = new Date();
    if (opts.fromAppointmentId) {
      const anchor = await this.prisma.appointmentSeriesItem.findFirst({
        where: { tenantId, seriesId, appointmentId: opts.fromAppointmentId },
        select: { scheduledStart: true },
      });
      if (!anchor) {
        throw new NotFoundException('Appointment is not in this series');
      }
      from = anchor.scheduledStart;
    }

    const items = await this.prisma.appointmentSeriesItem.findMany({
      where: {
        tenantId,
        seriesId,
        appointmentId: { not: null },
        scheduledStart: { gte: from },
      },
      select: { appointmentId: true },
      orderBy: { occurrenceIndex: 'asc' },
    });
    const appts = await this.prisma.appointment.findMany({
      where: {
        tenantId,
        id: { in: items.map((i) => i.appointmentId!) },
        status: { in: [...CANCELLABLE_STATUSES] },
      },
      select: { id: true },
      orderBy: { scheduledStart: 'asc' },
    });

    const cancelled: string[] = [];
    const failed: { appointmentId: string; error: string }[] = [];
    for (const a of appts) {
      try {
        await this.cancelAppointment(tenantId, a.id, opts.reason);
        cancelled.push(a.id);
      } catch (e) {
        failed.push({ appointmentId: a.id, error: (e as Error).message });
      }
    }
    await this.closeSeriesIfDone(tenantId, seriesId);
    return { cancelled, failed };
  }
}
