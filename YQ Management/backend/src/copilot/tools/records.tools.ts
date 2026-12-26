import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { compareWaiting } from '@yq/shared';
import { fromZonedTime } from 'date-fns-tz';
import { PrismaService } from '../../prisma/prisma.service';
import { isCalledNow } from '../../visit/called-marker';

export const QueryLiveQueueSchema = z.object({
  locationId: z.string().optional(),
  status: z.enum(['WAITING', 'CALLED', 'IN_SERVICE', 'ALL']).default('ALL'),
  limit: z.number().min(1).max(50).default(20),
});

export const QueryAppointmentsSchema = z.object({
  dateFrom: z
    .string()
    .optional()
    .describe('ISO date start (defaults to start of today)'),
  dateTo: z.string().optional().describe('ISO date end (defaults to +7 days)'),
  locationId: z.string().optional(),
  status: z.string().optional(),
  limit: z.number().min(1).max(50).default(20),
});

export const QueryPaymentsAndInvoicesSchema = z.object({
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  status: z.string().optional(),
  limit: z.number().min(1).max(50).default(20),
});

export const QueryTeamAndStaffSchema = z.object({
  locationId: z.string().optional(),
  role: z.enum(['OWNER', 'ADMIN', 'MANAGER', 'STAFF']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

export const QueryQueuesAndSlasSchema = z.object({
  locationId: z.string().optional(),
});

export const QueryDeliveryLogsSchema = z.object({
  channel: z
    .enum(['WEB_PUSH', 'EMAIL', 'WHATSAPP_META', 'WHATSAPP_EVO'])
    .optional(),
  status: z
    .enum(['QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'SKIPPED'])
    .optional(),
  limit: z.number().min(1).max(50).default(20),
});

export const QueryAuditLogsSchema = z.object({
  entityType: z.string().optional(),
  limit: z.number().min(1).max(50).default(20),
});

export const ListCopilotDraftsSchema = z.object({
  status: z
    .enum(['PENDING', 'APPLIED', 'UNDONE', 'REJECTED', 'ALL'])
    .default('PENDING'),
  limit: z.number().min(1).max(20).default(10),
});

export function maskPhone(phone?: string | null): string {
  if (!phone) return '—';
  return phone.length > 6 ? `${phone.slice(0, 3)}***${phone.slice(-3)}` : '***';
}

/** "2026-12-24" is a whole day at the business, not midnight in London. */
export function momentIn(
  text: string,
  timezone: string,
  edge: 'start' | 'end',
): Date {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? fromZonedTime(
        `${text}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}`,
        timezone,
      )
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text)
      ? fromZonedTime(text, timezone)
      : new Date(text);
  if (Number.isNaN(at.getTime())) {
    throw new Error(`"${text}" is not a date. Use YYYY-MM-DD.`);
  }
  return at;
}

/** "Fri, 25 Dec 2026, 09:00": the clock at the business, ready to repeat. */
export const clockIn = (at: Date | null, timezone: string) =>
  at &&
  new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);

const today = (timezone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());

export class RecordsTools {
  constructor(private readonly prisma: PrismaService) {}

  private async timezone(tenantId: string, locationId?: string) {
    const branch = await this.prisma.location.findFirst({
      where: { tenantId, ...(locationId ? { id: locationId } : {}) },
      orderBy: { createdAt: 'asc' },
      select: { timezone: true },
    });
    return branch?.timezone || 'UTC';
  }

  async queryLiveQueue(
    tenantId: string,
    args: z.infer<typeof QueryLiveQueueSchema>,
  ) {
    const found = await this.prisma.visit.findMany({
      where: {
        tenantId,
        ...(args.locationId ? { locationId: args.locationId } : {}),
        currentState: { in: ['WAITING', 'CHECKED_IN', 'IN_SERVICE'] },
      },
      take: 1000,
      select: {
        id: true,
        displayId: true,
        currentState: true,
        createdAt: true,
        waitingStart: true,
        scheduledTime: true,
        priority: true,
        metadata: true,
        service: { select: { name: true } },
        location: { select: { name: true } },
        customer: { select: { name: true } },
        staff: { select: { name: true } },
      },
    });
    const now = Date.now();
    const people = found.sort(compareWaiting).map((v) => ({
      ticket: v.displayId || v.id.slice(0, 6),
      state:
        v.currentState === 'IN_SERVICE'
          ? 'IN_SERVICE'
          : isCalledNow(v.currentState, v.metadata)
            ? 'CALLED'
            : 'WAITING',
      service: v.service?.name ?? null,
      branch: v.location?.name ?? null,
      customer: v.customer?.name ?? 'Walk-in',
      assignedStaff: v.staff?.name ?? null,
      minutesSinceArrival: Math.max(
        0,
        Math.round((now - (v.waitingStart ?? v.createdAt).getTime()) / 60000),
      ),
    }));
    // Like the board: someone who was called still waits until they are helped.
    const waiting = people.filter((p) => p.state !== 'IN_SERVICE');
    const of = (state: string) => people.filter((p) => p.state === state);
    const longest = waiting.reduce<(typeof people)[number] | null>(
      (most, p) =>
        !most || p.minutesSinceArrival > most.minutesSinceArrival ? p : most,
      null,
    );
    const wanted =
      args.status === 'ALL'
        ? people
        : args.status === 'WAITING'
          ? waiting
          : of(args.status);
    const visits = wanted.slice(0, args.limit ?? 20);
    return {
      // Everyone, also when the list below is shorter.
      totals: {
        waiting: waiting.length,
        ofWhomCalled: of('CALLED').length,
        inService: of('IN_SERVICE').length,
      },
      longestWaiting: longest,
      listed: visits.length,
      listOrder: 'the order people are called in',
      visits,
    };
  }

  async queryAppointments(
    tenantId: string,
    args: z.infer<typeof QueryAppointmentsSchema>,
  ) {
    const timezone = await this.timezone(tenantId, args.locationId);
    const start = momentIn(args.dateFrom ?? today(timezone), timezone, 'start');
    const end = args.dateTo
      ? momentIn(args.dateTo, timezone, 'end')
      : new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    const where = {
      tenantId,
      ...(args.locationId ? { locationId: args.locationId } : {}),
      ...(args.status ? { status: args.status as any } : {}),
      scheduledStart: { gte: start, lte: end },
    };
    const total = await this.prisma.appointment.count({ where });
    const appointments = await this.prisma.appointment.findMany({
      where,
      orderBy: { scheduledStart: 'asc' },
      take: args.limit ?? 20,
      select: {
        id: true,
        status: true,
        scheduledStart: true,
        customer: { select: { name: true, phone: true } },
        service: { select: { name: true } },
        location: { select: { name: true, timezone: true } },
        staff: { select: { name: true } },
      },
    });
    return {
      total,
      listed: appointments.length,
      timezone,
      window: { from: clockIn(start, timezone), to: clockIn(end, timezone) },
      appointments: appointments.map((a) => ({
        id: a.id,
        status: a.status,
        startsAt: clockIn(a.scheduledStart, a.location?.timezone || timezone),
        service: a.service?.name ?? null,
        branch: a.location?.name ?? null,
        staff: a.staff?.name ?? null,
        customer: a.customer?.name ?? 'Customer',
        phone: maskPhone(a.customer?.phone),
      })),
    };
  }

  async queryPaymentsAndInvoices(
    tenantId: string,
    args: z.infer<typeof QueryPaymentsAndInvoicesSchema>,
  ) {
    const where: Prisma.VisitInvoiceWhereInput = { tenantId };
    if (args.status) where.status = args.status;
    const timezone = await this.timezone(tenantId);
    if (args.dateFrom || args.dateTo) {
      where.createdAt = {
        ...(args.dateFrom
          ? { gte: momentIn(args.dateFrom, timezone, 'start') }
          : {}),
        ...(args.dateTo ? { lte: momentIn(args.dateTo, timezone, 'end') } : {}),
      };
    }

    const sums = await this.prisma.visitInvoice.groupBy({
      by: ['status', 'currency'],
      where,
      _count: { _all: true },
      _sum: { total: true },
    });
    const invoices = await this.prisma.visitInvoice.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: args.limit ?? 20,
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        currency: true,
        total: true,
        paidAt: true,
        createdAt: true,
      },
    });

    return {
      // Of every invoice asked for, also when the list below is shorter.
      totals: sums.map((g) => ({
        status: g.status,
        currency: g.currency,
        invoices: g._count._all,
        amount: (g._sum.total ?? 0) / 100,
      })),
      listed: invoices.length,
      recentInvoices: invoices.map((i) => ({
        invoiceNumber: i.invoiceNumber,
        status: i.status,
        currency: i.currency,
        total: Number(i.total || 0) / 100,
        paidAt: clockIn(i.paidAt, timezone),
        createdAt: clockIn(i.createdAt, timezone),
      })),
    };
  }

  async queryTeamAndStaff(
    tenantId: string,
    args: z.infer<typeof QueryTeamAndStaffSchema>,
  ) {
    const [users, memberships, staff] = await Promise.all([
      this.prisma.user.findMany({
        where: { tenantId, ...(args.role ? { role: args.role } : {}) },
        select: { id: true, name: true, role: true, allowedLocationIds: true },
      }),
      this.prisma.membership.findMany({
        where: { tenantId },
        select: { userId: true, status: true, scope: true, locationIds: true },
      }),
      this.prisma.staff.findMany({
        where: {
          tenantId,
          ...(args.locationId ? { locationId: args.locationId } : {}),
        },
        select: {
          id: true,
          userId: true,
          name: true,
          title: true,
          status: true,
          location: { select: { name: true } },
          services: { select: { name: true } },
        },
      }),
    ]);

    const memByUser = new Map(memberships.map((m) => [m.userId, m]));
    const rows = users
      .map((u) => {
        const m = memByUser.get(u.id);
        const s = staff.find((st) => st.userId === u.id);
        return {
          name: u.name || s?.name || 'Team member',
          role: u.role,
          status: m?.status ?? 'ACTIVE',
          branchScope: m?.scope ?? 'ALL_BRANCHES',
          title: s?.title ?? null,
          services: s?.services.map((x) => x.name) ?? [],
        };
      })
      .filter((r) => !args.status || r.status === args.status);

    return {
      totalUsers: rows.length,
      kioskOnlyStaff: staff.filter((s) => !s.userId).length,
      members: rows,
    };
  }

  async queryQueuesAndSlas(
    tenantId: string,
    args: z.infer<typeof QueryQueuesAndSlasSchema>,
  ) {
    const [queues, slas] = await Promise.all([
      this.prisma.queue.findMany({
        where: {
          tenantId,
          ...(args.locationId ? { locationId: args.locationId } : {}),
        },
        select: {
          id: true,
          name: true,
          status: true,
          maxCapacity: true,
          tokenDisplayConfig: true,
          location: { select: { name: true } },
          _count: { select: { visits: true } },
        },
      }),
      this.prisma.slaPolicy.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          warningThresholdMins: true,
          breachThresholdMins: true,
        },
      }),
    ]);
    return { queues, slaPolicies: slas };
  }

  async queryDeliveryLogs(
    tenantId: string,
    args: z.infer<typeof QueryDeliveryLogsSchema>,
  ) {
    const logs = await this.prisma.notificationLog.findMany({
      where: {
        tenantId,
        ...(args.channel ? { channel: args.channel } : {}),
        ...(args.status ? { status: args.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: args.limit ?? 20,
      select: {
        id: true,
        eventType: true,
        channel: true,
        status: true,
        ticketId: true,
        estimatedCostUsd: true,
        errorCode: true,
        createdAt: true,
      },
    });
    return { count: logs.length, logs };
  }

  async queryAuditLogs(
    tenantId: string,
    args: z.infer<typeof QueryAuditLogsSchema>,
  ) {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        tenantId,
        ...(args.entityType ? { resource: args.entityType } : {}),
        NOT: { resource: { startsWith: '/copilot/' } },
      },
      orderBy: { createdAt: 'desc' },
      take: args.limit ?? 20,
      select: {
        action: true,
        resource: true,
        resourceId: true,
        userId: true,
        details: true,
        createdAt: true,
      },
    });
    return {
      count: logs.length,
      // What was asked for is enough; whole answers would fill the question.
      logs: logs.map(({ details, ...log }) => ({
        ...log,
        details: JSON.stringify(
          (details as Record<string, unknown> | null)?.request ?? details ?? {},
        ).slice(0, 200),
      })),
    };
  }

  async listCopilotDrafts(
    tenantId: string,
    args: z.infer<typeof ListCopilotDraftsSchema>,
  ) {
    const drafts = await this.prisma.copilotActionDraft.findMany({
      where: {
        tenantId,
        ...(args.status !== 'ALL' ? { status: args.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: args.limit ?? 10,
      select: {
        id: true,
        toolName: true,
        entityType: true,
        status: true,
        diffSummary: true,
        createdAt: true,
        appliedAt: true,
        undoneAt: true,
      },
    });
    return { count: drafts.length, drafts };
  }
}
