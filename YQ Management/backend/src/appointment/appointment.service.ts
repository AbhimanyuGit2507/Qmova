import {
  ForbiddenException,
  Inject,
  Injectable,
  forwardRef,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { assertTenantOwns } from '../common/tenant-ownership';
import {
  APPOINTMENT_STATUSES_FREEING_SLOT,
  claimSlot,
} from '../booking/slot-capacity';
import { datesIn } from '../service/service-hours';
import { findOrCreatePerson } from '../customer/same-person';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { RedisService } from '../redis/redis.service';
import { RealtimeBus } from '../events/realtime.bus';
import { VisitSource } from '@prisma/client';
import { BOOKING_TX } from '../common/tx-options';
import { SubscriptionService } from '../subscription/subscription.service';
import { BookingVisitService, UPCOMING_VISIT } from './booking-visit.service';
import {
  assertLocationAllowed,
  type BranchScopedUser,
  scopeWhere,
} from '../membership/branch-scope.util';
import {
  AppointmentClosedEvent,
  AppointmentCreatedEvent,
  AppointmentDeletedEvent,
  AppointmentStatusChangedEvent,
  AppointmentUpdatedEvent,
  DomainEvents,
} from '../events/domain-events';

/** Bookings that are going ahead. */
const goingAhead = (status: string) =>
  ['SCHEDULED', 'CONFIRMED'].includes(status);

/** The longest stretch a calendar asks for at once: a month with its edges. */
const LONGEST_VIEW_DAYS = 62;

function assertEndsAfterStart(start: Date | string, end: Date | string) {
  if (new Date(end).getTime() <= new Date(start).getTime())
    throw new BadRequestException('The end time must be after the start time.');
}

/** An online booking is not on the schedule until it is paid for. */
const NOT_AWAITING_PAYMENT = {
  NOT: {
    status: 'PENDING_VERIFICATION' as const,
    visits: { some: { currentState: 'PENDING_PAYMENT' as const } },
  },
};

@Injectable()
export class AppointmentService {
  private readonly logger = new Logger(AppointmentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly realtime: RealtimeBus,
    private readonly events: EventEmitter2,
    private readonly bookingVisits: BookingVisitService,
    @Inject(forwardRef(() => SubscriptionService))
    private readonly subscriptions: SubscriptionService,
  ) {}

  async create(
    createAppointmentDto: CreateAppointmentDto,
    opts: { suppressNotification?: boolean } = {},
  ) {
    const scheduledStart = new Date(createAppointmentDto.scheduledStart);
    const scheduledEnd = new Date(createAppointmentDto.scheduledEnd);

    assertEndsAfterStart(scheduledStart, scheduledEnd);

    // Basic Availability Engine Check (Prevent double booking for same staff at same time)
    if (createAppointmentDto.staffId) {
      const conflict = await this.prisma.appointment.findFirst({
        where: {
          staffId: createAppointmentDto.staffId,
          status: { notIn: [...APPOINTMENT_STATUSES_FREEING_SLOT] },
          OR: [
            {
              scheduledStart: { lt: scheduledEnd },
              scheduledEnd: { gt: scheduledStart },
            },
          ],
        },
      });
      if (conflict) {
        throw new ConflictException(
          'The selected staff member is already booked for this time slot.',
        );
      }
    }

    const tenantId = createAppointmentDto.tenantId!;

    let customerId = createAppointmentDto.customerId;
    if (
      !customerId &&
      (createAppointmentDto.phone ||
        createAppointmentDto.email ||
        createAppointmentDto.customerName)
    ) {
      const customer = await findOrCreatePerson(this.prisma, tenantId, {
        name: createAppointmentDto.customerName,
        phone: createAppointmentDto.phone,
        email: createAppointmentDto.email,
      });
      customerId = customer.id;
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { appointmentApprovalMode: true },
    });

    const status =
      tenant?.appointmentApprovalMode === 'MANUAL'
        ? 'PENDING_APPROVAL'
        : 'SCHEDULED';

    const {
      customerName: _customerName,
      phone: _phone,
      email: _email,
      queueId,
      notes,
      ...appointmentData
    } = createAppointmentDto;

    let normalizedBookingSource: VisitSource = VisitSource.APPOINTMENT;
    if (appointmentData.bookingSource) {
      if ((appointmentData.bookingSource as string) === 'RECEPTION_MANUAL') {
        normalizedBookingSource = VisitSource.RECEPTION;
      } else {
        normalizedBookingSource = appointmentData.bookingSource;
      }
    }

    await assertTenantOwns(this.prisma, tenantId, {
      customerId: customerId || appointmentData.customerId,
      locationId: appointmentData.locationId,
      serviceId: appointmentData.serviceId,
      staffId: appointmentData.staffId,
      resourceId: appointmentData.resourceId,
    });

    const finalStatus = appointmentData.status || status;
    const forCustomer = goingAhead(finalStatus) && !!customerId;
    if (forCustomer) {
      const branch = await this.prisma.location.findFirst({
        where: { id: appointmentData.locationId, tenantId },
        select: { timezone: true },
      });
      await this.subscriptions.checkTickets(
        tenantId,
        branch?.timezone,
        scheduledStart,
      );
    }

    let hasVisit = false;
    const appointment = await this.prisma.$transaction(async (tx) => {
      // Staff "blocked time" is a deliberate override; real bookings must fit.
      const service = await tx.service.findUnique({
        where: { id: appointmentData.serviceId },
      });
      if (service && appointmentData.status !== 'BLOCKED') {
        await claimSlot(tx, service, scheduledStart, {
          end: scheduledEnd,
          locationId: appointmentData.locationId,
          staffId: appointmentData.staffId,
        });
      }
      const created = await tx.appointment.create({
        data: {
          ...appointmentData,
          tenantId,
          customerId: customerId || appointmentData.customerId || null,
          customerNotes: appointmentData.customerNotes || notes || null,
          bookingSource: normalizedBookingSource,
          status: finalStatus,
          scheduledStart,
          scheduledEnd,
        },
        include: {
          customer: true,
          service: true,
          staff: true,
          location: true,
        },
      });
      hasVisit =
        forCustomer &&
        (await this.bookingVisits.open(tx, created, {
          queueId,
          quiet: opts.suppressNotification,
        }));
      return created;
    }, BOOKING_TX);
    if (hasVisit) this.wakeOutbox();

    this.realtime.broadcastTenantUpdate(
      appointment.tenantId,
      'APPOINTMENT_CREATED',
      {
        appointmentId: appointment.id,
        locationId: appointment.locationId,
        serviceName: appointment.service?.name,
        scheduledStart: appointment.scheduledStart,
        // The later dates of a series: calendars redraw, nobody is told again.
        quiet: !!opts.suppressNotification,
      },
    );

    // Google Calendar sync and the message for a booking without a visit are
    // listeners; they are fire-and-forget and can never fail or delay the
    // booking. A visit announces itself through the outbox.
    this.events.emit(
      DomainEvents.AppointmentCreated,
      new AppointmentCreatedEvent(
        appointment.tenantId,
        appointment.id,
        appointment.locationId,
        appointment,
        hasVisit || !!opts.suppressNotification,
      ),
    );

    return appointment;
  }

  /**
   * The visit of a booking, made now if it has none: one from before bookings
   * had visits, or taken without a customer or a line.
   */
  async visitFor(
    booking: NonNullable<Awaited<ReturnType<AppointmentService['findOne']>>>,
  ) {
    const find = () =>
      this.prisma.visit.findFirst({ where: { appointmentId: booking.id } });
    const visit = await find();
    if (visit) return visit;
    const opened = await this.prisma.$transaction(async (tx) => {
      const customerId =
        booking.customerId ??
        (
          await tx.customer.create({
            data: { tenantId: booking.tenantId, name: 'Walk-in / Guest' },
          })
        ).id;
      if (!booking.customerId)
        await tx.appointment.update({
          where: { id: booking.id },
          data: { customerId },
        });
      return this.bookingVisits.open(
        tx,
        { ...booking, customerId },
        { quiet: true },
      );
    }, BOOKING_TX);
    if (!opened)
      throw new BadRequestException(
        `${booking.service?.name ?? 'This service'} has no line at this branch. Add one under Settings, Lines.`,
      );
    return (await find())!;
  }

  private wakeOutbox() {
    this.redisService.client
      .publish('outbox_events', 'WAKE_UP')
      .catch(() => undefined);
  }

  async findAll(
    userTokenPayload: any,
    status?: string,
    locationId?: string,
    staffId?: string,
  ) {
    const where: any = { tenantId: userTokenPayload.tenantId };

    if (locationId) {
      where.locationId = locationId;
    }

    if (userTokenPayload.role === 'STAFF' || userTokenPayload.isDeskToken) {
      if (
        userTokenPayload.allowedLocationIds &&
        userTokenPayload.allowedLocationIds.length > 0
      ) {
        where.locationId = { in: userTokenPayload.allowedLocationIds };
      }
      if (
        userTokenPayload.allowedServiceIds &&
        userTokenPayload.allowedServiceIds.length > 0
      ) {
        where.serviceId = { in: userTokenPayload.allowedServiceIds };
      }
      const targetStaffId = staffId || userTokenPayload.staffId;
      if (targetStaffId) {
        where.staffId = targetStaffId;
      }
    } else if (userTokenPayload.role === 'MANAGER') {
      const user = await this.prisma.user.findUnique({
        where: { id: userTokenPayload.userId },
      });
      if (
        user &&
        user.allowedLocationIds &&
        user.allowedLocationIds.length > 0
      ) {
        where.locationId = { in: user.allowedLocationIds };
      }

      if (user && user.allowedServiceIds && user.allowedServiceIds.length > 0) {
        where.serviceId = { in: user.allowedServiceIds };
      }
      if (staffId) {
        where.staffId = staffId;
      }
    } else if (staffId) {
      where.staffId = staffId;
    }

    if (status) {
      where.status = status;
    }
    // Branch scope (Membership-aware): never read outside the caller's branches.
    Object.assign(where, scopeWhere(userTokenPayload, where));
    Object.assign(where, NOT_AWAITING_PAYMENT);
    return this.prisma.appointment.findMany({
      where,
      include: {
        customer: true,
        service: true,
        location: true,
        staff: true,
        visits: {
          select: { id: true, scheduledTime: true, currentState: true },
        },
      },
      orderBy: {
        scheduledStart: 'asc',
      },
    });
  }

  async findOne(id: string, tenantId: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, tenantId },
      include: {
        customer: true,
        service: true,
        location: true,
        staff: true,
      },
    });

    if (!appointment) {
      throw new NotFoundException(`Appointment with ID ${id} not found`);
    }

    return appointment;
  }

  async update(
    id: string,
    tenantId: string,
    updateAppointmentDto: UpdateAppointmentDto,
    /** inChat: the customer did it in a chat and was answered there. */
    opts: { inChat?: boolean } = {},
  ) {
    const existing = await this.findOne(id, tenantId);

    // If updating time or staff, check for conflicts
    const staffId =
      updateAppointmentDto.staffId !== undefined
        ? updateAppointmentDto.staffId
        : existing.staffId;
    const scheduledStart =
      updateAppointmentDto.scheduledStart || existing.scheduledStart;
    const scheduledEnd =
      updateAppointmentDto.scheduledEnd || existing.scheduledEnd;
    const status = updateAppointmentDto.status || existing.status;

    if (
      updateAppointmentDto.scheduledStart ||
      updateAppointmentDto.scheduledEnd
    )
      assertEndsAfterStart(scheduledStart, scheduledEnd);

    const freesSlot = (s: string) =>
      (APPOINTMENT_STATUSES_FREEING_SLOT as readonly string[]).includes(s);
    if (staffId && !freesSlot(status)) {
      const conflict = await this.prisma.appointment.findFirst({
        where: {
          id: { not: id },
          staffId: staffId,
          status: { notIn: [...APPOINTMENT_STATUSES_FREEING_SLOT] },
          OR: [
            {
              scheduledStart: { lt: scheduledEnd },
              scheduledEnd: { gt: scheduledStart },
            },
          ],
        },
      });
      if (conflict) {
        throw new ConflictException(
          'The selected staff member is already booked for this time slot.',
        );
      }
    }

    // Only real columns, and never the owning business. The drawer sends
    // "notes" (stored as customerNotes, as on create) and, when cancelling,
    // a reason and refund flag, which are kept in formData.cancellation.
    const {
      tenantId: _ignoredTenant,
      customerName: _n,
      phone: _p,
      email: _e,
      refundApplicable,
      queueId: _q,
      cancelReason,
      notes,
      ...changes
    } = updateAppointmentDto as typeof updateAppointmentDto & {
      [key: string]: any;
    };
    if (notes !== undefined) changes.customerNotes = notes;
    if (
      cancelReason ||
      refundApplicable !== undefined ||
      (changes.status && ['CANCELLED', 'NO_SHOW'].includes(changes.status))
    ) {
      const form =
        existing.formData && typeof existing.formData === 'object'
          ? (existing.formData as Record<string, any>)
          : {};
      changes.formData = {
        ...form,
        ...(changes.formData && typeof changes.formData === 'object'
          ? changes.formData
          : {}),
        cancellation: {
          status: changes.status ?? existing.status,
          reason: cancelReason || notes || null,
          refundApplicable: refundApplicable ?? null,
          at: new Date().toISOString(),
        },
      };
    }
    await assertTenantOwns(this.prisma, tenantId, {
      customerId: changes.customerId,
      locationId: changes.locationId,
      serviceId: changes.serviceId,
      staffId: changes.staffId,
      resourceId: changes.resourceId,
    });

    const moved =
      (changes.scheduledStart &&
        new Date(changes.scheduledStart).getTime() !==
          existing.scheduledStart.getTime()) ||
      (changes.scheduledEnd &&
        new Date(changes.scheduledEnd).getTime() !==
          existing.scheduledEnd.getTime()) ||
      (changes.serviceId && changes.serviceId !== existing.serviceId);
    const finalStatus = changes.status ?? existing.status;

    let hasVisit = false;
    const updated = await this.prisma.$transaction(async (tx) => {
      // Rescheduling must fit the new slot, like a new booking would.
      if (
        moved &&
        !['CANCELLED', 'NO_SHOW', 'REJECTED', 'BLOCKED'].includes(finalStatus)
      ) {
        const service = await tx.service.findUnique({
          where: { id: changes.serviceId ?? existing.serviceId },
        });
        if (service) {
          await claimSlot(
            tx,
            service,
            new Date(changes.scheduledStart ?? existing.scheduledStart),
            {
              end: new Date(changes.scheduledEnd ?? existing.scheduledEnd),
              excludeAppointmentId: id,
              locationId: existing.locationId,
              staffId,
            },
          );
        }
      }
      const saved = await tx.appointment.update({
        where: { id },
        data: changes,
        include: { customer: true, tenant: true, location: true },
      });
      if (existing.status === 'PENDING_APPROVAL' && goingAhead(finalStatus))
        hasVisit = await this.bookingVisits.open(tx, saved);
      // The linked visit holds the slot and the ticket: it moves along.
      else await this.bookingVisits.follow(tx, existing, saved);
      return saved;
    }, BOOKING_TX);
    if (hasVisit) this.wakeOutbox();

    // The booking messages listener tells the customer.
    const notify = (
      change: AppointmentStatusChangedEvent['change'],
      reason?: string,
      refundApplicable?: boolean,
    ) => {
      if (!updated.customer || opts.inChat) return;
      this.events.emit(
        DomainEvents.AppointmentStatusChanged,
        new AppointmentStatusChangedEvent(
          change,
          { appointmentId: updated.id },
          reason,
          refundApplicable,
        ),
      );
    };
    if (
      existing.status === 'PENDING_APPROVAL' &&
      updated.status === 'REJECTED'
    ) {
      notify('REJECTED', updateAppointmentDto.notes);
    } else if (
      existing.status === 'PENDING_APPROVAL' &&
      goingAhead(updated.status)
    ) {
      // A visit confirms itself.
      if (!hasVisit) notify('APPROVED');
    } else if (
      moved &&
      !['CANCELLED', 'NO_SHOW', 'REJECTED', 'BLOCKED'].includes(updated.status)
    ) {
      notify('RESCHEDULED');
    } else if (
      existing.status !== 'CANCELLED' &&
      updated.status === 'CANCELLED'
    ) {
      const isCustomerCancelled =
        (updateAppointmentDto as any).cancelledBy === 'CUSTOMER' ||
        existing.customerNotes?.toLowerCase().includes('customer cancelled');
      const defaultReason = isCustomerCancelled
        ? 'Cancelled by customer'
        : 'Cancelled by staff';
      const reason =
        (updateAppointmentDto as any).cancelReason ||
        updateAppointmentDto.notes ||
        defaultReason;
      notify(
        'CANCELLED',
        reason,
        !!(updateAppointmentDto as any).refundApplicable,
      );

      await this.prisma.visit
        .updateMany({
          where: {
            appointmentId: id,
            currentState: { notIn: ['COMPLETED', 'CANCELLED', 'NO_SHOW'] },
          },
          data: {
            currentState: 'CANCELLED',
            completedAt: new Date(),
            cancelReason: reason,
          },
        })
        .catch((e) => console.error('Failed to cascade cancel visit', e));
    } else if (existing.status !== 'NO_SHOW' && updated.status === 'NO_SHOW') {
      const noShowReason =
        (updateAppointmentDto as any).cancelReason ||
        'Customer did not show up (No-Show)';
      const activeVisits = await this.prisma.visit
        .findMany({
          where: {
            appointmentId: id,
            currentState: { notIn: ['COMPLETED', 'CANCELLED', 'NO_SHOW'] },
          },
          select: { id: true, queueId: true, tenantId: true },
        })
        .catch(() => []);

      await this.prisma.visit
        .updateMany({
          where: {
            appointmentId: id,
            currentState: { notIn: ['COMPLETED', 'CANCELLED', 'NO_SHOW'] },
          },
          data: {
            currentState: 'NO_SHOW',
            completedAt: new Date(),
            cancelReason: noShowReason,
          },
        })
        .catch((e) => console.error('Failed to cascade no-show visit', e));

      for (const v of activeVisits) {
        await this.prisma.outboxEvent
          .create({
            data: {
              type: 'VISIT_MISSED',
              payload: {
                visitId: v.id,
                queueId: v.queueId,
                tenantId: v.tenantId,
                reason: noShowReason,
              },
            },
          })
          .catch(() => null);
      }
    }

    // Cancellation / no-show fee and waitlist offer are a listener
    // (booking-rules); it never fails the update.
    if (
      existing.status !== updated.status &&
      (updated.status === 'CANCELLED' || updated.status === 'NO_SHOW')
    ) {
      this.events.emit(
        DomainEvents.AppointmentClosed,
        new AppointmentClosedEvent(updated, existing.status),
      );
    }

    this.realtime.broadcastTenantUpdate(tenantId, 'APPOINTMENT_UPDATED', {
      appointmentId: id,
      locationId: updated.locationId,
    });

    // The calendar listener decides between push and removal from the final status.
    this.events.emit(
      DomainEvents.AppointmentUpdated,
      new AppointmentUpdatedEvent(
        updated.tenantId,
        updated.id,
        updated.locationId,
      ),
    );

    return updated;
  }

  /** Time the desk blocked on the calendar. A booking is refused. */
  async removeBlockedTime(
    id: string,
    user: BranchScopedUser & { tenantId: string },
  ) {
    const blocked = await this.findOne(id, user.tenantId);
    assertLocationAllowed(user, blocked.locationId);
    if (blocked.status !== 'BLOCKED')
      throw new ForbiddenException('This is a booking, not blocked time.');
    return this.remove(id, user.tenantId);
  }

  async remove(id: string, tenantId: string) {
    const appointment = await this.findOne(id, tenantId);

    await this.prisma.visit.updateMany({
      where: { appointmentId: id, currentState: { in: UPCOMING_VISIT } },
      data: {
        currentState: 'CANCELLED',
        completedAt: new Date(),
        cancelReason: 'Appointment deleted',
      },
    });

    const deleted = await this.prisma.appointment.delete({
      where: { id },
    });

    this.realtime.broadcastTenantUpdate(tenantId, 'APPOINTMENT_UPDATED', {
      appointmentId: id,
      locationId: appointment.locationId,
    });

    this.events.emit(
      DomainEvents.AppointmentDeleted,
      new AppointmentDeletedEvent(
        tenantId,
        id,
        appointment.locationId,
        appointment.googleEventId,
        appointment.googleEventCalendarId,
      ),
    );

    return deleted;
  }

  /**
   * Everything the calendar draws for a day, a week or a month: bookings,
   * visits, blocked times, and the people and spaces that get a column. Only
   * for the branches and services the person looking may see.
   */
  async getScheduleView(
    user: BranchScopedUser & { tenantId: string },
    date: string,
    start?: string,
    end?: string,
    locationId?: string,
  ) {
    const dayStart = start
      ? new Date(start)
      : new Date(`${date}T00:00:00.000Z`);
    const dayEnd = end ? new Date(end) : new Date(`${date}T23:59:59.999Z`);
    const days = (dayEnd.getTime() - dayStart.getTime()) / 86_400_000;
    if (!(days >= 0 && days <= LONGEST_VIEW_DAYS))
      throw new BadRequestException('Choose a shorter range of dates.');

    const { tenantId } = user;
    const branch = scopeWhere(user, {
      tenantId,
      ...(locationId ? { locationId } : {}),
    });
    const limited = ['STAFF', 'MANAGER'].includes(user.role ?? '')
      ? user.allowedServiceIds
      : undefined;
    const seen = {
      ...branch,
      ...(limited?.length ? { serviceId: { in: limited } } : {}),
    };
    // Someone, or a space, without a branch belongs to all of them.
    const here = {
      tenantId,
      ...(branch.locationId
        ? { OR: [{ locationId: branch.locationId }, { locationId: null }] }
        : {}),
    };

    // Fetch all appointments for the day
    const appointments = await this.prisma.appointment.findMany({
      where: {
        ...seen,
        scheduledStart: { gte: dayStart, lte: dayEnd },
        ...NOT_AWAITING_PAYMENT,
      },
      include: {
        customer: true,
        service: true,
        location: true,
        staff: true,
        visits: {
          select: { id: true, scheduledTime: true, currentState: true },
        },
      },
      orderBy: { scheduledStart: 'asc' },
    });

    // Fetch all visits for the day (walkins + scheduled appointments)
    const visits = await this.prisma.visit.findMany({
      where: {
        ...seen,
        currentState: { notIn: ['NO_SHOW', 'CANCELLED', 'PENDING_PAYMENT'] },
        OR: [
          { scheduledTime: { gte: dayStart, lte: dayEnd } },
          { scheduledTime: null, createdAt: { gte: dayStart, lte: dayEnd } },
          { checkInTime: { gte: dayStart, lte: dayEnd } },
          { actualArrival: { gte: dayStart, lte: dayEnd } },
          { serviceStart: { gte: dayStart, lte: dayEnd } },
        ],
      },
      include: { customer: true, service: true, staff: true },
      orderBy: { createdAt: 'asc' },
    });

    // Fetch services to get duration and operating hours data
    const services = await this.prisma.service.findMany({
      where: {
        tenantId,
        isArchived: false,
        name: { not: 'Archived Services' },
      },
      include: {
        location: true,
        queues: { select: { id: true, name: true, status: true } },
      },
    });

    // Fetch block-offs (scheduled breaks and downtime) for the day
    const blockOffs = await this.prisma.blockOff.findMany({
      where: {
        ...branch,
        startTime: { lte: dayEnd },
        endTime: { gte: dayStart },
      },
    });

    const [staff, resources] = await Promise.all([
      this.prisma.staff.findMany({
        where: { ...here, status: 'ACTIVE' },
        select: {
          id: true,
          name: true,
          title: true,
          color: true,
          locationId: true,
          services: { select: { id: true } },
          weeklySchedule: true,
          exceptionDates: true,
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.resource.findMany({
        where: here,
        select: { id: true, name: true, type: true, locationId: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    // Build per-service gap and idle analysis
    const serviceStats = services.map((svc) => {
      const svcAppointments = appointments
        .filter((a) => a.serviceId === svc.id)
        .sort(
          (a, b) =>
            new Date(a.scheduledStart).getTime() -
            new Date(b.scheduledStart).getTime(),
        );

      const gaps: Array<{ start: string; end: string; durationMins: number }> =
        [];

      for (let i = 0; i < svcAppointments.length - 1; i++) {
        const gapStart = new Date(svcAppointments[i].scheduledEnd).getTime();
        const gapEnd = new Date(
          svcAppointments[i + 1].scheduledStart,
        ).getTime();
        const durationMins = Math.round((gapEnd - gapStart) / 60000);
        if (durationMins >= 10) {
          gaps.push({
            start: new Date(gapStart).toISOString(),
            end: new Date(gapEnd).toISOString(),
            durationMins,
          });
        }
      }

      const effectiveDurationMins =
        svc.avgActualDurationMins !== null &&
        svc.avgActualDurationMins !== undefined
          ? svc.avgActualDurationMins
          : svc.expectedDuration;

      return {
        serviceId: svc.id,
        effectiveDurationMins,
        gaps,
      };
    });

    return {
      date,
      appointments,
      visits,
      services,
      serviceStats,
      blockOffs,
      // The calendar needs the days someone is away, not why.
      staff: staff.map(({ exceptionDates, ...person }) => ({
        ...person,
        exceptionDates: datesIn(exceptionDates),
      })),
      resources,
    };
  }

  /**
   * Called when a visit is completed. Updates the rolling avg actual duration
   * for the service (rolling over the last 30 completed visits).
   */
  async updateAvgActualDuration(
    serviceId: string,
    tenantId: string,
  ): Promise<void> {
    try {
      const recentCompleted = await this.prisma.visit.findMany({
        where: {
          serviceId,
          tenantId,
          currentState: 'COMPLETED',
          serviceStart: { not: null },
          completedAt: { not: null },
        },
        select: { serviceStart: true, completedAt: true },
        orderBy: { completedAt: 'desc' },
        take: 30,
      });

      if (recentCompleted.length < 5) return; // Not enough data

      const totalMs = recentCompleted.reduce((sum, v) => {
        const dur = v.completedAt!.getTime() - v.serviceStart!.getTime();
        return sum + Math.max(0, dur);
      }, 0);

      const avgMins = Math.round(totalMs / recentCompleted.length / 60000);
      if (avgMins <= 0) return;

      const service = await this.prisma.service.findUnique({
        where: { id: serviceId },
        select: { emaExpectedDuration: true, expectedDuration: true },
      });
      const currentEma =
        service?.emaExpectedDuration || service?.expectedDuration || avgMins;

      const latestVisit = recentCompleted[0];
      const latestDuration =
        (latestVisit.completedAt!.getTime() -
          latestVisit.serviceStart!.getTime()) /
        60000;

      // ML Exponential Moving Average (alpha = 0.2 for ~10 periods)
      const alpha = 0.2;
      const newEma = latestDuration * alpha + currentEma * (1 - alpha);

      await this.prisma.service.update({
        where: { id: serviceId },
        data: { avgActualDurationMins: avgMins, emaExpectedDuration: newEma },
      });
    } catch (e) {
      console.error(
        `Failed to update duration stats for service ${serviceId}: ${e.message}`,
      );
    }
  }
}
