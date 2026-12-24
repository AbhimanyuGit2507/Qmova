import { BILL_INCLUDE, billOf } from '../invoice/visit-bill';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import {
  scopeWhere,
  getBranchScope,
  assertLocationAllowed,
  type BranchScopedUser,
} from '../membership/branch-scope.util';
import { bookingAnswers, bookingQuestions } from './booking-answers';
import { queuePlace } from './queue-place';
import { hasClinicalAccess } from '../auth/clinical-access.util';
import {
  Doer,
  mayDo,
  stageAt,
  stageFor,
  teamOf,
} from '../visit-step/stage-doer';

/** Reading visits: the staff list and detail views, the QR/token scanner lookup and the bill. */
/** Who the visit's stage is for, and whether that includes the reader. */
function stageOwner(
  steps: Parameters<typeof stageAt>[0],
  team: Doer[],
  reader: Doer,
) {
  const forWhom = stageFor(
    stageAt(steps)?.templateStep?.allowedStaffRoles,
    team,
  );
  return { stageFor: forWhom, forMe: mayDo(reader, forWhom) };
}

@Injectable()
export class VisitQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    userTokenPayload: any,
    scope?: 'today' | 'history' | 'analytics' | 'records',
    locationId?: string,
    queueId?: string,
    tzParam?: string,
    timeframe?: string,
    startDate?: string,
    endDate?: string,
    serviceId?: string,
    page?: string,
    limit?: string,
    search?: string,
    rating?: string,
    status?: string,
    staffId?: string,
    department?: string,
  ) {
    const where: any = { tenantId: userTokenPayload.tenantId };
    if (locationId) {
      where.locationId = locationId;
    }
    if (queueId) {
      where.queueId = queueId;
    }
    if (serviceId) {
      where.serviceId = serviceId;
    }
    if (department) {
      where.service = { department };
    }
    if (status) {
      if (status === 'ACTIVE') {
        where.currentState = {
          in: ['WAITING', 'IN_SERVICE', 'CALLED', 'CHECKED_IN', 'ON_HOLD'],
        };
      } else {
        where.currentState = status;
      }
    }

    // Role-based scoping for STAFF / Kiosk desk sessions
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
      // Prevent cross-staff IDOR: STAFF / desk tokens can never override their own staffId via query param.
      const ownStaffId = userTokenPayload.staffId;
      if (ownStaffId) {
        where.AND = [
          ...(where.AND || []),
          {
            OR: [{ assignedStaffId: ownStaffId }, { assignedStaffId: null }],
          },
        ];
      }
    } else if (userTokenPayload.role === 'MANAGER') {
      const allowedLocations =
        userTokenPayload.allowedLocationIds &&
        userTokenPayload.allowedLocationIds.length > 0
          ? userTokenPayload.allowedLocationIds
          : null;
      const allowedServices =
        userTokenPayload.allowedServiceIds &&
        userTokenPayload.allowedServiceIds.length > 0
          ? userTokenPayload.allowedServiceIds
          : null;
      if (allowedLocations) {
        where.locationId = { in: allowedLocations };
      }
      if (allowedServices) {
        where.serviceId = { in: allowedServices };
      }
      if (staffId && staffId !== 'all' && staffId !== 'undefined') {
        where.AND = [
          ...(where.AND || []),
          {
            OR: [{ assignedStaffId: staffId }, { assignedStaffId: null }],
          },
        ];
      }
    } else if (staffId && staffId !== 'all' && staffId !== 'undefined') {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [{ assignedStaffId: staffId }, { assignedStaffId: null }],
        },
      ];
    }
    // Branch scope (Membership-aware): never read outside the caller's branches.
    Object.assign(where, scopeWhere(userTokenPayload, where));
    if (scope === 'today') {
      const tz = tzParam || 'UTC';
      // Stale visits from earlier days are closed by VisitCron.handleEndOfDaySweeps
      // (reads never write).

      const zonedNow = toZonedTime(new Date(), tz);
      zonedNow.setHours(0, 0, 0, 0);
      const start = fromZonedTime(zonedNow, tz);

      const zonedEnd = toZonedTime(new Date(), tz);
      zonedEnd.setHours(23, 59, 59, 999);
      const end = fromZonedTime(zonedEnd, tz);

      // A visit belongs to today's operational view if:
      // 1. It is scheduled for today
      // 2. OR it is a walk-in created today without a scheduledTime
      // 3. OR it checked in, arrived, started, or completed today
      // 4. OR it is actively waiting or in service AND originated or checked in within today's window
      where.OR = [
        { scheduledTime: { gte: start, lte: end } },
        { scheduledTime: null, createdAt: { gte: start, lte: end } },
        { checkInTime: { gte: start, lte: end } },
        { actualArrival: { gte: start, lte: end } },
        { serviceStart: { gte: start, lte: end } },
        {
          completedAt: { gte: start, lte: end },
          currentState: 'COMPLETED',
          OR: [
            { createdAt: { gte: start, lte: end } },
            { checkInTime: { gte: start, lte: end } },
            { serviceStart: { gte: start, lte: end } },
            { scheduledTime: { gte: start, lte: end } },
            // Begun on an earlier day and finished by a person today.
            { serviceStart: { not: null }, cancelReason: null },
          ],
        },
        // 5. OR it was begun on an earlier day and is not done, such as a car
        //    in the workshop. The clean-up closes the forgotten ones.
        {
          currentState: { in: ['IN_SERVICE', 'WAITING', 'ON_HOLD'] },
          serviceStart: { not: null, lte: end },
        },
        {
          currentState: {
            in: ['WAITING', 'IN_SERVICE', 'CALLED', 'CHECKED_IN', 'ON_HOLD'],
          },
          OR: [
            { waitingStart: { gte: start, lte: end } },
            { checkInTime: { gte: start, lte: end } },
            { scheduledTime: { gte: start, lte: end } },
            { createdAt: { gte: start, lte: end } },
          ],
        },
      ];

      // Exclude future scheduled appointments that have not yet arrived
      where.NOT = {
        AND: [
          { currentState: { in: ['SCHEDULED', 'CREATED'] } },
          { scheduledTime: { gt: end } },
        ],
      };
    } else {
      if (scope === 'history') {
        where.currentState = { in: ['COMPLETED', 'NO_SHOW', 'CANCELLED'] };
      } else if (scope === 'records' || scope === 'analytics') {
        where.currentState = { notIn: ['PENDING_PAYMENT'] };
      }

      // Do not clutter operational history or records with abandoned checkout carts
      if (scope === 'history' || scope === 'records' || scope === 'analytics') {
        where.NOT = [
          ...(Array.isArray(where.NOT)
            ? where.NOT
            : where.NOT
              ? [where.NOT]
              : []),
          { currentState: 'PENDING_PAYMENT' },
          {
            currentState: 'CANCELLED',
            cancelReason: {
              in: [
                'Payment abandoned by customer',
                'Payment timed out / abandoned checkout',
                'Checkout abandoned by customer',
              ],
            },
          },
        ];
      }

      const tz = tzParam || 'UTC';
      let start: Date | undefined;
      let end: Date | undefined;

      if (startDate && endDate) {
        const startParsed = new Date(startDate);
        const endParsed = new Date(endDate);
        const zonedStart = toZonedTime(startParsed, tz);
        zonedStart.setHours(0, 0, 0, 0);
        start = fromZonedTime(zonedStart, tz);

        const zonedEnd = toZonedTime(endParsed, tz);
        zonedEnd.setHours(23, 59, 59, 999);
        end = fromZonedTime(zonedEnd, tz);
      } else if (startDate) {
        const startParsed = new Date(startDate);
        const zonedStart = toZonedTime(startParsed, tz);
        zonedStart.setHours(0, 0, 0, 0);
        start = fromZonedTime(zonedStart, tz);

        const zonedEnd = toZonedTime(startParsed, tz);
        zonedEnd.setHours(23, 59, 59, 999);
        end = fromZonedTime(zonedEnd, tz);
      } else if (timeframe) {
        const zonedNow = toZonedTime(new Date(), tz);
        zonedNow.setHours(0, 0, 0, 0);

        if (timeframe === 'today') {
          start = fromZonedTime(zonedNow, tz);
          const zonedEnd = toZonedTime(new Date(), tz);
          zonedEnd.setHours(23, 59, 59, 999);
          end = fromZonedTime(zonedEnd, tz);
        } else if (timeframe === '7d' || timeframe === 'week') {
          zonedNow.setDate(zonedNow.getDate() - 6);
          start = fromZonedTime(zonedNow, tz);
        } else if (timeframe === '30d' || timeframe === 'month') {
          zonedNow.setDate(zonedNow.getDate() - 29);
          start = fromZonedTime(zonedNow, tz);
        } else if (timeframe === 'year' || timeframe === '1y') {
          const zonedStartOfYear = toZonedTime(new Date(), tz);
          zonedStartOfYear.setMonth(zonedStartOfYear.getMonth() - 11, 1);
          zonedStartOfYear.setHours(0, 0, 0, 0);
          start = fromZonedTime(zonedStartOfYear, tz);
        }
      }

      if (start && end) {
        where.OR = [
          { completedAt: { gte: start, lte: end } },
          { checkInTime: { gte: start, lte: end } },
          { serviceStart: { gte: start, lte: end } },
          { scheduledTime: { gte: start, lte: end } },
          { createdAt: { gte: start, lte: end } },
        ];
      } else if (start) {
        where.OR = [
          { completedAt: { gte: start } },
          { checkInTime: { gte: start } },
          { serviceStart: { gte: start } },
          { scheduledTime: { gte: start } },
          { createdAt: { gte: start } },
        ];
      }
    }

    if (search && search.trim()) {
      const q = search.trim();
      const searchConditions = [
        { displayId: { contains: q, mode: 'insensitive' } },
        { customer: { name: { contains: q, mode: 'insensitive' } } },
        { customer: { phone: { contains: q, mode: 'insensitive' } } },
        { customer: { email: { contains: q, mode: 'insensitive' } } },
      ];
      if (where.OR) {
        where.AND = [
          ...(where.AND || []),
          { OR: where.OR },
          { OR: searchConditions },
        ];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    if (rating) {
      if (rating === 'reviewed') {
        where.rating = { not: null };
      } else if (rating === 'has_comment') {
        where.feedbackText = { not: null };
      } else {
        const star = parseInt(rating, 10);
        if (!isNaN(star) && star >= 1 && star <= 5) {
          where.rating = star;
        }
      }
    }

    const pageNum = parseInt(page || '1', 10) || 1;
    // Set a high default limit if pagination is implicitly bypassed (records or analytics)
    const limitNum =
      parseInt(
        limit ||
          (scope === 'analytics' || scope === 'records' ? '1000' : '100'),
        10,
      ) || 100;
    const skip = (pageNum - 1) * limitNum;

    const [total, data] = await Promise.all([
      this.prisma.visit.count({ where }),
      this.prisma.visit.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
        include: {
          customer: true,
          service: { include: { serviceFlow: true } },
          location: true,
          queue: true,
          staff: { select: { id: true, name: true } },
          operatorUser: {
            select: { id: true, email: true, personalSettings: true },
          },
          bookingPayments: true,
          // Only whether they exist: reading one is logged, a list is not.
          clinicalNotes: { select: { id: true } },
          prescriptions: { select: { id: true } },
          visitSteps: {
            include: { templateStep: true },
            orderBy: { stepOrder: 'asc' },
          },
        },
      }),
    ]);

    const canReadClinical = hasClinicalAccess(userTokenPayload, 'read');
    const named = data.some((v) =>
      v.visitSteps?.some((s) => s.templateStep?.allowedStaffRoles?.length),
    );
    const team = named ? await teamOf(this.prisma, where.tenantId) : [];
    return {
      data: data.map((v) => ({
        ...v,
        ...stageOwner(v.visitSteps, team, userTokenPayload),
        clinicalNotes: canReadClinical ? v.clinicalNotes : [],
        prescriptions: canReadClinical ? v.prescriptions : [],
      })),
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    };
  }

  /** For the team: with the place in the line the customer sees as well. */
  async findWithLine(id: string, tenantId: string) {
    const visit = await this.findOne(id, tenantId);
    const waits = ['WAITING', 'CHECKED_IN'].includes(visit.currentState);
    const { askedQuestions } = (visit.metadata ?? {}) as {
      askedQuestions?: Record<string, string>;
    };
    return {
      ...visit,
      // As asked at the time, then as the settings say now.
      answers: bookingAnswers(visit.formResponses, {
        ...(await bookingQuestions(
          this.prisma,
          tenantId,
          visit.queue?.formConfig,
          visit.service?.formConfig,
          ...visit.visitSteps.map((step) => step.templateStep?.formConfig),
        )),
        ...askedQuestions,
      }),
      line: waits ? await queuePlace(this.prisma, visit) : null,
    };
  }

  async findOne(id: string, tenantId: string) {
    const visit = await this.prisma.visit.findFirst({
      where: {
        tenantId,
        OR: [
          { id },
          { accessToken: id },
          { displayId: { equals: id, mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        service: { include: { serviceFlow: true } },
        queue: { include: { location: true } },
        location: true,
        staff: { select: { id: true, name: true } },
        bookingPayments: true,
        visitSteps: {
          include: { templateStep: true },
          orderBy: { stepOrder: 'asc' },
        },
      },
    });
    if (!visit) throw new NotFoundException(`Visit with ID ${id} not found`);
    (visit as any).steps = (visit as any).visitSteps;
    const notificationLogs = await this.prisma.notificationLog
      .findMany({
        where: { tenantId, ticketId: visit.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      })
      .catch(() => []);
    (visit as any).notificationLogs = notificationLogs;
    return visit;
  }

  /**
   * Builds the bill for a visit: line items (snapshot taken at booking, falling
   * back to the service base price), amount paid so far and balance due.
   */
  async getVisitBill(id: string, tenantId?: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { id },
      include: {
        ...BILL_INCLUDE,
        flow: {
          select: {
            paymentTiming: true,
            autoSendInvoice: true,
            allowUnpaidCheckout: true,
          },
        },
      },
    });
    if (!visit || (tenantId && visit.tenantId !== tenantId)) {
      throw new NotFoundException('Visit not found');
    }

    return {
      visitId: id,
      ...billOf(visit),
      paymentTiming: visit.flow?.paymentTiming ?? null,
      autoSendInvoice: visit.flow?.autoSendInvoice ?? false,
      allowUnpaidCheckout: visit.flow?.allowUnpaidCheckout ?? false,
    };
  }

  /**
   * 403 when the visit belongs to a branch outside the caller's scope.
   * Unknown ids pass so the handler returns its usual 404.
   */
  async assertVisitInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    visitId: string,
  ): Promise<void> {
    if (getBranchScope(user).all) return;
    const visit = await this.prisma.visit.findFirst({
      where: {
        tenantId,
        OR: [
          { id: visitId },
          { accessToken: visitId },
          { displayId: { equals: visitId, mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      select: { locationId: true },
    });
    assertLocationAllowed(user, visit?.locationId);
  }

  /**
   * 403 when the appointment belongs to a branch outside the caller's scope.
   */
  async assertAppointmentInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    appointmentId: string,
  ): Promise<void> {
    if (getBranchScope(user).all) return;
    const appt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, tenantId },
      select: { locationId: true },
    });
    assertLocationAllowed(user, appt?.locationId);
  }

  async validateToken(
    tokenString: string,
    tenantId: string,
    locationId?: string,
    options?: { allowEarlyCheckIn?: boolean },
    user?: BranchScopedUser | null,
  ) {
    let tokenValue = (tokenString || '').trim();
    try {
      if (tokenValue.includes('http')) {
        const url = new URL(tokenValue);
        tokenValue =
          url.searchParams.get('token') ||
          url.searchParams.get('accessToken') ||
          url.searchParams.get('id') ||
          url.searchParams.get('t') ||
          url.pathname.split('/').filter(Boolean).pop() ||
          tokenValue;
      }
    } catch (e) {
      // Ignore
    }

    const clean = tokenValue.replace(/^#/, '').trim();
    const variants = new Set([
      tokenValue,
      clean,
      clean.toUpperCase(),
      clean.toLowerCase(),
    ]);

    if (clean.includes('-')) {
      variants.add(clean.replace(/-/g, ''));
      variants.add(clean.replace(/-/g, '').toUpperCase());
    } else {
      const match = clean.match(/^([a-zA-Z]+)(\d+)$/);
      if (match) {
        variants.add(match[1].toUpperCase() + '-' + match[2]);
        variants.add(match[1].toUpperCase() + match[2]);
      }
    }

    const matchConditions: any[] = [
      { id: tokenValue },
      { accessToken: tokenValue },
      { appointmentId: tokenValue },
    ];

    for (const v of variants) {
      if (v) {
        matchConditions.push({ id: v });
        matchConditions.push({ accessToken: v });
        matchConditions.push({ displayId: { equals: v, mode: 'insensitive' } });
      }
    }

    const digits = tokenValue.replace(/\D/g, '');
    if (digits.length >= 7) {
      matchConditions.push({
        customer: {
          phone: { contains: digits.slice(-10) },
        },
      });
    }

    const visit = await this.prisma.visit.findFirst({
      // A branch-limited caller only ever resolves tickets of their branches.
      where: scopeWhere(user, {
        tenantId,
        OR: matchConditions,
      }),
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        queue: {
          include: { location: true },
        },
        location: true,
        service: true,
        visitSteps: {
          include: { templateStep: true },
          orderBy: { stepOrder: 'asc' },
        },
        bookingPayments: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!visit) {
      return {
        valid: false,
        reason: 'Invalid token or not found for this workspace',
      };
    }

    if (locationId && locationId !== 'all') {
      const visitLocId = visit.locationId || visit.queue?.locationId;
      if (visitLocId && visitLocId !== locationId) {
        const targetLoc = await this.prisma.location.findUnique({
          where: { id: locationId },
          select: { name: true },
        });
        const currentLocName = targetLoc?.name || 'the selected location';
        const visitLocName =
          visit.location?.name ||
          visit.queue?.location?.name ||
          'Another Location';
        return {
          valid: false,
          status: 'WRONG_LOCATION',
          reason: `Ticket belongs to "${visitLocName}", but scanner is set to "${currentLocName}". Please switch location filter or direct customer to ${visitLocName}.`,
          tokenId: visit.id,
          displayId: visit.displayId,
          customerName: visit.customer?.name || 'Unknown',
          queueName: visit.queue?.name || 'Unknown Queue',
          locationName: visitLocName,
        };
      }
    }

    const completedSteps =
      visit.visitSteps?.filter(
        (s) => s.status === 'DONE' || s.status === 'SKIPPED',
      ) || [];
    const collectionStep = completedSteps.find(
      (s) => s.templateStep?.type === 'COLLECTION',
    );
    const lastCompletedStep =
      collectionStep ||
      (completedSteps.length > 0
        ? completedSteps[completedSteps.length - 1]
        : null);

    // Payment status resolution — both paid and pending-at-counter
    const payments = (visit as any).bookingPayments || [];
    const pendingCounterPayment =
      payments.find((p: any) => p.status === 'PENDING_COUNTER') || null;
    const succeededPayment =
      payments.find((p: any) => p.status === 'SUCCEEDED') || null;
    const latestPayment = payments[0] || null;

    const paymentSummary = {
      isPaid: Boolean(succeededPayment),
      isPendingCounter: Boolean(pendingCounterPayment),
      status: pendingCounterPayment
        ? 'PENDING_COUNTER'
        : succeededPayment
          ? 'SUCCEEDED'
          : latestPayment
            ? latestPayment.status
            : 'NONE',
      amount:
        pendingCounterPayment?.amount ??
        succeededPayment?.amount ??
        latestPayment?.amount ??
        0,
      currency:
        pendingCounterPayment?.currency ??
        succeededPayment?.currency ??
        latestPayment?.currency ??
        'ZAR',
      method:
        pendingCounterPayment?.method ??
        succeededPayment?.method ??
        latestPayment?.method ??
        'NONE',
      receiptUrl:
        succeededPayment?.receiptUrl ?? latestPayment?.receiptUrl ?? null,
      paidAt: succeededPayment?.paidAt ?? null,
    };

    const selectedItems =
      (visit.metadata as any)?.selectedItems ||
      (visit.metadata as any)?.orderItems ||
      (visit.metadata as any)?.cart ||
      [];

    if (
      visit.currentState === 'COMPLETED' ||
      visit.currentState === 'CANCELLED' ||
      visit.currentState === 'MISSED'
    ) {
      return {
        valid: true,
        isCompleted: true,
        status: visit.currentState,
        reason: `Visit is already ${visit.currentState.toLowerCase()}`,
        tokenId: visit.id,
        displayId: visit.displayId,
        customerName: visit.customer?.name || 'Unknown',
        phone: visit.customer?.phone || null,
        queueName: visit.queue?.name || 'Unknown Queue',
        locationName: visit.queue?.location?.name || 'Unknown Location',
        serviceBooked: visit.service?.name || 'Unknown Service',
        scheduledFor: visit.scheduledTime,
        checkedIn: true,
        checkInTime: visit.checkInTime,
        completedAt: visit.completedAt,
        activeStep: null,
        completedSteps,
        lastCompletedStep,
        allSteps: visit.visitSteps || [],
        metadata: visit.metadata,
        paymentSummary,
        selectedItems,
      };
    }

    if (visit.currentState === 'NO_SHOW') {
      return {
        valid: false,
        status: 'NO_SHOW',
        isPast: true,
        reason: visit.cancelReason
          ? `Visit was marked as no-show (${visit.cancelReason})`
          : 'Visit was marked as no-show / expired',
        tokenId: visit.id,
        displayId: visit.displayId,
        customerName: visit.customer?.name || 'Unknown',
        queueName: visit.queue?.name || 'Unknown Queue',
        locationName: visit.queue?.location?.name || 'Unknown Location',
        serviceBooked: visit.service?.name || 'Unknown Service',
        scheduledFor: visit.scheduledTime,
      };
    }

    // Temporal date boundary guards: calculate today's start and end for the location timezone
    const locTz = visit.queue?.location?.timezone || 'UTC';
    let zonedNow: Date;
    try {
      zonedNow = toZonedTime(new Date(), locTz);
    } catch {
      zonedNow = toZonedTime(new Date(), 'UTC');
    }

    const zonedStart = new Date(zonedNow);
    zonedStart.setHours(0, 0, 0, 0);
    const startOfDay = fromZonedTime(zonedStart, locTz);

    const zonedEnd = new Date(zonedNow);
    zonedEnd.setHours(23, 59, 59, 999);
    const endOfDay = fromZonedTime(zonedEnd, locTz);

    // 1. Scheduled appointments date validation
    if (visit.scheduledTime) {
      const schedTime = new Date(visit.scheduledTime);
      if (schedTime < startOfDay) {
        return {
          valid: false,
          isPast: true,
          status: visit.currentState,
          scheduledFor: visit.scheduledTime,
          reason: `This appointment was scheduled for a past date (${schedTime.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}). It cannot be checked in today.`,
          tokenId: visit.id,
          displayId: visit.displayId,
          customerName: visit.customer?.name || 'Unknown',
          queueName: visit.queue?.name || 'Unknown Queue',
          locationName: visit.queue?.location?.name || 'Unknown Location',
          serviceBooked: visit.service?.name || 'Unknown Service',
        };
      }

      if (schedTime > endOfDay && !options?.allowEarlyCheckIn) {
        return {
          valid: false,
          isFuture: true,
          canOverride: true,
          status: visit.currentState,
          scheduledFor: visit.scheduledTime,
          reason: `This appointment is scheduled for a future date (${schedTime.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}). Early check-in is not permitted today without staff override.`,
          tokenId: visit.id,
          displayId: visit.displayId,
          customerName: visit.customer?.name || 'Unknown',
          queueName: visit.queue?.name || 'Unknown Queue',
          locationName: visit.queue?.location?.name || 'Unknown Location',
          serviceBooked: visit.service?.name || 'Unknown Service',
        };
      }
    } else {
      // 2. Walk-in created prior to today that was not serviced today
      const createdTime = new Date(visit.createdAt);
      if (
        createdTime < startOfDay &&
        !visit.checkInTime &&
        visit.currentState !== 'IN_SERVICE'
      ) {
        return {
          valid: false,
          isPast: true,
          status: visit.currentState,
          reason: `This walk-in ticket was issued on a previous date (${createdTime.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}) and has expired.`,
          tokenId: visit.id,
          displayId: visit.displayId,
          customerName: visit.customer?.name || 'Unknown',
          queueName: visit.queue?.name || 'Unknown Queue',
          locationName: visit.queue?.location?.name || 'Unknown Location',
          serviceBooked: visit.service?.name || 'Unknown Service',
        };
      }
    }

    const actionableSteps = visit.visitSteps?.filter(
      (s) =>
        s.status === 'PENDING' ||
        s.status === 'ACTIVE' ||
        s.status === 'DEFERRED',
    );
    const activeStep =
      actionableSteps && actionableSteps.length > 0 ? actionableSteps[0] : null;

    const activeSelectedItems =
      selectedItems.length > 0
        ? selectedItems
        : (activeStep as any)?.selectedItems || [];

    return {
      valid: true,
      isCompleted: false,
      status: visit.currentState,
      tokenId: visit.id,
      displayId: visit.displayId,
      customerName: visit.customer?.name || 'Unknown',
      phone: visit.customer?.phone || null,
      queueName: visit.queue?.name || 'Unknown Queue',
      locationName: visit.queue?.location?.name || 'Unknown Location',
      serviceBooked: visit.service?.name || 'Unknown Service',
      scheduledFor: visit.scheduledTime,
      checkedIn:
        visit.currentState === 'CHECKED_IN' ||
        visit.currentState === 'IN_SERVICE' ||
        visit.checkInTime !== null,
      checkInTime: visit.checkInTime,
      activeStep,
      completedSteps,
      lastCompletedStep,
      allSteps: visit.visitSteps || [],
      metadata: visit.metadata,
      selectedItems: activeSelectedItems,
      paymentSummary,
      pendingCounterPayment,
    };
  }
}
