import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  computeNumericStats,
  NumericStats,
  resolveIndustryMeta,
  resolveTenantCountry,
} from './super-admin.taxonomy';

export interface DeepAnalyticsQuery {
  startDate?: string;
  endDate?: string;
  granularity?: 'day' | 'week' | 'month';
  industry?: string;
  subIndustry?: string;
  country?: string;
}

const PAID_TX_STATUSES = ['COMPLETE', 'SUCCESS', 'SUCCEEDED', 'PAID'];
const CUSTOMER_SIDE_SOURCES = new Set(['WEBSITE', 'WHATSAPP', 'QR', 'KIOSK']);
const WA_CHANNELS = new Set(['WHATSAPP_META', 'WHATSAPP_EVO']);
const MAX_VALID_WAIT_MINS = 720; // Clamp extreme unclosed tickets >12h out of wait stats

interface BucketAccum {
  key: string;
  label: string;
  activeTenantIds: Set<string>;
  newTenants: number;
  activeStaffIds: Set<string>;
  totalVisits: number;
  customerSideVisits: number;
  staffSideVisits: number;
  appointments: number;
  whatsappMessages: number;
  emailMessages: number;
  webPushMessages: number;
  whatsappCostUsd: number;
  emailCostUsd: number;
  aiCostUsd: number;
  revenueMajor: number;
  waitSamples: number[];
}

function createEmptyBucket(key: string, label: string): BucketAccum {
  return {
    key,
    label,
    activeTenantIds: new Set<string>(),
    newTenants: 0,
    activeStaffIds: new Set<string>(),
    totalVisits: 0,
    customerSideVisits: 0,
    staffSideVisits: 0,
    appointments: 0,
    whatsappMessages: 0,
    emailMessages: 0,
    webPushMessages: 0,
    whatsappCostUsd: 0,
    emailCostUsd: 0,
    aiCostUsd: 0,
    revenueMajor: 0,
    waitSamples: [],
  };
}

