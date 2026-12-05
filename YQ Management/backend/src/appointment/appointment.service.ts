import {
  Injectable,
  NotFoundException,
  ConflictException,
  Inject,
  forwardRef,
  Optional,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { assertTenantOwns } from '../common/tenant-ownership';
import { claimSlot } from '../booking/slot-capacity';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { RedisService } from '../redis/redis.service';
import { AppointmentLifecycleBus } from './appointment-lifecycle.bus';
import { QueueGateway } from '../queue/queue.gateway';
import { NotificationOrchestratorService } from '../notifications/notification-orchestrator.service';
import { VisitSource } from '@prisma/client';
import { BookingRulesHooksService } from '../booking-rules/booking-rules-hooks.service';
import { scopeWhere } from '../membership/branch-scope.util';

@Injectable()
export class AppointmentService {
  private readonly logger = new Logger(AppointmentService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WhatsappService))
    private readonly whatsappService: WhatsappService,
    private readonly redisService: RedisService,
    @Inject(forwardRef(() => QueueGateway))
    private readonly queueGateway: QueueGateway,
    @Optional()
    private readonly notificationOrchestrator?: NotificationOrchestratorService,
    @Optional()
    private readonly bookingRules?: BookingRulesHooksService,
    @Optional()
    private readonly lifecycle?: AppointmentLifecycleBus,
  ) {}

  async create(
    createAppointmentDto: CreateAppointmentDto,
    opts: { suppressNotification?: boolean } = {},
  ) {
    const scheduledStart = new Date(createAppointmentDto.scheduledStart);
    const scheduledEnd = new Date(createAppointmentDto.scheduledEnd);

    // Basic Availability Engine Check (Prevent double booking for same staff at same time)
    if (createAppointmentDto.staffId) {
      const conflict = await this.prisma.appointment.findFirst({
        where: {
          staffId: createAppointmentDto.staffId,
          status: { notIn: ['CANCELLED', 'NO_SHOW', 'MISSED'] },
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
      let existingCustomer: any = null;
      if (createAppointmentDto.phone) {
        existingCustomer = await this.prisma.customer.findFirst({
          where: { tenantId, phone: createAppointmentDto.phone },
        });
      } else if (createAppointmentDto.email) {
        existingCustomer = await this.prisma.customer.findFirst({
          where: { tenantId, email: createAppointmentDto.email },
        });
      }

      if (existingCustomer) {
        customerId = existingCustomer.id;
      } else if (createAppointmentDto.customerName) {
        const newCustomer = await this.prisma.customer.create({
          data: {
            tenantId,
            name: createAppointmentDto.customerName,
            phone: createAppointmentDto.phone || null,
            email: createAppointmentDto.email || null,
          },
        });
        customerId = newCustomer.id;
      }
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
      queueId: _queueId,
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

    const appointment = await this.prisma.$transaction(async (tx) => {
      // Staff "blocked time" is a deliberate override; real bookings must fit.
      const service = await tx.service.findUnique({
        where: { id: appointmentData.serviceId },
      });
      if (service && appointmentData.status !== 'BLOCKED') {
        await claimSlot(tx, service, scheduledStart, {
          end: scheduledEnd,
          locationId: appointmentData.locationId,
        });
      }
      return tx.appointment.create({
        data: {
          ...appointmentData,
          tenantId,
          customerId: customerId || appointmentData.customerId || null,
          customerNotes: appointmentData.customerNotes || notes || null,
          bookingSource: normalizedBookingSource,
          status: appointmentData.status || status,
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
    });

    this.queueGateway.broadcastTenantUpdate(
      appointment.tenantId,
      'APPOINTMENT_CREATED',
      {
        appointment,
      },
    );

    // Integrations (e.g. Google Calendar) react via the lifecycle bus; it is
    // fire-and-forget and can never fail or delay the booking.
    this.lifecycle?.emit({
      type: 'created',
      tenantId: appointment.tenantId,
      appointmentId: appointment.id,
      locationId: appointment.locationId,
    });

    // Dispatch 3-layer notification (Push, Email with .ics, WhatsApp)
    if (this.notificationOrchestrator && !opts.suppressNotification) {
      this.notificationOrchestrator
        .dispatch(
          appointment.tenantId,
          'APPOINTMENT_BOOKED',
          {
            id: appointment.id,
            displayId: appointment.id.slice(0, 8).toUpperCase(),
            customerName: appointment.customer?.name || 'Valued Patient',
            customerPhone: appointment.customer?.phone || undefined,
            customerEmail: appointment.customer?.email || undefined,
            serviceName: appointment.service?.name,
            staffName: appointment.staff?.name,
            locationName: appointment.location?.name,
            locationAddress: (appointment.location as any)?.address,
            scheduledTime: appointment.scheduledStart,
          },
          {
            title: `Appointment Confirmed: ${appointment.service?.name}`,
            message: `Your appointment is confirmed for ${new Date(appointment.scheduledStart).toLocaleString()}`,
          },
        )
        .catch((err) => {
          this.logger.error(
            `Failed to dispatch appointment notification: ${err.message}`,
          );
        });
    }

    return appointment;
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
    return this.prisma.appointment.findMany({
      where,
      include: {
        customer: true,
        service: true,
        location: true,
        staff: true,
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

    if (staffId && !['CANCELLED', 'NO_SHOW', 'MISSED'].includes(status)) {
      const conflict = await this.prisma.appointment.findFirst({
        where: {
          id: { not: id },
          staffId: staffId,
          status: { notIn: ['CANCELLED', 'NO_SHOW', 'MISSED'] },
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
            },
          );
        }
      }
      return tx.appointment.update({
        where: { id },
        data: changes,
        include: { customer: true, tenant: true, location: true },
      });
    });

    // Notify customer on status change
    if (
      existing.status === 'PENDING_APPROVAL' &&
      updated.status === 'REJECTED'
    ) {
      const reason = updateAppointmentDto.notes || 'No reason provided';
      const formattedDate = new Intl.DateTimeFormat('en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(updated.scheduledStart));
      if (updated.customer) {
        const message = `Hello ${updated.customer.name}, unfortunately your appointment requested for ${formattedDate} has been declined. Reason: ${reason}. Please contact us if you have any questions.`;
        if (updated.customer.phone) {
          await this.whatsappService
            .sendToTenant(updated.tenantId, updated.customer.phone, message)
            .catch((e) =>
              console.error('Failed to send rejection whatsapp', e),
            );
        }
      }
    } else if (
      existing.status === 'PENDING_APPROVAL' &&
      updated.status === 'SCHEDULED'
    ) {
      const formattedDate = new Intl.DateTimeFormat('en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(updated.scheduledStart));
      if (updated.customer) {
        const message = `Hello ${updated.customer.name}, your appointment requested for ${formattedDate} has been accepted and is now scheduled. See you soon!`;
        if (updated.customer.phone) {
          await this.whatsappService
            .sendToTenant(updated.tenantId, updated.customer.phone, message)
            .catch((e) => console.error('Failed to send approval whatsapp', e));
        }
      }
    } else if (
      existing.status !== 'CHECKED_IN' &&
      updated.status === 'CHECKED_IN'
    ) {
      if (updated.customer) {
        const locationName = updated.location?.name
          ? ` at ${updated.location.name}`
          : '';
        const message = `Hello ${updated.customer.name}, you have been successfully checked in${locationName}. We will be with you shortly.`;
        if (updated.customer.phone) {
          await this.whatsappService
            .sendToTenant(updated.tenantId, updated.customer.phone, message)
            .catch((e) => console.error('Failed to send checkin whatsapp', e));
        }
      }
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
      const formattedDate = new Intl.DateTimeFormat('en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(updated.scheduledStart));
      if (updated.customer) {
        const refundNote = (updateAppointmentDto as any).refundApplicable
          ? ' A refund is being processed.'
          : '';
        const message = `Hello ${updated.customer.name}, your appointment scheduled for ${formattedDate} has been cancelled. Reason: ${reason}.${refundNote} Please contact us if you have any questions.`;
        if (updated.customer.phone) {
          await this.whatsappService
            .sendToTenant(updated.tenantId, updated.customer.phone, message)
            .catch((e) =>
              console.error('Failed to send cancellation whatsapp', e),
            );
        }
      }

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
      await this.prisma.visit
        .updateMany({
          where: {
            appointmentId: id,
            currentState: { notIn: ['COMPLETED', 'CANCELLED', 'NO_SHOW'] },
          },
          data: {
            currentState: 'NO_SHOW',
            completedAt: new Date(),
            cancelReason: 'Customer did not show up (No-Show)',
          },
        })
        .catch((e) => console.error('Failed to cascade no-show visit', e));
    }

    // Record any cancellation / no-show fee (PENDING, never charged) and offer
    // the freed slot to the waitlist. Never fails the update.
    if (
      this.bookingRules &&
      existing.status !== updated.status &&
      (updated.status === 'CANCELLED' || updated.status === 'NO_SHOW')
    ) {
      await this.bookingRules
        .onAppointmentClosed(updated, { previousStatus: existing.status })
        .catch((e) =>
          this.logger.error(`Booking rules hook failed: ${e.message}`),
        );
    }

    // The calendar listener decides between push and removal from the final status.
    this.lifecycle?.emit({
      type: 'updated',
      tenantId: updated.tenantId,
      appointmentId: updated.id,
      locationId: updated.locationId,
    });

    return updated;
  }

  async remove(id: string, tenantId: string) {
    const appointment = await this.findOne(id, tenantId);

    const deleted = await this.prisma.appointment.delete({
      where: { id },
    });

    this.lifecycle?.emit({
      type: 'deleted',
      tenantId,
      appointmentId: id,
      locationId: appointment.locationId,
      googleEventId: appointment.googleEventId,
      googleEventCalendarId: appointment.googleEventCalendarId,
    });

    return deleted;
  }

  /**
   * Unified schedule view for the timeline calendar.
   * Returns appointments, walk-in visits, avg durations, and gap analysis for a given date.
   */
  async getScheduleView(
    tenantId: string,
    date: string,
    start?: string,
    end?: string,
    locationId?: string,
  ) {
    const dayStart = start
      ? new Date(start)
      : new Date(`${date}T00:00:00.000Z`);
    const dayEnd = end ? new Date(end) : new Date(`${date}T23:59:59.999Z`);

    // Fetch all appointments for the day
    const appointments = await this.prisma.appointment.findMany({
      where: {
        tenantId,
        ...(locationId ? { locationId } : {}),
        scheduledStart: { gte: dayStart, lte: dayEnd },
      },
      include: { customer: true, service: true, location: true, staff: true },
      orderBy: { scheduledStart: 'asc' },
    });

    // Fetch all visits for the day (walkins + scheduled appointments)
    const visits = await this.prisma.visit.findMany({
      where: {
        tenantId,
        ...(locationId ? { locationId } : {}),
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
        tenantId,
        ...(locationId ? { locationId } : {}),
        startTime: { lte: dayEnd },
        endTime: { gte: dayStart },
      },
    });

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
