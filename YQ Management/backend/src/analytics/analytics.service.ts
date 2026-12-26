import { Injectable, Logger, Optional } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  toZonedTime,
  fromZonedTime,
  format,
  formatInTimeZone,
} from 'date-fns-tz';
import { Prisma } from '@prisma/client';

type DashboardAnalytics = Awaited<
  ReturnType<AnalyticsService['computeDashboardAnalytics']>
>;

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  /**
   * The dashboard is opened by many people on the same few filters, and each
   * call walks every visit in range. A short cache (a minute for ranges that
   * include today, longer for closed ranges) absorbs the repeats. Exports ask
   * for every review and always bypass it.
   */
  async getDashboardAnalytics(
    tenantId: string,
    timeframe: string = 'today',
    tz: string = 'UTC',
    startDateInput?: string,
    endDateInput?: string,
    locationId?: string,
    reviewLimit: number = 500,
    scopeLocationIds?: string[],
  ) {
    const redis = this.redisService?.client;
    const cacheable = !!redis && Number.isFinite(reviewLimit);
    const key = `analytics:dash:${tenantId}:${[timeframe, tz, startDateInput, endDateInput, locationId, reviewLimit, scopeLocationIds ? [...scopeLocationIds].sort().join(',') : ''].join('|')}`;
    if (cacheable) {
      try {
        const hit = await redis.get(key);
        if (hit) return JSON.parse(hit) as DashboardAnalytics;
      } catch (err) {
        this.logger.warn(
          `Analytics cache read failed: ${(err as Error).message}`,
        );
      }
    }
    const result = await this.computeDashboardAnalytics(
      tenantId,
      timeframe,
      tz,
      startDateInput,
      endDateInput,
      locationId,
      reviewLimit,
      scopeLocationIds,
    );
    if (cacheable) {
      const closed =
        !!endDateInput &&
        new Date(endDateInput).getTime() < Date.now() - 24 * 3600 * 1000;
      redis
        .set(key, JSON.stringify(result), 'EX', closed ? 900 : 60)
        .catch((err: Error) =>
          this.logger.warn(`Analytics cache write failed: ${err.message}`),
        );
    }
    return result;
  }

  async computeDashboardAnalytics(
    tenantId: string,
    timeframe: string = 'today',
    tz: string = 'UTC',
    startDateInput?: string,
    endDateInput?: string,
    locationId?: string,
    reviewLimit: number = 500,
    scopeLocationIds?: string[],
  ) {
    // 0. Resolve Timezone: client tz -> location tz -> primary location tz -> 'UTC'
    let resolvedTz = tz && tz !== 'UTC' ? tz : null;
    if (!resolvedTz && locationId && locationId !== 'all') {
      try {
        const loc = await this.prisma.location?.findUnique({
          where: { id: locationId },
          select: { timezone: true },
        });
        if (loc?.timezone) resolvedTz = loc.timezone;
      } catch {}
    }
    if (!resolvedTz) {
      try {
        const firstLoc = await this.prisma.location?.findFirst({
          where: { tenantId },
          select: { timezone: true },
        });
        if (firstLoc?.timezone) resolvedTz = firstLoc.timezone;
      } catch {}
    }
    resolvedTz = resolvedTz || tz || 'UTC';

    // 1. Calculate Date Range deterministically using target timezone
    const todayStr = formatInTimeZone(new Date(), resolvedTz, 'yyyy-MM-dd');
    let startDate: Date;
    let endDate: Date | undefined = undefined;

    if (startDateInput) {
      const startParsed = new Date(startDateInput);
      const endParsed = new Date(endDateInput || startDateInput);

      const startDayStr = formatInTimeZone(
        startParsed,
        resolvedTz,
        'yyyy-MM-dd',
      );
      const endDayStr = formatInTimeZone(endParsed, resolvedTz, 'yyyy-MM-dd');

      startDate = fromZonedTime(`${startDayStr}T00:00:00.000`, resolvedTz);
      endDate = fromZonedTime(`${endDayStr}T23:59:59.999`, resolvedTz);
    } else {
      if (timeframe === 'today') {
        startDate = fromZonedTime(`${todayStr}T00:00:00.000`, resolvedTz);
        endDate = fromZonedTime(`${todayStr}T23:59:59.999`, resolvedTz);
      } else if (timeframe === '7d' || timeframe === 'week') {
        const d = toZonedTime(new Date(), resolvedTz);
        d.setDate(d.getDate() - 6);
        const pastStr = formatInTimeZone(d, resolvedTz, 'yyyy-MM-dd');
        startDate = fromZonedTime(`${pastStr}T00:00:00.000`, resolvedTz);
        endDate = fromZonedTime(`${todayStr}T23:59:59.999`, resolvedTz);
      } else if (timeframe === '30d' || timeframe === 'month') {
        const d = toZonedTime(new Date(), resolvedTz);
        d.setDate(d.getDate() - 29);
        const pastStr = formatInTimeZone(d, resolvedTz, 'yyyy-MM-dd');
        startDate = fromZonedTime(`${pastStr}T00:00:00.000`, resolvedTz);
        endDate = fromZonedTime(`${todayStr}T23:59:59.999`, resolvedTz);
      } else if (timeframe === 'year' || timeframe === '1y') {
        const now = new Date();
        const curY = parseInt(formatInTimeZone(now, resolvedTz, 'yyyy'), 10);
        const curM = parseInt(formatInTimeZone(now, resolvedTz, 'M'), 10); // 1-12
        const targetM = curM - 11;
        const startY = targetM <= 0 ? curY - 1 : curY;
        const startM = targetM <= 0 ? targetM + 12 : targetM;
        const pastStr = `${startY}-${String(startM).padStart(2, '0')}-01`;
        startDate = fromZonedTime(`${pastStr}T00:00:00.000`, resolvedTz);
        endDate = fromZonedTime(`${todayStr}T23:59:59.999`, resolvedTz);
      } else if (timeframe === 'all') {
        const [tenant, earliestVisit] = await Promise.all([
          this.prisma.tenant.findUnique({
            where: { id: tenantId },
            select: { createdAt: true },
          }),
          this.prisma.visit.findFirst({
            where: { tenantId },
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true },
          }),
        ]);

        let accountCreated = tenant?.createdAt || new Date();
        if (
          earliestVisit?.createdAt &&
          earliestVisit.createdAt < accountCreated
        ) {
          accountCreated = earliestVisit.createdAt;
        }

        const startDayStr = formatInTimeZone(
          accountCreated,
          resolvedTz,
          'yyyy-MM-dd',
        );
        startDate = fromZonedTime(`${startDayStr}T00:00:00.000`, resolvedTz);
        endDate = fromZonedTime(`${todayStr}T23:59:59.999`, resolvedTz);
      } else {
        startDate = fromZonedTime(`${todayStr}T00:00:00.000`, resolvedTz);
        endDate = fromZonedTime(`${todayStr}T23:59:59.999`, resolvedTz);
      }
    }

    // 2. Fetch visits within the time window
    // The visits are read in pages and folded into running totals, so memory
    // stays flat however much history the workspace has.
    const visitWhere: Prisma.VisitWhereInput = {
      tenantId,
      ...(locationId && locationId !== 'all'
        ? { locationId }
        : scopeLocationIds
          ? { locationId: { in: scopeLocationIds } }
          : {}),
      OR: [
        {
          scheduledTime: endDate
            ? { gte: startDate, lte: endDate }
            : { gte: startDate },
        },
        {
          scheduledTime: null,
          createdAt: endDate
            ? { gte: startDate, lte: endDate }
            : { gte: startDate },
        },
        {
          checkInTime: endDate
            ? { gte: startDate, lte: endDate }
            : { gte: startDate },
        },
        {
          actualArrival: endDate
            ? { gte: startDate, lte: endDate }
            : { gte: startDate },
        },
      ],
    };
    const visitSelect = {
      id: true,
      displayId: true,
      currentState: true,
      source: true,
      createdAt: true,
      scheduledTime: true,
      checkInTime: true,
      actualArrival: true,
      waitingStart: true,
      serviceStart: true,
      serviceEnd: true,
      completedAt: true,
      operatorId: true,
      assignedStaffId: true,
      rating: true,
      feedbackText: true,
      customer: { select: { name: true } },
      service: { select: { id: true, name: true } },
      queue: { select: { id: true, name: true } },
      operatorUser: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          personalSettings: true,
        },
      },
      staff: {
        select: {
          id: true,
          name: true,
          email: true,
          userId: true,
        },
      },
      visitSteps: {
        select: {
          id: true,
          name: true,
          status: true,
          activatedAt: true,
          completedAt: true,
          stepOrder: true,
          assignedStaffId: true,
          lastRedeemedBy: true,
        },
      },
    } satisfies Prisma.VisitSelect;

    // Helper functions to differentiate actual visits vs scheduled bookings
    const isActualVisit = (t: any): boolean => {
      if (
        t.checkInTime ||
        t.actualArrival ||
        t.serviceStart ||
        t.waitingStart ||
        t.completedAt
      ) {
        return true;
      }
      const activeStates = [
        'CHECKED_IN',
        'WAITING',
        'CALLED',
        'ASSIGNED',
        'IN_SERVICE',
        'COMPLETED',
        'ON_HOLD',
        'PENDING_PAYMENT',
        'TRANSFERRED',
      ];
      if (activeStates.includes(t.currentState)) {
        return true;
      }
      if (
        t.source === 'WALK_IN' ||
        (!t.scheduledTime && t.currentState !== 'CANCELLED')
      ) {
        return true;
      }
      return false;
    };

    const isScheduledBooking = (t: any): boolean => {
      return (
        (t.currentState === 'SCHEDULED' || t.currentState === 'CREATED') &&
        !t.checkInTime &&
        !t.actualArrival &&
        !t.serviceStart
      );
    };

    const getActualVisitTime = (t: any): Date => {
      return (
        t.actualArrival ||
        t.checkInTime ||
        t.serviceStart ||
        t.waitingStart ||
        t.completedAt ||
        t.createdAt
      );
    };

    const getScheduledBookingTime = (t: any): Date => {
      return t.scheduledTime || t.createdAt;
    };

    const kpiRaw = await this.prisma.$queryRaw<any[]>`
      SELECT 
        COUNT(CASE WHEN NOT ("currentState" IN ('SCHEDULED', 'CREATED') AND "checkInTime" IS NULL AND "actualArrival" IS NULL AND "serviceStart" IS NULL) THEN 1 END)::int as total_visits,
        COUNT(CASE WHEN ("currentState" IN ('SCHEDULED', 'CREATED') AND "checkInTime" IS NULL AND "actualArrival" IS NULL AND "serviceStart" IS NULL) THEN 1 END)::int as total_scheduled,
        COUNT(CASE WHEN "currentState" = 'COMPLETED' THEN 1 END)::int as total_completed,
        COUNT(CASE WHEN "currentState" IN ('NO_SHOW', 'CANCELLED', 'MISSED') THEN 1 END)::int as total_missed,
        COUNT(CASE WHEN "currentState" = 'CANCELLED' THEN 1 END)::int as total_cancelled,
        COUNT(CASE WHEN "currentState" = 'NO_SHOW' THEN 1 END)::int as total_no_show,
        COALESCE(SUM(
          CASE 
            WHEN ("serviceStart" IS NOT NULL OR "completedAt" IS NOT NULL) AND ("currentState" NOT IN ('NO_SHOW', 'CANCELLED', 'MISSED'))
            THEN EXTRACT(EPOCH FROM (COALESCE("serviceStart", "completedAt") - COALESCE("waitingStart", "checkInTime", "actualArrival", "createdAt")))
            ELSE 0
          END
        ), 0)::float as total_wait_time_secs,
        COALESCE(SUM(
          CASE 
            WHEN ("serviceStart" IS NOT NULL OR "completedAt" IS NOT NULL) AND ("currentState" NOT IN ('NO_SHOW', 'CANCELLED', 'MISSED'))
            THEN 1 
            ELSE 0 
          END
        ), 0)::int as wait_time_count,
        COUNT(CASE 
          WHEN ("serviceStart" IS NOT NULL OR "completedAt" IS NOT NULL) 
            AND ("currentState" NOT IN ('NO_SHOW', 'CANCELLED', 'MISSED')) 
            AND (COALESCE("serviceStart", "completedAt") - COALESCE("waitingStart", "checkInTime", "actualArrival", "createdAt")) > INTERVAL '15 minutes' 
          THEN 1 
        END)::int as sla_violations,
        COALESCE(SUM(
          CASE 
            WHEN "completedAt" IS NOT NULL AND "currentState" = 'COMPLETED'
            THEN EXTRACT(EPOCH FROM ("completedAt" - COALESCE("serviceStart", "waitingStart", "checkInTime", "createdAt")))
            ELSE 0
          END
        ), 0)::float as total_service_time_secs,
        COALESCE(SUM(
          CASE 
            WHEN "completedAt" IS NOT NULL AND ("currentState" = 'COMPLETED')
            THEN 1 
            ELSE 0 
          END
        ), 0)::int as service_time_count,
        COALESCE(SUM(rating), 0)::float as total_rating,
        COUNT(rating)::int as rating_count
      FROM "Visit"
      WHERE "tenantId" = ${tenantId}
        ${locationId && locationId !== 'all' ? Prisma.sql`AND "locationId" = ${locationId}` : scopeLocationIds ? Prisma.sql`AND "locationId" IN (${Prisma.join(scopeLocationIds.length ? scopeLocationIds : [''])})` : Prisma.empty}
        AND (
          ("scheduledTime" IS NOT NULL AND "scheduledTime" >= ${startDate} ${endDate ? Prisma.sql`AND "scheduledTime" <= ${endDate}` : Prisma.empty})
          OR
          ("scheduledTime" IS NULL AND "createdAt" >= ${startDate} ${endDate ? Prisma.sql`AND "createdAt" <= ${endDate}` : Prisma.empty})
          OR
          ("checkInTime" >= ${startDate} ${endDate ? Prisma.sql`AND "checkInTime" <= ${endDate}` : Prisma.empty})
          OR
          ("actualArrival" >= ${startDate} ${endDate ? Prisma.sql`AND "actualArrival" <= ${endDate}` : Prisma.empty})
        )
    `;

    const rawStats = kpiRaw[0] || {};
    const totalVisitsCount = Number(rawStats.total_visits ?? 0);
    const totalScheduledCount = Number(rawStats.total_scheduled ?? 0);
    const totalCompleted = Number(rawStats.total_completed ?? 0);
    const totalMissed = Number(rawStats.total_missed ?? 0);
    const totalCancelled = Number(rawStats.total_cancelled ?? 0);
    const totalNoShow = Number(rawStats.total_no_show ?? 0);
    const totalRating = Number(rawStats.total_rating ?? 0);
    const ratingCount = Number(rawStats.rating_count ?? 0);

    const SLA_THRESHOLD_MINS = 15;

    let computedWaitTimeSecs = 0;
    let computedWaitCount = 0;
    let computedServiceTimeSecs = 0;
    let computedServiceCount = 0;
    let computedSlaViolations = 0;

    const svcMap = new Map<
      string,
      {
        id: string;
        name: string;
        totalWaitMs: number;
        count: number;
        violations: number;
        walkaways: number;
        queues: Map<
          string,
          {
            name: string;
            totalWaitMs: number;
            count: number;
            violations: number;
            walkaways: number;
          }
        >;
      }
    >();

    const operatorStats = new Map<
      string,
      {
        id: string;
        staffId?: string;
        email: string;
        name: string;
        role: string;
        title: string;
        status: string;
        served: number;
        serviceTimeMs: number;
        ratingSum: number;
        ratingCount: number;
        noShows: number;
      }
    >();

    // The branches being looked at. The lists below start with everyone and
    // everything offered there, including what has no visits yet.
    const shownBranches =
      locationId && locationId !== 'all' ? [locationId] : scopeLocationIds;
    const worksThere: Prisma.UserWhereInput = shownBranches
      ? {
          OR: [
            { role: { in: ['OWNER', 'ADMIN', 'SUPER_ADMIN'] } },
            {
              memberships: {
                some: {
                  tenantId,
                  OR: [
                    { scope: 'ALL_BRANCHES' },
                    { locationIds: { hasSome: shownBranches } },
                  ],
                },
              },
            },
            {
              memberships: { none: { tenantId } },
              OR: [
                { allowedLocationIds: { isEmpty: true } },
                { allowedLocationIds: { hasSome: shownBranches } },
              ],
            },
          ],
        }
      : {};
    const offeredThere = shownBranches && {
      OR: [{ locationId: null }, { locationId: { in: shownBranches } }],
    };

    const [workspaceUsers, workspaceStaff] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          tenantId,
          role: { in: ['OWNER', 'ADMIN', 'SUPER_ADMIN', 'STAFF', 'MANAGER'] },
          ...worksThere,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          personalSettings: true,
        },
      }),
      this.prisma.staff.findMany({
        where: { tenantId, ...offeredThere },
        select: {
          id: true,
          userId: true,
          name: true,
          email: true,
          title: true,
          status: true,
        },
      }),
    ]);

    for (const u of workspaceUsers) {
      const matchedStaff = workspaceStaff.find(
        (s) =>
          s.userId === u.id || s.email?.toLowerCase() === u.email.toLowerCase(),
      );
      const settings: any = u.personalSettings || {};
      const displayName =
        matchedStaff?.name ||
        u.name ||
        (settings.firstName
          ? `${settings.firstName} ${settings.lastName || ''}`.trim()
          : u.email.split('@')[0]);

      operatorStats.set(u.id, {
        id: u.id,
        staffId: matchedStaff?.id,
        email: u.email,
        name: displayName,
        role: u.role,
        title: matchedStaff?.title || u.role,
        status: matchedStaff?.status || 'ACTIVE',
        served: 0,
        serviceTimeMs: 0,
        ratingSum: 0,
        ratingCount: 0,
        noShows: 0,
      });
    }

    for (const s of workspaceStaff) {
      const alreadyAdded = Array.from(operatorStats.values()).some(
        (op) =>
          op.staffId === s.id ||
          op.email.toLowerCase() === s.email?.toLowerCase(),
      );
      if (!alreadyAdded) {
        operatorStats.set(s.id, {
          id: s.id,
          staffId: s.id,
          email:
            s.email || `${s.name.toLowerCase().replace(/\s+/g, '.')}@workspace`,
          name: s.name,
          role: 'STAFF',
          title: s.title || 'Staff',
          status: s.status || 'ACTIVE',
          served: 0,
          serviceTimeMs: 0,
          ratingSum: 0,
          ratingCount: 0,
          noShows: 0,
        });
      }
    }

    // Pre-populate all services and their linked queues so they show up even with 0 visits
    const allServices = await this.prisma.service.findMany({
      where: { tenantId, ...offeredThere },
      include: {
        queues: {
          where: { ...offeredThere },
          select: { id: true, name: true },
        },
      },
    });

    for (const svc of allServices) {
      const qMap = new Map<
        string,
        {
          name: string;
          totalWaitMs: number;
          count: number;
          violations: number;
          walkaways: number;
        }
      >();
      for (const q of svc.queues) {
        qMap.set(q.id, {
          name: q.name,
          totalWaitMs: 0,
          count: 0,
          violations: 0,
          walkaways: 0,
        });
      }
      svcMap.set(svc.id, {
        id: svc.id,
        name: svc.name,
        totalWaitMs: 0,
        count: 0,
        violations: 0,
        walkaways: 0,
        queues: qMap,
      });
    }

    // Chart buckets are built first so each visit can be dropped into one as it
    // streams past: hourly for a single day, monthly for long ranges, else daily.
    const endCalcDate = endDate || new Date();
    const diffTime = Math.abs(endCalcDate.getTime() - startDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const isSingleDay =
      timeframe === 'today' || diffTime <= 24 * 60 * 60 * 1000 + 1000;
    const isMonthlyView =
      timeframe === 'year' ||
      timeframe === '1y' ||
      (timeframe === 'all' && diffDays > 90) ||
      (timeframe === 'custom' && diffDays > 90);

    interface ChartBucket {
      timeLabel: string;
      actualVisits: number;
      scheduledBookings: number;
      volume: number;
      waitTimeSum: number;
      waitCount: number;
    }
    const emptyBucket = (timeLabel: string): ChartBucket => ({
      timeLabel,
      actualVisits: 0,
      scheduledBookings: 0,
      volume: 0,
      waitTimeSum: 0,
      waitCount: 0,
    });
    const buckets = new Map<string | number, ChartBucket>();
    let bucketKeyOf: (d: Date) => string | number;

    if (isSingleDay) {
      for (let i = 0; i < 24; i++) buckets.set(i, emptyBucket(`${i}:00`));
      bucketKeyOf = (d) => parseInt(formatInTimeZone(d, resolvedTz, 'H'), 10);
    } else if (isMonthlyView) {
      const curMonth = toZonedTime(startDate, resolvedTz);
      curMonth.setDate(1);
      curMonth.setHours(0, 0, 0, 0);
      const endMonth = toZonedTime(endCalcDate, resolvedTz);
      endMonth.setDate(1);
      endMonth.setHours(0, 0, 0, 0);
      while (curMonth <= endMonth) {
        const utcDate = fromZonedTime(curMonth, resolvedTz);
        buckets.set(
          formatInTimeZone(utcDate, resolvedTz, 'yyyy-MM'),
          emptyBucket(formatInTimeZone(utcDate, resolvedTz, 'MMM yyyy')),
        );
        curMonth.setMonth(curMonth.getMonth() + 1);
      }
      bucketKeyOf = (d) => formatInTimeZone(d, resolvedTz, 'yyyy-MM');
    } else {
      const cur = toZonedTime(startDate, resolvedTz);
      cur.setHours(0, 0, 0, 0);
      const endZoned = toZonedTime(endCalcDate, resolvedTz);
      endZoned.setHours(0, 0, 0, 0);
      const showDayOfWeek = timeframe === '7d' || timeframe === 'week';
      while (cur <= endZoned) {
        const utcDate = fromZonedTime(cur, resolvedTz);
        buckets.set(
          formatInTimeZone(utcDate, resolvedTz, 'yyyy-MM-dd'),
          emptyBucket(
            formatInTimeZone(
              utcDate,
              resolvedTz,
              showDayOfWeek ? 'EEE d' : 'MMM d',
            ),
          ),
        );
        cur.setDate(cur.getDate() + 1);
      }
      bucketKeyOf = (d) => formatInTimeZone(d, resolvedTz, 'yyyy-MM-dd');
    }

    // Heatmap: 0 = Sunday ... 6 = Saturday, by hour.
    const heatmapMatrix = Array(7)
      .fill(0)
      .map(() => Array(24).fill(0));

    const reviews: any[] = [];

    const processVisit = (t: any) => {
      const isWalkaway = ['NO_SHOW', 'CANCELLED', 'MISSED'].includes(
        t.currentState,
      );
      const isCompleted = t.currentState === 'COMPLETED';

      // 1. Resolve Arrival
      const arrival =
        t.waitingStart || t.checkInTime || t.actualArrival || t.createdAt;
      t._resolvedArrival = arrival;

      // 2. Resolve Service Start with step fallback
      let resolvedServiceStart = t.serviceStart;
      if (!resolvedServiceStart && t.visitSteps && t.visitSteps.length > 0) {
        const sortedSteps = [...t.visitSteps].sort(
          (a, b) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0),
        );
        const firstActivated = sortedSteps.find(
          (s) => s.activatedAt,
        )?.activatedAt;
        if (firstActivated) {
          resolvedServiceStart = firstActivated;
        }
      }

      // 3. Resolve Completed At with step fallback
      let resolvedCompletedAt = t.completedAt || t.serviceEnd;
      if (
        !resolvedCompletedAt &&
        isCompleted &&
        t.visitSteps &&
        t.visitSteps.length > 0
      ) {
        const lastCompleted = [...t.visitSteps]
          .reverse()
          .find((s) => s.completedAt)?.completedAt;
        if (lastCompleted) {
          resolvedCompletedAt = lastCompleted;
        }
      }

      // If completed but no serviceStart, fallback intelligently
      if (isCompleted && !resolvedServiceStart) {
        if (resolvedCompletedAt && arrival && resolvedCompletedAt > arrival) {
          resolvedServiceStart = arrival;
        } else if (resolvedCompletedAt) {
          resolvedServiceStart = new Date(
            resolvedCompletedAt.getTime() - 60000,
          );
        }
      }
      t._resolvedServiceStart = resolvedServiceStart;
      t._resolvedCompletedAt = resolvedCompletedAt;

      // Wait Time calculation
      let waitMs = 0;
      let hasWait = false;
      if (resolvedServiceStart && arrival && !isWalkaway) {
        waitMs = Math.max(
          0,
          resolvedServiceStart.getTime() - arrival.getTime(),
        );
        hasWait = true;
        computedWaitTimeSecs += Math.round(waitMs / 1000);
        computedWaitCount++;
        if (waitMs > SLA_THRESHOLD_MINS * 60000) {
          computedSlaViolations++;
        }
      }

      // Service Time calculation
      let serviceMs = 0;
      let hasService = false;
      if (isCompleted && resolvedCompletedAt && resolvedServiceStart) {
        serviceMs = Math.max(
          0,
          resolvedCompletedAt.getTime() - resolvedServiceStart.getTime(),
        );
        if (serviceMs < 30000) {
          serviceMs = 60000;
        }
        hasService = true;
        computedServiceTimeSecs += Math.round(serviceMs / 1000);
        computedServiceCount++;
      }

      // Populate Service and Queue metrics
      if (t.service) {
        if (!svcMap.has(t.service.id)) {
          svcMap.set(t.service.id, {
            id: t.service.id,
            name: t.service.name,
            totalWaitMs: 0,
            count: 0,
            violations: 0,
            walkaways: 0,
            queues: new Map(),
          });
        }
        const svcEntry = svcMap.get(t.service.id)!;
        svcEntry.count++;
        if (hasWait) svcEntry.totalWaitMs += waitMs;
        if (hasWait && waitMs > SLA_THRESHOLD_MINS * 60000)
          svcEntry.violations++;
        if (isWalkaway) svcEntry.walkaways++;

        if (t.queue) {
          if (!svcEntry.queues.has(t.queue.id)) {
            svcEntry.queues.set(t.queue.id, {
              name: t.queue.name,
              totalWaitMs: 0,
              count: 0,
              violations: 0,
              walkaways: 0,
            });
          }
          const qEntry = svcEntry.queues.get(t.queue.id)!;
          qEntry.count++;
          if (hasWait) qEntry.totalWaitMs += waitMs;
          if (hasWait && waitMs > SLA_THRESHOLD_MINS * 60000)
            qEntry.violations++;
          if (isWalkaway) qEntry.walkaways++;
        }
      }

      // Operator Attribution
      let operatorUserId: string | null = null;
      let operatorEmail: string | null = null;
      let operatorName: string | null = null;
      let operatorRole: string = 'STAFF';

      if (t.operatorUser?.id) {
        operatorUserId = t.operatorUser.id;
        operatorEmail = t.operatorUser.email;
        operatorName =
          t.operatorUser.name ||
          (t.operatorUser.personalSettings?.firstName
            ? `${t.operatorUser.personalSettings.firstName} ${t.operatorUser.personalSettings.lastName || ''}`.trim()
            : null);
        operatorRole = t.operatorUser.role || 'STAFF';
      } else if (t.staff?.id) {
        operatorUserId = t.staff.userId || t.staff.id;
        operatorEmail = t.staff.email;
        operatorName = t.staff.name;
        operatorRole = 'STAFF';
      } else if (t.operatorId) {
        const matched =
          workspaceUsers.find((u) => u.id === t.operatorId) ||
          workspaceStaff.find(
            (s) => s.id === t.operatorId || s.userId === t.operatorId,
          );
        if (matched) {
          operatorUserId =
            'userId' in matched && matched.userId ? matched.userId : matched.id;
          operatorEmail = matched.email;
          operatorName = matched.name;
          operatorRole = 'role' in matched ? (matched as any).role : 'STAFF';
        }
      } else if (t.assignedStaffId) {
        const matched =
          workspaceStaff.find(
            (s) => s.id === t.assignedStaffId || s.userId === t.assignedStaffId,
          ) || workspaceUsers.find((u) => u.id === t.assignedStaffId);
        if (matched) {
          operatorUserId =
            'userId' in matched && matched.userId ? matched.userId : matched.id;
          operatorEmail = matched.email;
          operatorName = matched.name;
          operatorRole = 'role' in matched ? (matched as any).role : 'STAFF';
        }
      }

      if (!operatorUserId && t.visitSteps && t.visitSteps.length > 0) {
        const stepWithActor = t.visitSteps.find(
          (s: any) =>
            (s.assignedStaffId && s.assignedStaffId !== 'SYSTEM') ||
            (s.lastRedeemedBy && s.lastRedeemedBy !== 'SYSTEM'),
        );
        const actorId =
          stepWithActor?.assignedStaffId || stepWithActor?.lastRedeemedBy;
        if (actorId) {
          const matched =
            workspaceUsers.find((u) => u.id === actorId) ||
            workspaceStaff.find(
              (s) => s.id === actorId || s.userId === actorId,
            );
          if (matched) {
            operatorUserId =
              'userId' in matched && matched.userId
                ? matched.userId
                : matched.id;
            operatorEmail = matched.email;
            operatorName = matched.name;
            operatorRole = 'role' in matched ? (matched as any).role : 'STAFF';
          }
        }
      }

      // If there's only 1 active workspace user/admin and the visit was completed, attribute to that primary operator
      if (
        !operatorUserId &&
        workspaceUsers.length === 1 &&
        (isCompleted || hasService || hasWait)
      ) {
        const primary = workspaceUsers[0];
        operatorUserId = primary.id;
        operatorEmail = primary.email;
        operatorName = primary.name;
        operatorRole = primary.role;
      }

      if (operatorUserId) {
        if (!operatorStats.has(operatorUserId)) {
          const fallbackName =
            operatorName ||
            (operatorEmail ? operatorEmail.split('@')[0] : 'Operator');
          operatorStats.set(operatorUserId, {
            id: operatorUserId,
            staffId: undefined,
            email: operatorEmail || `${operatorUserId}@workspace`,
            name: fallbackName,
            role: operatorRole,
            title: operatorRole,
            status: 'ACTIVE',
            served: 0,
            serviceTimeMs: 0,
            ratingSum: 0,
            ratingCount: 0,
            noShows: 0,
          });
        }

        const stats = operatorStats.get(operatorUserId)!;
        if (isCompleted || hasService) {
          stats.served++;
          stats.serviceTimeMs += serviceMs;
          if (t.rating) {
            stats.ratingSum += t.rating;
            stats.ratingCount++;
          }
        }
        if (isWalkaway) {
          stats.noShows++;
        }
      }

      // ---- Heatmap, chart bucket and review for this visit ----
      const actual = isActualVisit(t);
      const opTime = actual
        ? getActualVisitTime(t)
        : getScheduledBookingTime(t);
      const zoned = toZonedTime(opTime, resolvedTz);
      heatmapMatrix[zoned.getDay()][zoned.getHours()]++;

      const bucket = buckets.get(bucketKeyOf(opTime));
      if (bucket) {
        if (actual) {
          bucket.actualVisits++;
          bucket.volume++;
          const sStart = t.serviceStart || t._resolvedServiceStart;
          const wStart = t.waitingStart || t._resolvedArrival || opTime;
          if (sStart && sStart >= wStart) {
            bucket.waitTimeSum += (sStart.getTime() - wStart.getTime()) / 60000;
            bucket.waitCount++;
          }
        } else if (isScheduledBooking(t)) {
          bucket.scheduledBookings++;
        }
      }

      if (t.rating !== null && t.rating !== undefined) {
        let opName = 'Operator';
        if (t.operatorUser?.name) {
          opName = t.operatorUser.name;
        } else if (t.operatorUser?.personalSettings?.fullName) {
          // The profile page stores the display name as personalSettings.fullName.
          opName = t.operatorUser.personalSettings.fullName;
        } else if (t.operatorUser?.personalSettings?.firstName) {
          opName =
            `${t.operatorUser.personalSettings.firstName} ${t.operatorUser.personalSettings.lastName || ''}`.trim();
        } else if (t.operatorUser?.email) {
          opName = t.operatorUser.email.split('@')[0];
        } else if (t.staff?.name) {
          opName = t.staff.name;
        } else if (workspaceUsers.length === 1) {
          opName =
            workspaceUsers[0].name || workspaceUsers[0].email.split('@')[0];
        }
        reviews.push({
          id: t.id,
          displayId: t.displayId,
          customerName: t.customer?.name || 'Guest',
          serviceName: t.service?.name || 'General Service',
          queueName: t.queue?.name || 'Queue',
          operatorName: opName,
          rating: t.rating,
          feedbackText: t.feedbackText,
          date: t.completedAt || t.createdAt,
        });
      }
    };

    const PAGE_SIZE = 2000;
    let afterId: string | undefined;
    for (;;) {
      const page = await this.prisma.visit.findMany({
        where: visitWhere,
        select: visitSelect,
        orderBy: { id: 'asc' },
        take: PAGE_SIZE,
        ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}),
      });
      for (const visit of page) processVisit(visit);
      if (page.length < PAGE_SIZE) break;
      afterId = page[page.length - 1].id;
    }

    const finalWaitTimeCount =
      computedWaitCount > 0
        ? computedWaitCount
        : Number(rawStats.wait_time_count ?? 0);
    const finalWaitTimeSecs =
      computedWaitCount > 0
        ? computedWaitTimeSecs
        : Number(rawStats.total_wait_time_secs ?? 0);
    const finalServiceTimeCount =
      computedServiceCount > 0
        ? computedServiceCount
        : Number(rawStats.service_time_count ?? 0);
    const finalServiceTimeSecs =
      computedServiceCount > 0
        ? computedServiceTimeSecs
        : Number(rawStats.total_service_time_secs ?? 0);
    const finalSlaViolations =
      computedWaitCount > 0
        ? computedSlaViolations
        : Number(rawStats.sla_violations ?? 0);

    const totalServed = Math.max(
      totalCompleted,
      finalWaitTimeCount,
      finalServiceTimeCount,
    );
    const averageWaitTimeMins =
      finalWaitTimeCount > 0
        ? Math.round(finalWaitTimeSecs / finalWaitTimeCount / 60)
        : 0;
    const averageServiceTimeMins =
      finalServiceTimeCount > 0
        ? Math.max(
            1,
            Math.round(finalServiceTimeSecs / finalServiceTimeCount / 60),
          )
        : 0;
    const csatScore =
      ratingCount > 0 ? Number((totalRating / ratingCount).toFixed(1)) : 0;
    const denominator =
      totalVisitsCount > 0 ? totalVisitsCount : totalCompleted + totalMissed;
    const dropOffRate =
      denominator > 0 ? Math.round((totalMissed / denominator) * 100) : 0;

    const chartData = Array.from(buckets.values()).map((d) => ({
      timeLabel: d.timeLabel,
      volume: d.volume,
      actualVisits: d.actualVisits,
      scheduledBookings: d.scheduledBookings,
      avgWaitTime:
        d.waitCount > 0 ? Math.floor(d.waitTimeSum / d.waitCount) : 0,
    }));

    const heatmapData = {
      matrix: heatmapMatrix,
      maxValue: Math.max(1, ...heatmapMatrix.flat()),
    };

    const staffPerformance = Array.from(operatorStats.values())
      .map((op) => ({
        id: op.id,
        name: op.name,
        email: op.email,
        role: op.role,
        title: op.title,
        status: op.status,
        served: op.served,
        noShows: op.noShows,
        csat:
          op.ratingCount > 0
            ? Number((op.ratingSum / op.ratingCount).toFixed(1))
            : 0,
        avgServiceTimeMins:
          op.served > 0
            ? Math.max(1, Math.round(op.serviceTimeMs / op.served / 60000))
            : 0,
      }))
      .sort((a, b) => {
        if (b.served !== a.served) return b.served - a.served;
        if (b.csat !== a.csat) return b.csat - a.csat;
        return a.name.localeCompare(b.name);
      });

    const servicePerformance = Array.from(svcMap.values())
      .filter((s) => !(s.name === 'Archived Services' && s.count === 0))
      .map((s) => ({
        ...s,
        avgMins:
          s.count > 0 && s.totalWaitMs > 0
            ? Math.round(s.totalWaitMs / s.count / 60000)
            : null,
        queues: Array.from(s.queues.values()).map((q) => ({
          ...q,
          avgMins:
            q.count > 0 && q.totalWaitMs > 0
              ? Math.round(q.totalWaitMs / q.count / 60000)
              : null,
        })),
      }));

    const customerReviews = reviews
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, reviewLimit);

    return {
      kpis: {
        totalVisits: totalVisitsCount,
        totalScheduled: totalScheduledCount,
        totalServed,
        totalCompleted,
        totalCancelled,
        totalNoShow,
        averageWaitTimeMins,
        averageServiceTimeMins,
        dropOffRate,
        csatScore,
        slaViolations: finalSlaViolations,
      },
      chartData,
      heatmapData,
      staffPerformance,
      servicePerformance,
      customerReviews,
    };
  }

  async exportAnalyticsCSV(
    tenantId: string,
    timeframe: string,
    tz: string,
    startDate?: string,
    endDate?: string,
    locationId?: string,
    scopeLocationIds?: string[],
  ) {
    const data = await this.getDashboardAnalytics(
      tenantId,
      timeframe,
      tz,
      startDate,
      endDate,
      locationId,
      Number.POSITIVE_INFINITY,
      scopeLocationIds,
    );

    // CSV generator
    const lines: string[] = [];
    lines.push('Qmova Analytics Export');
    lines.push(`Timeframe: ${timeframe}`);
    if (locationId && locationId !== 'all') {
      lines.push(`Location ID: ${locationId}`);
    }
    lines.push('');

    lines.push('--- Key Performance Indicators ---');
    lines.push('Metric,Value');
    lines.push(`Total Visits,${data.kpis.totalVisits}`);
    lines.push(`Total Scheduled Bookings,${data.kpis.totalScheduled || 0}`);
    lines.push(`Total Served,${data.kpis.totalServed}`);
    lines.push(`Total Completed,${data.kpis.totalCompleted}`);
    lines.push(`Total Cancelled,${data.kpis.totalCancelled}`);
    lines.push(`Total No-Shows,${data.kpis.totalNoShow}`);
    lines.push(`Average Wait Time (mins),${data.kpis.averageWaitTimeMins}`);
    lines.push(
      `Average Service Time (mins),${data.kpis.averageServiceTimeMins}`,
    );
    lines.push(`Left without being helped (%),${data.kpis.dropOffRate}`);
    lines.push(`CSAT Score,${data.kpis.csatScore}`);
    lines.push(`Waited too long,${data.kpis.slaViolations}`);
    lines.push('');

    lines.push('--- Operator Performance ---');
    lines.push('Name,Served,No-Shows,CSAT,Avg Service Time (mins)');
    data.staffPerformance.forEach((op) => {
      lines.push(
        `"${(op.name || 'Unknown').replace(/"/g, '""')}",${op.served},${op.noShows},${op.csat},${op.avgServiceTimeMins}`,
      );
    });
    lines.push('');

    lines.push('--- Service Performance ---');
    lines.push('Service,Visits,Avg Wait Time (mins)');
    data.servicePerformance.forEach((s: any) => {
      lines.push(
        `"${(s.name || 'Service').replace(/"/g, '""')}",${s.count || 0},${s.avgMins ?? 0}`,
      );
    });
    lines.push('');

    if (data.customerReviews && data.customerReviews.length > 0) {
      lines.push('--- Customer Reviews & Feedback ---');
      lines.push('Date,Ticket,Customer,Service,Operator,Rating,Feedback');
      data.customerReviews.forEach((r: any) => {
        lines.push(
          `"${new Date(r.date).toISOString()}","${r.displayId || ''}","${(r.customerName || '').replace(/"/g, '""')}","${(r.serviceName || '').replace(/"/g, '""')}","${(r.operatorName || '').replace(/"/g, '""')}",${r.rating},"${(r.feedbackText || '').replace(/"/g, '""')}"`,
        );
      });
    }

    return lines.join('\n');
  }

  async getPortalFunnelMetrics(
    tenantId: string,
    days = 30,
    locationIds?: string[],
  ) {
    const clampedDays = Math.min(Math.max(1, Number(days) || 30), 365);
    const since = new Date(Date.now() - clampedDays * 86400 * 1000);
    const rows =
      (await this.prisma.portalEvent?.findMany?.({
        where: {
          tenantId,
          createdAt: { gte: since },
          ...(locationIds && { locationId: { in: locationIds } }),
        },
        select: {
          sessionId: true,
          eventType: true,
          hasGeolocation: true,
          deviceType: true,
          locationId: true,
        },
      })) || [];

    const byEvent = new Map<string, Set<string>>();
    const geoSessions = new Set<string>();
    const devices = new Map<string, number>();

    for (const r of rows) {
      if (!byEvent.has(r.eventType)) byEvent.set(r.eventType, new Set());
      byEvent.get(r.eventType)!.add(r.sessionId);
      if (r.hasGeolocation) geoSessions.add(r.sessionId);
      if (r.deviceType) {
        devices.set(r.deviceType, (devices.get(r.deviceType) || 0) + 1);
      }
    }

    const views = byEvent.get('PORTAL_VIEW')?.size || 0;
    const locations = byEvent.get('LOCATION_SELECTED')?.size || 0;
    const services = byEvent.get('SERVICE_SELECTED')?.size || 0;
    const otpRequested = byEvent.get('OTP_REQUESTED')?.size || 0;
    const completed = byEvent.get('BOOKING_COMPLETED')?.size || 0;
    const checkins = byEvent.get('CHECKIN_CONFIRMED')?.size || 0;

    return {
      windowDays: clampedDays,
      totalEvents: rows.length,
      steps: {
        views,
        locations,
        services,
        otpRequested,
        completed,
        checkins,
      },
      geolocationSessions: geoSessions.size,
      geolocationSharePct:
        views > 0 ? Math.round((geoSessions.size / views) * 1000) / 10 : 0,
      conversionRatePct:
        views > 0 ? Math.round((completed / views) * 1000) / 10 : 0,
      devices: Object.fromEntries(devices.entries()),
    };
  }
}