function getBucketKeyAndLabel(
  date: Date,
  granularity: 'day' | 'week' | 'month',
): { key: string; label: string } {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = d.getUTCDate();

  if (granularity === 'month') {
    const key = `${year}-${String(month + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    });
    return { key, label };
  }

  if (granularity === 'week') {
    const utcDay = d.getUTCDay();
    const mondayOffset = utcDay === 0 ? -6 : 1 - utcDay;
    const monday = new Date(Date.UTC(year, month, day + mondayOffset));
    const key = monday.toISOString().slice(0, 10);
    const label = monday.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    return { key, label };
  }

  const key = d.toISOString().slice(0, 10);
  const label = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return { key, label };
}

function buildChronologicalBuckets(
  start: Date,
  end: Date,
  granularity: 'day' | 'week' | 'month',
): Map<string, BucketAccum> {
  const map = new Map<string, BucketAccum>();
  const cursor = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()),
  );
  const endTs = end.getTime();

  let guard = 0;
  while (cursor.getTime() <= endTs && guard < 400) {
    guard++;
    const { key, label } = getBucketKeyAndLabel(cursor, granularity);
    if (!map.has(key)) {
      map.set(key, createEmptyBucket(key, label));
    }
    if (granularity === 'month') {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    } else if (granularity === 'week') {
      cursor.setUTCDate(cursor.getUTCDate() + 7);
    } else {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  return map;
}

function toMajorAmount(
  minorAmount: number,
  currency: string,
  reportingCurrency: string,
  usdToReportingRate: number,
): number {
  const major = (Number(minorAmount) || 0) / 100;
  const upper = (currency || reportingCurrency).toUpperCase();
  if (upper === reportingCurrency) return major;
  if (upper === 'USD') return major * usdToReportingRate;
  // Reasonable static fallback conversions for INR / EUR / GBP when multi-currency totals are combined
  if (upper === 'INR') return (major / 84) * usdToReportingRate;
  if (upper === 'EUR') return major * 1.08 * usdToReportingRate;
  if (upper === 'GBP') return major * 1.27 * usdToReportingRate;
  return major;
}

function computeWaitMins(visit: {
  createdAt: Date;
  actualArrival: Date | null;
  checkInTime: Date | null;
  waitingStart: Date | null;
  serviceStart: Date | null;
  completedAt: Date | null;
  currentState: string;
}): number | null {
  const endRef =
    visit.serviceStart ||
    (visit.currentState === 'COMPLETED' ? visit.completedAt : null);
  if (!endRef) return null;
  const startRef =
    visit.waitingStart ||
    visit.checkInTime ||
    visit.actualArrival ||
    visit.createdAt;
  const diffMins =
    (new Date(endRef).getTime() - new Date(startRef).getTime()) / 60000;
  if (
    !Number.isFinite(diffMins) ||
    diffMins < 0 ||
    diffMins > MAX_VALID_WAIT_MINS
  ) {
    return null;
  }
  return Math.round(diffMins * 100) / 100;
}

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

function round4(val: number): number {
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

@Injectable()
export class SuperAdminAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDeepAnalytics(query: DeepAnalyticsQuery) {
    const reportingCurrency = (
      process.env.PLATFORM_REPORTING_CURRENCY || 'ZAR'
    ).toUpperCase();
    const usdToReportingRate = Number(process.env.USD_TO_ZAR_RATE || 18.5);

    const endDate = query.endDate ? new Date(query.endDate) : new Date();
    if (!query.endDate) {
      endDate.setUTCHours(23, 59, 59, 999);
    } else {
      endDate.setUTCHours(23, 59, 59, 999);
    }

    const defaultStart = new Date(endDate.getTime() - 29 * 24 * 60 * 60 * 1000);
    const startDate = query.startDate
      ? new Date(query.startDate)
      : defaultStart;
    startDate.setUTCHours(0, 0, 0, 0);

    const safeStart =
      startDate.getTime() <= endDate.getTime() ? startDate : defaultStart;
    const spanMs = Math.max(
      24 * 60 * 60 * 1000,
      endDate.getTime() - safeStart.getTime(),
    );
    const prevEndDate = new Date(safeStart.getTime() - 1);
    const prevStartDate = new Date(prevEndDate.getTime() - spanMs);

    const spanDays = spanMs / (24 * 60 * 60 * 1000);
    const granularity: 'day' | 'week' | 'month' =
      query.granularity ||
      (spanDays > 120 ? 'month' : spanDays > 45 ? 'week' : 'day');

    // 1. Load full tenant cohort + taxonomy metadata once
    const rawTenants = await this.prisma.tenant.findMany({
      select: {
        id: true,
        name: true,
        subdomain: true,
        businessType: true,
        operatingCountries: true,
        whatsappPhone: true,
        whatsappConnected: true,
        createdAt: true,
        locations: { select: { timezone: true } },
        subscriptions: {
          select: {
            status: true,
            planId: true,
            billingInterval: true,
            plan: {
              select: {
                id: true,
                name: true,
                type: true,
                price: true,
                annualPrice: true,
                currency: true,
              },
            },
          },
        },
        _count: {
          select: {
            staffMembers: true,
            users: true,
          },
        },
      },
    });

    const enrichedTenants = rawTenants.map((t) => {
      const industryMeta = resolveIndustryMeta(t.businessType);
      const country = resolveTenantCountry({
        operatingCountries: t.operatingCountries,
        whatsappPhone: t.whatsappPhone,
        timezones: t.locations.map((l) => l.timezone),
      });
      return {
        ...t,
        industryMeta,
        country,
      };
    });

    // Build filter catalog from all tenants before applying filters
    const industryCountMap = new Map<
      string,
      { key: string; label: string; count: number }
    >();
    const subIndustryCountMap = new Map<
      string,
      { key: string; label: string; industryKey: string; count: number }
    >();
    const countryCountMap = new Map<
      string,
      { code: string; name: string; count: number }
    >();

    for (const t of enrichedTenants) {
      const ind = industryCountMap.get(t.industryMeta.industryKey) || {
        key: t.industryMeta.industryKey,
        label: t.industryMeta.industryLabel,
        count: 0,
      };
      ind.count++;
      industryCountMap.set(ind.key, ind);

      const sub = subIndustryCountMap.get(t.industryMeta.subIndustryKey) || {
        key: t.industryMeta.subIndustryKey,
        label: t.industryMeta.subIndustryLabel,
        industryKey: t.industryMeta.industryKey,
        count: 0,
      };
      sub.count++;
      subIndustryCountMap.set(sub.key, sub);

      const cty = countryCountMap.get(t.country.code) || {
        code: t.country.code,
        name: t.country.name,
        count: 0,
      };
      cty.count++;
      countryCountMap.set(cty.code, cty);
    }

    const filterInd = query.industry?.trim().toLowerCase();
    const filterSub = query.subIndustry?.trim().toLowerCase();
    const filterCountry = query.country?.trim().toUpperCase();

    const filteredTenants = enrichedTenants.filter((t) => {
      if (filterInd && filterInd !== 'all') {
        if (t.industryMeta.industryKey.toLowerCase() !== filterInd)
          return false;
      }
      if (filterSub && filterSub !== 'all') {
        if (t.industryMeta.subIndustryKey.toLowerCase() !== filterSub) {
          return false;
        }
      }
      if (filterCountry && filterCountry !== 'ALL') {
        if (t.country.code.toUpperCase() !== filterCountry) return false;
      }
      return true;
    });

    const tenantMap = new Map(filteredTenants.map((t) => [t.id, t]));
    const tenantIds = filteredTenants.map((t) => t.id);

    if (tenantIds.length === 0) {
      return this.buildEmptyResponse({
        startDate: safeStart,
        endDate,
        prevStartDate,
        prevEndDate,
        granularity,
        reportingCurrency,
        usdToReportingRate,
        industries: Array.from(industryCountMap.values()),
        subIndustries: Array.from(subIndustryCountMap.values()),
        countries: Array.from(countryCountMap.values()),
      });
    }

    // 2. Fetch scalar slices across [prevStartDate, endDate] in parallel
    const [
      visits,
      appointments,
      notifications,
      transactions,
      paidInvoices,
      copilotMsgs,
      services,
      staffRows,
    ] = await Promise.all([
      this.prisma.visit.findMany({
        where: {
          tenantId: { in: tenantIds },
          createdAt: { gte: prevStartDate, lte: endDate },
        },
        select: {
          id: true,
          tenantId: true,
          source: true,
          serviceId: true,
          assignedStaffId: true,
          operatorId: true,
          customerId: true,
          currentState: true,
          slaStatus: true,
          createdAt: true,
          actualArrival: true,
          checkInTime: true,
          waitingStart: true,
          serviceStart: true,
          completedAt: true,
        },
      }),
      this.prisma.appointment.findMany({
        where: {
          tenantId: { in: tenantIds },
          createdAt: { gte: prevStartDate, lte: endDate },
        },
        select: {
          id: true,
          tenantId: true,
          serviceId: true,
          staffId: true,
          bookingSource: true,
          status: true,
          createdAt: true,
        },
      }),
      this.prisma.notificationLog.findMany({
        where: {
          tenantId: { in: tenantIds },
          createdAt: { gte: prevStartDate, lte: endDate },
        },
        select: {
          tenantId: true,
          ticketId: true,
          channel: true,
          status: true,
          estimatedCostUsd: true,
          createdAt: true,
        },
      }),
      this.prisma.transaction.findMany({
        where: {
          tenantId: { in: tenantIds },
          status: { in: PAID_TX_STATUSES },
          createdAt: { gte: prevStartDate, lte: endDate },
        },
        select: {
          tenantId: true,
          amount: true,
          currency: true,
          createdAt: true,
        },
      }),
      this.prisma.invoice.findMany({
        where: {
          tenantId: { in: tenantIds },
          status: 'PAID',
          createdAt: { gte: prevStartDate, lte: endDate },
        },
        select: {
          tenantId: true,
          amount: true,
          currency: true,
          createdAt: true,
        },
      }),
      this.prisma.copilotMessage.findMany({
        where: {
          role: 'assistant',
          createdAt: { gte: prevStartDate, lte: endDate },
          thread: { tenantId: { in: tenantIds } },
        },
        select: {
          inputTokens: true,
          outputTokens: true,
          estimatedCostUsd: true,
          createdAt: true,
          thread: { select: { tenantId: true } },
        },
      }),
      this.prisma.service.findMany({
        where: { tenantId: { in: tenantIds } },
        select: { id: true, name: true, tenantId: true },
      }),
      this.prisma.staff.findMany({
        where: { tenantId: { in: tenantIds } },
        select: { id: true, tenantId: true, status: true },
      }),
    ]);

    const serviceNameById = new Map(services.map((s) => [s.id, s.name]));
    const currentStartTs = safeStart.getTime();
    const isCurrentPeriod = (d: Date) => d.getTime() >= currentStartTs;

    // Initialize timeseries buckets for current and previous periods
    const currentBuckets = buildChronologicalBuckets(
      safeStart,
      endDate,
      granularity,
    );
    const prevBuckets = buildChronologicalBuckets(
      prevStartDate,
      prevEndDate,
      granularity,
    );

    const getTargetBucket = (d: Date): BucketAccum | undefined => {
      const targetMap = isCurrentPeriod(d) ? currentBuckets : prevBuckets;
      const { key } = getBucketKeyAndLabel(d, granularity);
      let b = targetMap.get(key);
      if (!b) {
        const { label } = getBucketKeyAndLabel(d, granularity);
        b = createEmptyBucket(key, label);
        targetMap.set(key, b);
      }
      return b;
    };

    // Per-tenant & cross-dimensional accumulators (for current period)
    interface TenantAccum {
      active: boolean;
      visitsCount: number;
      customerSideVisits: number;
      staffSideVisits: number;
      appointmentsCount: number;
      waMessages: number;
      emailMessages: number;
      webPushMessages: number;
      waTicketIds: Set<string>;
      aiTokens: number;
      aiRequests: number;
      waMetaCostUsd: number;
      waEvoCount: number;
      emailCostUsd: number;
      aiCostUsd: number;
      revenueMajor: number;
      waitMins: number[];
    }

    const tenantAccum = new Map<string, TenantAccum>();
    for (const t of filteredTenants) {
      tenantAccum.set(t.id, {
        active: false,
        visitsCount: 0,
        customerSideVisits: 0,
        staffSideVisits: 0,
        appointmentsCount: 0,
        waMessages: 0,
        emailMessages: 0,
        webPushMessages: 0,
        waTicketIds: new Set<string>(),
        aiTokens: 0,
        aiRequests: 0,
        waMetaCostUsd: 0,
        waEvoCount: 0,
        emailCostUsd: 0,
        aiCostUsd: 0,
        revenueMajor: 0,
        waitMins: [],
      });
    }

    const sourceCounts = new Map<string, number>();
    const serviceUsageMap = new Map<
      string,
      {
        name: string;
        visitsCount: number;
        appointmentsCount: number;
        completedCount: number;
        waits: number[];
        tenantIds: Set<string>;
      }
    >();

    const allCurrentWaits: number[] = [];
    const allPrevWaits: number[] = [];
    let currentCompletedVisits = 0;
    let currentSlaCompliant = 0;
    let currentSlaTotal = 0;
    let currentVisitsTotal = 0;
    let prevVisitsTotal = 0;
    let currentCustomerSideVisits = 0;
    let currentStaffSideVisits = 0;
    let prevCustomerSideVisits = 0;
    const currentActiveTenantIds = new Set<string>();
    const prevActiveTenantIds = new Set<string>();
    const currentActiveStaffIds = new Set<string>();
    const prevActiveStaffIds = new Set<string>();

    // Count new tenant registrations per bucket
    for (const t of filteredTenants) {
      if (t.createdAt >= prevStartDate && t.createdAt <= endDate) {
        const b = getTargetBucket(t.createdAt);
        if (b) b.newTenants++;
      }
    }

    // Process visits
    for (const v of visits) {
      const b = getTargetBucket(v.createdAt);
      const isCurr = isCurrentPeriod(v.createdAt);
      const isCustomerSide = CUSTOMER_SIDE_SOURCES.has(v.source);
      const waitMins = computeWaitMins(v);
      const staffActorId = v.assignedStaffId || v.operatorId;

      if (b) {
        b.totalVisits++;
        b.activeTenantIds.add(v.tenantId);
        if (staffActorId) b.activeStaffIds.add(staffActorId);
        if (isCustomerSide) b.customerSideVisits++;
        else b.staffSideVisits++;
        if (waitMins !== null) b.waitSamples.push(waitMins);
      }

      if (!isCurr) {
        prevVisitsTotal++;
        prevActiveTenantIds.add(v.tenantId);
        if (staffActorId) prevActiveStaffIds.add(staffActorId);
        if (isCustomerSide) prevCustomerSideVisits++;
        if (waitMins !== null) allPrevWaits.push(waitMins);
        continue;
      }

      currentVisitsTotal++;
      currentActiveTenantIds.add(v.tenantId);
      if (staffActorId) currentActiveStaffIds.add(staffActorId);
      if (isCustomerSide) currentCustomerSideVisits++;
      else currentStaffSideVisits++;
      if (v.currentState === 'COMPLETED') currentCompletedVisits++;
      if (v.slaStatus === 'ON_TIME' || v.slaStatus === 'WARNING') {
        currentSlaCompliant++;
        currentSlaTotal++;
      } else if (v.slaStatus === 'BREACHED') {
        currentSlaTotal++;
      }

      if (waitMins !== null) allCurrentWaits.push(waitMins);

      sourceCounts.set(v.source, (sourceCounts.get(v.source) || 0) + 1);

      const tAcc = tenantAccum.get(v.tenantId);
      if (tAcc) {
        tAcc.active = true;
        tAcc.visitsCount++;
        if (isCustomerSide) tAcc.customerSideVisits++;
        else tAcc.staffSideVisits++;
        if (v.source === 'WHATSAPP') tAcc.waTicketIds.add(v.id);
        if (waitMins !== null) tAcc.waitMins.push(waitMins);
      }

      const svcName =
        (v.serviceId ? serviceNameById.get(v.serviceId) : null) ||
        'General Queue / Unassigned';
      const svcAcc = serviceUsageMap.get(svcName) || {
        name: svcName,
        visitsCount: 0,
        appointmentsCount: 0,
        completedCount: 0,
        waits: [],
        tenantIds: new Set<string>(),
      };
      svcAcc.visitsCount++;
      if (v.currentState === 'COMPLETED') svcAcc.completedCount++;
      if (waitMins !== null) svcAcc.waits.push(waitMins);
      svcAcc.tenantIds.add(v.tenantId);
      serviceUsageMap.set(svcName, svcAcc);
    }

    // Process appointments
    let currentAppointmentsTotal = 0;
    let prevAppointmentsTotal = 0;
    for (const a of appointments) {
      const b = getTargetBucket(a.createdAt);
      const isCurr = isCurrentPeriod(a.createdAt);
      if (b) {
        b.appointments++;
        b.activeTenantIds.add(a.tenantId);
        if (a.staffId) b.activeStaffIds.add(a.staffId);
      }
      if (!isCurr) {
        prevAppointmentsTotal++;
        continue;
      }
      currentAppointmentsTotal++;
      currentActiveTenantIds.add(a.tenantId);
      if (a.staffId) currentActiveStaffIds.add(a.staffId);
      const tAcc = tenantAccum.get(a.tenantId);
      if (tAcc) {
        tAcc.active = true;
        tAcc.appointmentsCount++;
        if (a.bookingSource === 'WHATSAPP') tAcc.waTicketIds.add(a.id);
      }
      const svcName =
        (a.serviceId ? serviceNameById.get(a.serviceId) : null) ||
        'Scheduled Service';
      const svcAcc = serviceUsageMap.get(svcName) || {
        name: svcName,
        visitsCount: 0,
        appointmentsCount: 0,
        completedCount: 0,
        waits: [],
        tenantIds: new Set<string>(),
      };
      svcAcc.appointmentsCount++;
      svcAcc.tenantIds.add(a.tenantId);
      serviceUsageMap.set(svcName, svcAcc);
    }

    // Process notifications (WhatsApp / Email / WebPush)
    const channelStatsMap = new Map<
      string,
      {
        channel: string;
        total: number;
        delivered: number;
        failed: number;
        skipped: number;
        costUsd: number;
      }
    >();
    const waMsgsPerTicketMap = new Map<string, number>();
    let currentTotalMessages = 0;
    let currentWaMessages = 0;
    let currentEmailMessages = 0;
    let currentWebPushMessages = 0;
    let currentWaCostUsd = 0;
    let currentEmailCostUsd = 0;
    let prevWaCostUsd = 0;

    for (const n of notifications) {
      const costUsd = Number(n.estimatedCostUsd) || 0;
      const b = getTargetBucket(n.createdAt);
      const isCurr = isCurrentPeriod(n.createdAt);
      const isWa = WA_CHANNELS.has(n.channel);

      if (b) {
        b.activeTenantIds.add(n.tenantId);
        if (isWa) {
          b.whatsappMessages++;
          b.whatsappCostUsd += costUsd;
        } else if (n.channel === 'EMAIL') {
          b.emailMessages++;
          b.emailCostUsd += costUsd;
        } else {
          b.webPushMessages++;
        }
      }

      if (!isCurr) {
        if (isWa) prevWaCostUsd += costUsd;
        continue;
      }

      currentActiveTenantIds.add(n.tenantId);
      currentTotalMessages++;

      const chAcc = channelStatsMap.get(n.channel) || {
        channel: n.channel,
        total: 0,
        delivered: 0,
        failed: 0,
        skipped: 0,
        costUsd: 0,
      };
      chAcc.total++;
      if (n.status === 'SENT' || n.status === 'DELIVERED') chAcc.delivered++;
      else if (n.status === 'FAILED') chAcc.failed++;
      else if (n.status === 'SKIPPED') chAcc.skipped++;
      chAcc.costUsd += costUsd;
      channelStatsMap.set(n.channel, chAcc);

      const tAcc = tenantAccum.get(n.tenantId);
      if (isWa) {
        currentWaMessages++;
        currentWaCostUsd += costUsd;
        if (n.ticketId) {
          waMsgsPerTicketMap.set(
            n.ticketId,
            (waMsgsPerTicketMap.get(n.ticketId) || 0) + 1,
          );
          tAcc?.waTicketIds.add(n.ticketId);
        }
        if (tAcc) {
          tAcc.active = true;
          tAcc.waMessages++;
          if (n.channel === 'WHATSAPP_META') tAcc.waMetaCostUsd += costUsd;
          else tAcc.waEvoCount++;
        }
      } else if (n.channel === 'EMAIL') {
        currentEmailMessages++;
        currentEmailCostUsd += costUsd;
        if (tAcc) {
          tAcc.emailMessages++;
          tAcc.emailCostUsd += costUsd;
        }
      } else {
        currentWebPushMessages++;
        if (tAcc) tAcc.webPushMessages++;
      }
    }

    // Process Copilot AI cost & tokens
    let currentAiCostUsd = 0;
    let currentAiTokens = 0;
    let currentAiRequests = 0;
    for (const msg of copilotMsgs) {
      const costUsd = Number(msg.estimatedCostUsd) || 0;
      const tokens = (msg.inputTokens || 0) + (msg.outputTokens || 0);
      const b = getTargetBucket(msg.createdAt);
      if (b) {
        b.aiCostUsd += costUsd;
        if (msg.thread?.tenantId) b.activeTenantIds.add(msg.thread.tenantId);
      }
      if (!isCurrentPeriod(msg.createdAt)) continue;
      currentAiCostUsd += costUsd;
      currentAiTokens += tokens;
      currentAiRequests++;
      const tAcc = msg.thread?.tenantId
        ? tenantAccum.get(msg.thread.tenantId)
        : undefined;
      if (tAcc) {
        tAcc.active = true;
        tAcc.aiTokens += tokens;
        tAcc.aiRequests++;
        tAcc.aiCostUsd += costUsd;
      }
    }

    // Process Revenue (Transactions + Paid Invoices)
    let currentRevenueMajor = 0;
    let prevRevenueMajor = 0;
    const revenueItems = [
      ...transactions.map((t) => ({ ...t })),
      ...paidInvoices.map((inv) => ({ ...inv })),
    ];
    for (const item of revenueItems) {
      const revMajor = toMajorAmount(
        item.amount,
        item.currency,
        reportingCurrency,
        usdToReportingRate,
      );
      const b = getTargetBucket(item.createdAt);
      if (b) b.revenueMajor += revMajor;
      if (!isCurrentPeriod(item.createdAt)) {
        prevRevenueMajor += revMajor;
        continue;
      }
      currentRevenueMajor += revMajor;
      const tAcc = tenantAccum.get(item.tenantId);
      if (tAcc) tAcc.revenueMajor += revMajor;
    }

    // Build chronological timeseries + spike detection
    const sortedCurrBuckets = Array.from(currentBuckets.values()).sort((a, b) =>
      a.key.localeCompare(b.key),
    );
    const visitCountsSeries = sortedCurrBuckets.map((b) => b.totalVisits);
    const visitStats = computeNumericStats(visitCountsSeries);
    const variance =
      visitCountsSeries.length > 0
        ? visitCountsSeries.reduce(
            (sum, v) => sum + Math.pow(v - visitStats.mean, 2),
            0,
          ) / visitCountsSeries.length
        : 0;
    const stdDev = Math.sqrt(variance);
    const spikeThreshold = visitStats.mean + 1.5 * stdDev;

    const timeseries = sortedCurrBuckets.map((b) => {
      const waitS = computeNumericStats(b.waitSamples);
      const totalSpendUsd = round4(
        b.whatsappCostUsd + b.emailCostUsd + b.aiCostUsd,
      );
      const isSpike =
        b.totalVisits >= 5 && stdDev > 0 && b.totalVisits > spikeThreshold;
      return {
        key: b.key,
        label: b.label,
        activeTenants: b.activeTenantIds.size,
        newTenants: b.newTenants,
        activeStaff: b.activeStaffIds.size,
        totalVisits: b.totalVisits,
        customerSideVisits: b.customerSideVisits,
        staffSideVisits: b.staffSideVisits,
        appointments: b.appointments,
        whatsappMessages: b.whatsappMessages,
        emailMessages: b.emailMessages,
        webPushMessages: b.webPushMessages,
        whatsappCostUsd: round4(b.whatsappCostUsd),
        emailCostUsd: round4(b.emailCostUsd),
        aiCostUsd: round4(b.aiCostUsd),
        totalSpendUsd,
        totalSpendMajor: round2(totalSpendUsd * usdToReportingRate),
        revenueMajor: round2(b.revenueMajor),
        avgWaitMins: waitS.mean,
        p95WaitMins: waitS.p95,
        spike: isSpike,
      };
    });

    const sortedPrevBuckets = Array.from(prevBuckets.values()).sort((a, b) =>
      a.key.localeCompare(b.key),
    );
    const previousPeriodTimeseries = sortedPrevBuckets.map((b) => ({
      key: b.key,
      label: b.label,
      totalVisits: b.totalVisits,
      customerSideVisits: b.customerSideVisits,
      whatsappMessages: b.whatsappMessages,
      totalSpendUsd: round4(b.whatsappCostUsd + b.emailCostUsd + b.aiCostUsd),
      revenueMajor: round2(b.revenueMajor),
    }));

    const spikes = timeseries
      .filter((pt) => pt.spike)
      .map((pt) => ({
        dateKey: pt.key,
        label: pt.label,
        totalVisits: pt.totalVisits,
        customerSideVisits: pt.customerSideVisits,
        baselineMean: visitStats.mean,
        zScore:
          stdDev > 0 ? round2((pt.totalVisits - visitStats.mean) / stdDev) : 0,
      }));

    // Wait times global & per-tenant
    const globalWaitStats = computeNumericStats(allCurrentWaits);
    const prevWaitStats = computeNumericStats(allPrevWaits);
    const perTenantWaitTimes = filteredTenants
      .map((t) => {
        const acc = tenantAccum.get(t.id)!;
        const stats = computeNumericStats(acc.waitMins);
        return {
          tenantId: t.id,
          name: t.name,
          subdomain: t.subdomain,
          industry: t.industryMeta.industryLabel,
          subIndustry: t.industryMeta.subIndustryLabel,
          country: t.country.code,
          visitsCount: acc.visitsCount,
          waitSampleCount: stats.count,
          avgWaitMins: stats.mean,
          medianWaitMins: stats.median,
          p95WaitMins: stats.p95,
          maxWaitMins: stats.max,
        };
      })
      .filter((r) => r.visitsCount > 0 || r.waitSampleCount > 0)
      .sort(
        (a, b) =>
          b.maxWaitMins - a.maxWaitMins || b.avgWaitMins - a.avgWaitMins,
      );

    // Messaging & WhatsApp stats
    const waPerTicketCounts = Array.from(waMsgsPerTicketMap.values());
    const waPerNotifiedTicketStats = computeNumericStats(waPerTicketCounts);
    const waPerAllBookingsRatio =
      currentVisitsTotal + currentAppointmentsTotal > 0
        ? round2(
            currentWaMessages / (currentVisitsTotal + currentAppointmentsTotal),
          )
        : 0;

    const waTicketsPerTenantArray = filteredTenants
      .filter((t) => {
        const acc = tenantAccum.get(t.id)!;
        return acc.active || acc.visitsCount > 0 || acc.waMessages > 0;
      })
      .map((t) => tenantAccum.get(t.id)!.waTicketIds.size);
    const waTicketsPerTenantStats = computeNumericStats(
      waTicketsPerTenantArray,
    );

    const messagingPerTenant = filteredTenants
      .map((t) => {
        const acc = tenantAccum.get(t.id)!;
        return {
          tenantId: t.id,
          name: t.name,
          industry: t.industryMeta.industryLabel,
          country: t.country.code,
          waTickets: acc.waTicketIds.size,
          waMessages: acc.waMessages,
          msgsPerTicket:
            acc.visitsCount > 0 ? round2(acc.waMessages / acc.visitsCount) : 0,
          emailMessages: acc.emailMessages,
          waCostUsd: round4(acc.waMetaCostUsd),
        };
      })
      .filter((r) => r.waMessages > 0 || r.emailMessages > 0 || r.waTickets > 0)
      .sort((a, b) => b.waMessages - a.waMessages);

    // Expenditure & Economics breakdown
    const totalSpendUsd = round4(
      currentWaCostUsd + currentEmailCostUsd + currentAiCostUsd,
    );
    const spendTotalMajor = round2(totalSpendUsd * usdToReportingRate);
    const netMarginMajor = round2(currentRevenueMajor - spendTotalMajor);
    const marginPct =
      currentRevenueMajor > 0
        ? round2((netMarginMajor / currentRevenueMajor) * 100)
        : 0;

    const metaChannel = channelStatsMap.get('WHATSAPP_META');
    const evoChannel = channelStatsMap.get('WHATSAPP_EVO');
    const emailChannel = channelStatsMap.get('EMAIL');
    const pushChannel = channelStatsMap.get('WEB_PUSH');

    const perFeatureCost = [
      {
        feature: 'WhatsApp Meta Utility API',
        usageCount: metaChannel?.total || 0,
        unit: 'messages',
        costUsd: round4(metaChannel?.costUsd || 0),
        costMajor: round2((metaChannel?.costUsd || 0) * usdToReportingRate),
        sharePct:
          totalSpendUsd > 0
            ? round2(((metaChannel?.costUsd || 0) / totalSpendUsd) * 100)
            : 0,
      },
      {
        feature: 'WhatsApp Evolution Gateway',
        usageCount: evoChannel?.total || 0,
        unit: 'messages',
        costUsd: round4(evoChannel?.costUsd || 0),
        costMajor: round2((evoChannel?.costUsd || 0) * usdToReportingRate),
        sharePct:
          totalSpendUsd > 0
            ? round2(((evoChannel?.costUsd || 0) / totalSpendUsd) * 100)
            : 0,
      },
      {
        feature: 'Transactional Email (AWS SES)',
        usageCount: emailChannel?.total || 0,
        unit: 'emails',
        costUsd: round4(emailChannel?.costUsd || currentEmailCostUsd),
        costMajor: round2(
          (emailChannel?.costUsd || currentEmailCostUsd) * usdToReportingRate,
        ),
        sharePct:
          totalSpendUsd > 0
            ? round2(
                ((emailChannel?.costUsd || currentEmailCostUsd) /
                  totalSpendUsd) *
                  100,
              )
            : 0,
      },
      {
        feature: 'AI Copilot & RAG Engine',
        usageCount: currentAiRequests,
        unit: `${currentAiTokens.toLocaleString()} tokens`,
        costUsd: round4(currentAiCostUsd),
        costMajor: round2(currentAiCostUsd * usdToReportingRate),
        sharePct:
          totalSpendUsd > 0
            ? round2((currentAiCostUsd / totalSpendUsd) * 100)
            : 0,
      },
      {
        feature: 'Web Push Notifications',
        usageCount: pushChannel?.total || 0,
        unit: 'pushes',
        costUsd: 0,
        costMajor: 0,
        sharePct: 0,
      },
    ];

    // Per-Plan Economics
    const planEconMap = new Map<
      string,
      {
        planName: string;
        planType: string;
        tenantsCount: number;
        revenueMajor: number;
        spendUsd: number;
        whatsappMessages: number;
        aiTokens: number;
      }
    >();

    // Per-Tenant Economics
    const perTenantEconomics = filteredTenants
      .map((t) => {
        const acc = tenantAccum.get(t.id)!;
        const tSpendUsd = round4(
          acc.waMetaCostUsd + acc.emailCostUsd + acc.aiCostUsd,
        );
        const tSpendMajor = round2(tSpendUsd * usdToReportingRate);
        const planName = t.subscriptions?.plan?.name || 'No Plan';
        const planType = t.subscriptions?.plan?.type || 'NONE';

        const pEntry = planEconMap.get(planName) || {
          planName,
          planType,
          tenantsCount: 0,
          revenueMajor: 0,
          spendUsd: 0,
          whatsappMessages: 0,
          aiTokens: 0,
        };
        pEntry.tenantsCount++;
        pEntry.revenueMajor += acc.revenueMajor;
        pEntry.spendUsd += tSpendUsd;
        pEntry.whatsappMessages += acc.waMessages;
        pEntry.aiTokens += acc.aiTokens;
        planEconMap.set(planName, pEntry);

        return {
          tenantId: t.id,
          name: t.name,
          planName,
          planType,
          industry: t.industryMeta.industryLabel,
          country: t.country.code,
          visitsCount: acc.visitsCount,
          whatsappMessages: acc.waMessages,
          emailMessages: acc.emailMessages,
          aiTokens: acc.aiTokens,
          whatsappCostUsd: round4(acc.waMetaCostUsd),
          emailCostUsd: round4(acc.emailCostUsd),
          aiCostUsd: round4(acc.aiCostUsd),
          totalSpendUsd: tSpendUsd,
          totalSpendMajor: tSpendMajor,
          revenueMajor: round2(acc.revenueMajor),
          netMarginMajor: round2(acc.revenueMajor - tSpendMajor),
        };
      })
      .sort(
        (a, b) =>
          b.totalSpendUsd - a.totalSpendUsd || b.revenueMajor - a.revenueMajor,
      );

    const perPlanEconomics = Array.from(planEconMap.values())
      .map((p) => {
        const spendMajor = round2(p.spendUsd * usdToReportingRate);
        const revMajor = round2(p.revenueMajor);
        const margin = round2(revMajor - spendMajor);
        return {
          planName: p.planName,
          planType: p.planType,
          subscribers: p.tenantsCount,
          whatsappMessages: p.whatsappMessages,
          aiTokens: p.aiTokens,
          revenueMajor: revMajor,
          spendUsd: round4(p.spendUsd),
          spendMajor,
          avgCostPerTenantMajor:
            p.tenantsCount > 0 ? round2(spendMajor / p.tenantsCount) : 0,
          netMarginMajor: margin,
          marginPct: revMajor > 0 ? round2((margin / revMajor) * 100) : 0,
        };
      })
      .sort(
        (a, b) => b.revenueMajor - a.revenueMajor || b.spendUsd - a.spendUsd,
      );

    // Segments: by Industry, by Sub-Industry, by Country
    const byIndustry = this.aggregateSegment(
      filteredTenants,
      tenantAccum,
      staffRows,
      usdToReportingRate,
      (t) => ({
        key: t.industryMeta.industryKey,
        label: t.industryMeta.industryLabel,
      }),
    );
    const bySubIndustry = this.aggregateSegment(
      filteredTenants,
      tenantAccum,
      staffRows,
      usdToReportingRate,
      (t) => ({
        key: t.industryMeta.subIndustryKey,
        label: `${t.industryMeta.subIndustryLabel} (${t.industryMeta.industryLabel})`,
      }),
    );
    const byCountry = this.aggregateSegment(
      filteredTenants,
      tenantAccum,
      staffRows,
      usdToReportingRate,
      (t) => ({
        key: t.country.code,
        label: t.country.name,
      }),
    );

    const topServices = Array.from(serviceUsageMap.values())
      .map((s) => {
        const w = computeNumericStats(s.waits);
        return {
          name: s.name,
          visitsCount: s.visitsCount,
          appointmentsCount: s.appointmentsCount,
          totalInteractions: s.visitsCount + s.appointmentsCount,
          completedCount: s.completedCount,
          avgWaitMins: w.mean,
          peakWaitMins: w.max,
          uniqueTenantsCount: s.tenantIds.size,
        };
      })
      .sort((a, b) => b.totalInteractions - a.totalInteractions)
      .slice(0, 20);

    const bySource = Array.from(sourceCounts.entries())
      .map(([source, count]) => ({
        source,
        category: CUSTOMER_SIDE_SOURCES.has(source)
          ? 'customer_portal'
          : 'staff_internal',
        count,
        sharePct:
          currentVisitsTotal > 0
            ? round2((count / currentVisitsTotal) * 100)
            : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const channelBreakdown = Array.from(channelStatsMap.values()).map((c) => ({
      ...c,
      costUsd: round4(c.costUsd),
      costMajor: round2(c.costUsd * usdToReportingRate),
      deliveryRatePct:
        c.total > 0 ? round2((c.delivered / c.total) * 100) : 100,
    }));

    return {
      range: {
        startDate: safeStart.toISOString(),
        endDate: endDate.toISOString(),
        previousStartDate: prevStartDate.toISOString(),
        previousEndDate: prevEndDate.toISOString(),
        granularity,
        availableFilters: {
          industries: Array.from(industryCountMap.values()).sort(
            (a, b) => b.count - a.count,
          ),
          subIndustries: Array.from(subIndustryCountMap.values()).sort(
            (a, b) => b.count - a.count,
          ),
          countries: Array.from(countryCountMap.values()).sort(
            (a, b) => b.count - a.count,
          ),
        },
      },
      overview: {
        matchedTenants: filteredTenants.length,
        activeTenants: currentActiveTenantIds.size,
        prevActiveTenants: prevActiveTenantIds.size,
        totalStaffProfiles: staffRows.length,
        activeStaffInPeriod: currentActiveStaffIds.size,
        prevActiveStaff: prevActiveStaffIds.size,
        totalVisits: currentVisitsTotal,
        prevTotalVisits: prevVisitsTotal,
        customerSideVisits: currentCustomerSideVisits,
        prevCustomerSideVisits,
        staffSideVisits: currentStaffSideVisits,
        customerPortalSharePct:
          currentVisitsTotal > 0
            ? round2((currentCustomerSideVisits / currentVisitsTotal) * 100)
            : 0,
        appointments: currentAppointmentsTotal,
        prevAppointments: prevAppointmentsTotal,
        completionRatePct:
          currentVisitsTotal > 0
            ? round2((currentCompletedVisits / currentVisitsTotal) * 100)
            : 0,
        slaComplianceRatePct:
          currentSlaTotal > 0
            ? round2((currentSlaCompliant / currentSlaTotal) * 100)
            : 100,
        usageSpikesCount: spikes.length,
        prevAvgWaitMins: prevWaitStats.mean,
      },
      timeseries,
      previousPeriodTimeseries,
      traffic: {
        bySource,
        customerPortalSharePct:
          currentVisitsTotal > 0
            ? round2((currentCustomerSideVisits / currentVisitsTotal) * 100)
            : 0,
        staffOpsSharePct:
          currentVisitsTotal > 0
            ? round2((currentStaffSideVisits / currentVisitsTotal) * 100)
            : 0,
        topServices,
        spikes,
      },
      waitTimes: {
        global: globalWaitStats,
        perTenant: perTenantWaitTimes,
      },
      messaging: {
        totalMessages: currentTotalMessages,
        totalWhatsappMessages: currentWaMessages,
        totalEmailMessages: currentEmailMessages,
        totalWebPushMessages: currentWebPushMessages,
        totalTicketsInRange: currentVisitsTotal + currentAppointmentsTotal,
        waTicketsCount: waTicketsPerTenantArray.reduce((a, b) => a + b, 0),
        waMessagesPerBooking: waPerAllBookingsRatio,
        waMessagesPerTicket: {
          avg: waPerNotifiedTicketStats.mean || waPerAllBookingsRatio,
          mean: waPerNotifiedTicketStats.mean,
          median: waPerNotifiedTicketStats.median,
          p95: waPerNotifiedTicketStats.p95,
          peak: waPerNotifiedTicketStats.max,
          notifiedTicketCount: waPerNotifiedTicketStats.count,
        },
        waTicketsPerTenant: {
          avg: waTicketsPerTenantStats.mean,
          mean: waTicketsPerTenantStats.mean,
          median: waTicketsPerTenantStats.median,
          p95: waTicketsPerTenantStats.p95,
          peak: waTicketsPerTenantStats.max,
          activeTenantCount: waTicketsPerTenantStats.count,
        },
        channelBreakdown,
        perTenantTop: messagingPerTenant.slice(0, 25),
      },
      economics: {
        reportingCurrency,
        usdToReportingRate,
        revenueTotalMajor: round2(currentRevenueMajor),
        prevRevenueTotalMajor: round2(prevRevenueMajor),
        spendTotalUsd: totalSpendUsd,
        prevWaCostUsd: round4(prevWaCostUsd),
        spendTotalMajor,
        netMarginMajor,
        marginPct,
        perFeatureCost,
        perPlanEconomics,
        perTenantEconomics: perTenantEconomics.slice(0, 50),
      },
      segments: {
        byIndustry,
        bySubIndustry,
        byCountry,
      },
    };
  }

  private aggregateSegment<
    T extends {
      id: string;
    },
  >(
    tenants: T[],
    tenantAccum: Map<
      string,
      {
        active: boolean;
        visitsCount: number;
        customerSideVisits: number;
        waMessages: number;
        waMetaCostUsd: number;
        emailCostUsd: number;
        aiCostUsd: number;
        revenueMajor: number;
        waitMins: number[];
      }
    >,
    staffRows: Array<{ id: string; tenantId: string }>,
    usdToReportingRate: number,
    keyFn: (t: T) => { key: string; label: string },
  ) {
    const staffCountByTenant = new Map<string, number>();
    for (const s of staffRows) {
      staffCountByTenant.set(
        s.tenantId,
        (staffCountByTenant.get(s.tenantId) || 0) + 1,
      );
    }

    const segMap = new Map<
      string,
      {
        key: string;
        label: string;
        tenantsCount: number;
        activeTenantsCount: number;
        staffCount: number;
        visitsCount: number;
        customerSideVisits: number;
        whatsappMessages: number;
        waits: number[];
        revenueMajor: number;
        spendUsd: number;
      }
    >();

    for (const t of tenants) {
      const { key, label } = keyFn(t);
      const acc = tenantAccum.get(t.id);
      const entry = segMap.get(key) || {
        key,
        label,
        tenantsCount: 0,
        activeTenantsCount: 0,
        staffCount: 0,
        visitsCount: 0,
        customerSideVisits: 0,
        whatsappMessages: 0,
        waits: [],
        revenueMajor: 0,
        spendUsd: 0,
      };
      entry.tenantsCount++;
      entry.staffCount += staffCountByTenant.get(t.id) || 0;
      if (acc) {
        if (acc.active) entry.activeTenantsCount++;
        entry.visitsCount += acc.visitsCount;
        entry.customerSideVisits += acc.customerSideVisits;
        entry.whatsappMessages += acc.waMessages;
        entry.waits.push(...acc.waitMins);
        entry.revenueMajor += acc.revenueMajor;
        entry.spendUsd += acc.waMetaCostUsd + acc.emailCostUsd + acc.aiCostUsd;
      }
      segMap.set(key, entry);
    }

    return Array.from(segMap.values())
      .map((s) => {
        const w = computeNumericStats(s.waits);
        return {
          key: s.key,
          label: s.label,
          tenantsCount: s.tenantsCount,
          activeTenantsCount: s.activeTenantsCount,
          staffCount: s.staffCount,
          visitsCount: s.visitsCount,
          customerSideVisits: s.customerSideVisits,
          whatsappMessages: s.whatsappMessages,
          avgWaitMins: w.mean,
          medianWaitMins: w.median,
          peakWaitMins: w.max,
          revenueMajor: round2(s.revenueMajor),
          spendUsd: round4(s.spendUsd),
          spendMajor: round2(s.spendUsd * usdToReportingRate),
        };
      })
      .sort(
        (a, b) =>
          b.visitsCount - a.visitsCount || b.tenantsCount - a.tenantsCount,
      );
  }

  private buildEmptyResponse(params: {
    startDate: Date;
    endDate: Date;
    prevStartDate: Date;
    prevEndDate: Date;
    granularity: 'day' | 'week' | 'month';
    reportingCurrency: string;
    usdToReportingRate: number;
    industries: Array<{ key: string; label: string; count: number }>;
    subIndustries: Array<{
      key: string;
      label: string;
      industryKey: string;
      count: number;
    }>;
    countries: Array<{ code: string; name: string; count: number }>;
  }) {
    const emptyStats: NumericStats = {
      count: 0,
      mean: 0,
      median: 0,
      p95: 0,
      max: 0,
      min: 0,
    };
    return {
      range: {
        startDate: params.startDate.toISOString(),
        endDate: params.endDate.toISOString(),
        previousStartDate: params.prevStartDate.toISOString(),
        previousEndDate: params.prevEndDate.toISOString(),
        granularity: params.granularity,
        availableFilters: {
          industries: params.industries,
          subIndustries: params.subIndustries,
          countries: params.countries,
        },
      },
      overview: {
        matchedTenants: 0,
        activeTenants: 0,
        prevActiveTenants: 0,
        totalStaffProfiles: 0,
        activeStaffInPeriod: 0,
        prevActiveStaff: 0,
        totalVisits: 0,
        prevTotalVisits: 0,
        customerSideVisits: 0,
        prevCustomerSideVisits: 0,
        staffSideVisits: 0,
        customerPortalSharePct: 0,
        appointments: 0,
        prevAppointments: 0,
        completionRatePct: 0,
        slaComplianceRatePct: 100,
        usageSpikesCount: 0,
        prevAvgWaitMins: 0,
      },
      timeseries: [],
      previousPeriodTimeseries: [],
      traffic: {
        bySource: [],
        customerPortalSharePct: 0,
        staffOpsSharePct: 0,
        topServices: [],
        spikes: [],
      },
      waitTimes: { global: emptyStats, perTenant: [] },
      messaging: {
        totalMessages: 0,
        totalWhatsappMessages: 0,
        totalEmailMessages: 0,
        totalWebPushMessages: 0,
        totalTicketsInRange: 0,
        waTicketsCount: 0,
        waMessagesPerBooking: 0,
        waMessagesPerTicket: {
          avg: 0,
          mean: 0,
          median: 0,
          p95: 0,
          peak: 0,
          notifiedTicketCount: 0,
        },
        waTicketsPerTenant: {
          avg: 0,
          mean: 0,
          median: 0,
          p95: 0,
          peak: 0,
          activeTenantCount: 0,
        },
        channelBreakdown: [],
        perTenantTop: [],
      },
      economics: {
        reportingCurrency: params.reportingCurrency,
        usdToReportingRate: params.usdToReportingRate,
        revenueTotalMajor: 0,
        prevRevenueTotalMajor: 0,
        spendTotalUsd: 0,
        prevWaCostUsd: 0,
        spendTotalMajor: 0,
        netMarginMajor: 0,
        marginPct: 0,
        perFeatureCost: [],
        perPlanEconomics: [],
        perTenantEconomics: [],
      },
      segments: { byIndustry: [], bySubIndustry: [], byCountry: [] },
    };
  }
}
