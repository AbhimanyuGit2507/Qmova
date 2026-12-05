import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(
    userId: string | null,
    tenantId: string | null,
    customerId: string | null,
    action: string,
    resource: string | null,
    resourceId?: string | null,
    endpoint?: string | null,
    method?: string | null,
    statusCode?: number | null,
    durationMs?: number | null,
    details?: Record<string, unknown>,
    ipAddress?: string | null,
    userAgent?: string | null,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId,
          userId,
          customerId,
          action,
          resource,
          resourceId,
          endpoint,
          method,
          statusCode,
          durationMs,
          details: details as any,
          ipAddress,
          userAgent,
        },
      });
      this.logger.log(`Audit: ${action} ${resource || ''} ${resourceId || ''}`);
    } catch (error) {
      this.logger.error(
        `Failed to create audit log: ${action} ${resource}`,
        error,
      );
    }
  }

  private buildWhere(
    tenantId: string,
    filters?: {
      action?: string;
      status?: string;
      startDate?: string;
      endDate?: string;
    },
  ): Prisma.AuditLogWhereInput {
    const where: Prisma.AuditLogWhereInput = { tenantId };

    if (filters?.action) {
      where.action = { contains: filters.action, mode: 'insensitive' };
    }

    if (filters?.status) {
      if (filters.status === 'success') {
        where.statusCode = { gte: 200, lt: 400 };
      } else if (filters.status === 'error') {
        where.statusCode = { gte: 400 };
      }
    }

    if (filters?.startDate || filters?.endDate) {
      where.createdAt = {};
      if (filters.startDate) {
        where.createdAt.gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        where.createdAt.lte = new Date(filters.endDate);
      }
    }
    return where;
  }

  /**
   * Every matching entry as CSV, oldest first, read a page at a time so a
   * large history never sits in memory. Capped so one export cannot run forever.
   */
  async *exportCsv(
    tenantId: string,
    filters?: {
      action?: string;
      status?: string;
      startDate?: string;
      endDate?: string;
    },
  ): AsyncGenerator<string> {
    const PAGE = 1000;
    const MAX_ROWS = 100_000;
    const where = this.buildWhere(tenantId, filters);
    const cell = (
      v: string | number | boolean | Date | object | null | undefined,
    ) => {
      if (v === null || v === undefined) return '';
      let t =
        v instanceof Date
          ? v.toISOString()
          : typeof v === 'object'
            ? JSON.stringify(v)
            : String(v);
      // Spreadsheet apps run cells that start with these as formulas.
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    yield 'time,user,action,resource,resource_id,method,endpoint,status,duration_ms,ip,details\n';

    let cursor: string | undefined;
    let sent = 0;
    while (sent < MAX_ROWS) {
      const rows = await this.prisma.auditLog.findMany({
        where,
        orderBy: { id: 'asc' },
        take: PAGE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (!rows.length) return;
      const users = await this.prisma.user.findMany({
        where: {
          id: {
            in: [
              ...new Set(rows.map((r) => r.userId).filter(Boolean)),
            ] as string[],
          },
        },
        select: { id: true, email: true },
      });
      const email = new Map(users.map((u) => [u.id, u.email]));
      yield rows
        .map((r) =>
          [
            r.createdAt,
            (r.userId && email.get(r.userId)) || r.userId,
            r.action,
            r.resource,
            r.resourceId,
            r.method,
            r.endpoint,
            r.statusCode,
            r.durationMs,
            r.ipAddress,
            r.details,
          ]
            .map(cell)
            .join(','),
        )
        .join('\n') + '\n';
      sent += rows.length;
      cursor = rows[rows.length - 1].id;
      if (rows.length < PAGE) return;
    }
  }

  async getLogsForTenant(
    tenantId: string,
    skip = 0,
    take = 50,
    filters?: {
      action?: string;
      status?: string;
      startDate?: string;
      endDate?: string;
    },
  ) {
    const where = this.buildWhere(tenantId, filters);

    const [rawLogs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.auditLog.count({
        where,
      }),
    ]);

    const userIds = Array.from(
      new Set(rawLogs.map((l) => l.userId).filter(Boolean)),
    ) as string[];
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, email: true, role: true },
    });

    const userMap = new Map(users.map((u) => [u.id, u]));

    const data = rawLogs.map((log) => ({
      ...log,
      user: log.userId ? userMap.get(log.userId) : null,
    }));

    return { data, total, skip, take };
  }
}
