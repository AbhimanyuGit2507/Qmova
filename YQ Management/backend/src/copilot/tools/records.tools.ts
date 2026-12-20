import { z } from 'zod';
import { PrismaService } from '../../prisma/prisma.service';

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

function maskPhone(phone?: string | null): string {
  if (!phone) return '—';
  return phone.length > 6 ? `${phone.slice(0, 3)}***${phone.slice(-3)}` : '***';
}

export class RecordsTools {
  constructor(private readonly prisma: PrismaService) {}

  async queryLiveQueue(
    tenantId: string,
    args: z.infer<typeof QueryLiveQueueSchema>,
  ) {
    const states =
      args.status === 'ALL'
        ? ['WAITING', 'CALLED', 'IN_SERVICE', 'CREATED']
        : [args.status];
    const visits = await this.prisma.visit.findMany({
      where: {
        tenantId,
        ...(args.locationId ? { locationId: args.locationId } : {}),
        currentState: { in: states as any },
      },
      orderBy: { createdAt: 'asc' },
      take: args.limit ?? 20,
      select: {
        id: true,
        displayId: true,
        currentState: true,
        createdAt: true,
        service: { select: { name: true } },
        location: { select: { name: true } },
        customer: { select: { name: true } },
        staff: { select: { name: true } },
      },
    });
    const now = Date.now();
    return {
      count: visits.length,
      visits: visits.map((v) => ({
        ticket: v.displayId || v.id.slice(0, 6),
        state: v.currentState,
        service: v.service?.name ?? null,
        branch: v.location?.name ?? null,
        customer: v.customer?.name ?? 'Walk-in',
        assignedStaff: v.staff?.name ?? null,
        waitMinutes: Math.max(
          0,
          Math.round((now - v.createdAt.getTime()) / 60000),
        ),
      })),
    };
  }

  async queryAppointments(
    tenantId: string,
    args: z.infer<typeof QueryAppointmentsSchema>,
  ) {
    const start = args.dateFrom
      ? new Date(args.dateFrom)
      : new Date(new Date().setHours(0, 0, 0, 0));
    const end = args.dateTo
      ? new Date(args.dateTo)
      : new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    const appointments = await this.prisma.appointment.findMany({
      where: {
        tenantId,
        ...(args.locationId ? { locationId: args.locationId } : {}),
        ...(args.status ? { status: args.status as any } : {}),
        scheduledStart: { gte: start, lte: end },
      },
      orderBy: { scheduledStart: 'asc' },
      take: args.limit ?? 20,
      select: {
        id: true,
        status: true,
        scheduledStart: true,
        customer: { select: { name: true, phone: true } },
        service: { select: { name: true } },
        location: { select: { name: true } },
        staff: { select: { name: true } },
      },
    });
    return {
      count: appointments.length,
      window: { from: start.toISOString(), to: end.toISOString() },
      appointments: appointments.map((a) => ({
        id: a.id,
        status: a.status,
        scheduledStart: a.scheduledStart,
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
    const where: Record<string, unknown> = { tenantId };
    if (args.status) where.status = args.status;
    if (args.dateFrom || args.dateTo) {
      where.createdAt = {
        ...(args.dateFrom ? { gte: new Date(args.dateFrom) } : {}),
        ...(args.dateTo ? { lte: new Date(args.dateTo) } : {}),
      };
    }

    const invoices = await this.prisma.visitInvoice.findMany({
      where: where as any,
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

    const summaryByStatus: Record<
      string,
      { count: number; totalMinor: number }
    > = {};
    for (const inv of invoices) {
      const k = String(inv.status);
      if (!summaryByStatus[k]) summaryByStatus[k] = { count: 0, totalMinor: 0 };
      summaryByStatus[k].count += 1;
      summaryByStatus[k].totalMinor += Number(inv.total || 0);
    }

    return {
      count: invoices.length,
      summaryByStatus,
      recentInvoices: invoices.map((i) => ({
        invoiceNumber: i.invoiceNumber,
        status: i.status,
        currency: i.currency,
        total: Number(i.total || 0) / 100,
        paidAt: i.paidAt,
        createdAt: i.createdAt,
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
    return { count: logs.length, logs };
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
