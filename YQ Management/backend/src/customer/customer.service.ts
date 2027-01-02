import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { UpdateCustomerDto } from './dto/customer.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  getBranchScope,
  type BranchScopedUser,
} from '../membership/branch-scope.util';
import { getPhoneVariants } from '../common/phone.util';
import { contactWhere, pickPerson } from './same-person';

/**
 * Customers a branch-limited caller may see: anyone with a visit or
 * appointment at their branches, plus customers with no history yet (a freshly
 * added customer must not vanish for the person who added them). `undefined`
 * (all branches) means no restriction.
 */
export function customerBranchWhere(
  locationIds?: string[],
): Prisma.CustomerWhereInput {
  if (!locationIds) return {};
  const at = { locationId: { in: locationIds } };
  return {
    OR: [
      { visits: { some: at } },
      { appointments: { some: at } },
      { AND: [{ visits: { none: {} } }, { appointments: { none: {} } }] },
    ],
  };
}

/** The branches a caller is limited to, or undefined when unrestricted. */
export function restrictedLocationIds(
  user: BranchScopedUser | null | undefined,
): string[] | undefined {
  const scope = getBranchScope(user);
  return scope.all ? undefined : scope.locationIds;
}

@Injectable()
export class CustomerService {
  constructor(private prisma: PrismaService) {}

  async create(
    tenantId: string,
    data: { name: string; phone?: string; email?: string },
    locationIds?: string[],
  ) {
    if (!data.name?.trim()) throw new BadRequestException('Enter a name.');
    // Booking forms post here on every submit (and again for a series preview).
    // Same contact and same person is one record; a name alone is not.
    const contact = contactWhere(data);
    if (contact.length > 0) {
      const people = await this.prisma.extendedClient.customer.findMany({
        where: {
          tenantId,
          erasedAt: null,
          // Never hand a branch-scoped caller another branch's record.
          AND: [{ OR: contact }, customerBranchWhere(locationIds)],
        },
        orderBy: { updatedAt: 'desc' },
        take: 25,
      });
      const existing = pickPerson(people, data.name);
      if (existing) return existing;
    }
    return this.prisma.extendedClient.customer.create({
      data: {
        tenantId,
        name: data.name,
        phone: data.phone,
        email: data.email,
      },
    });
  }

  /**
   * `locationIds` limits the list to customers seen at those branches (and
   * their visit stats to those branches); omit it for the whole organisation.
   */
  async findAll(
    tenantId: string,
    cursor?: string,
    limit: number = 50,
    locationIds?: string[],
  ) {
    const customers = await this.prisma.extendedClient.customer.findMany({
      where: {
        tenantId,
        ...customerBranchWhere(locationIds),
      },
      take: limit + 1, // fetch one extra to see if there's a next page
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { createdAt: 'desc' },
    });

    let nextCursor: string | undefined = undefined;
    if (customers.length > limit) {
      const nextItem = customers.pop();
      nextCursor = nextItem?.id;
    }

    const totals = await this.visitTotals(
      tenantId,
      customers.map((c: { id: string }) => c.id),
      locationIds,
    );
    const items = customers.map((c: any) => {
      const seen = totals.get(c.id);
      const maxCreatedAt = seen?.lastAt.getTime() ?? 0;

      let avgWaitMinutesStr = '—';
      if (seen?.avgMs != null) {
        const mins = Math.round(seen.avgMs / 60000);
        avgWaitMinutesStr = mins < 1 ? '<1 min' : `${mins} min`;
      }

      let lastVisitLabelStr = '—';
      if (seen) {
        const diffDays = Math.floor((Date.now() - maxCreatedAt) / 86400000);
        if (diffDays === 0) lastVisitLabelStr = 'Today';
        else if (diffDays === 1) lastVisitLabelStr = 'Yesterday';
        else if (diffDays < 30) lastVisitLabelStr = `${diffDays}d ago`;
        else
          lastVisitLabelStr = new Date(maxCreatedAt).toLocaleDateString(
            'en-US',
            { month: 'short', day: 'numeric', year: 'numeric' },
          );
      }

      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        email: c.email,
        isVip: c.isVip,
        isBlocked: c.isBlocked,
        notes: c.notes,
        totalVisits: seen?.visits ?? 0,
        avgWaitMinutes: avgWaitMinutesStr,
        lastVisitLabel: lastVisitLabelStr,
        lastVisitMs: maxCreatedAt,
      };
    });

    return { items, nextCursor };
  }

  /** Visits, last visit and average time per customer, added up by the database. */
  private async visitTotals(
    tenantId: string,
    customerIds: string[],
    locationIds?: string[],
  ) {
    type Row = {
      id: string;
      visits: number;
      lastAt: Date;
      avgMs: number | null;
    };
    if (customerIds.length === 0) return new Map<string, Row>();
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT "customerId" AS id, count(*)::int AS visits,
        max("createdAt") AS "lastAt",
        (extract(epoch FROM avg("completedAt" - "createdAt")) * 1000)::float8
          AS "avgMs"
      FROM "Visit"
      WHERE "tenantId" = ${tenantId} AND "customerId" = ANY(${customerIds})
        ${locationIds ? Prisma.sql`AND "locationId" = ANY(${locationIds})` : Prisma.empty}
      GROUP BY 1`;
    return new Map(rows.map((row) => [row.id, row]));
  }

  /** 403 when a branch-limited caller has no link to this customer's branches. */
  async assertCustomerInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    customerId: string,
  ): Promise<void> {
    const ids = restrictedLocationIds(user);
    if (!ids || !customerId) return;
    const visible = await this.prisma.extendedClient.customer.findFirst({
      where: { id: customerId, tenantId, ...customerBranchWhere(ids) },
      select: { id: true },
    });
    if (visible) return;
    const exists = await this.prisma.extendedClient.customer.findFirst({
      where: { id: customerId, tenantId },
      select: { id: true },
    });
    // Unknown ids pass so the handler returns its usual 404.
    if (exists) {
      throw new ForbiddenException('You do not have access to this customer.');
    }
  }

  /** People already on file for a name or number being typed at the desk. */
  async lookup(tenantId: string, query: string, locationIds?: string[]) {
    const q = query.trim();
    const digits = q.replace(/\D/g, '');
    const byPhone = digits.length >= 6 && !/\p{L}/u.test(q);
    if (!byPhone && q.length < 3) return [];
    const people = await this.prisma.extendedClient.customer.findMany({
      where: {
        tenantId,
        erasedAt: null,
        AND: [
          byPhone
            ? {
                OR: [
                  ...contactWhere({ phone: q }),
                  { phone: { contains: digits.replace(/^0/, '') } },
                ],
              }
            : {
                AND: q.split(/\s+/).map((word) => ({
                  name: { contains: word, mode: 'insensitive' as const },
                })),
              },
          customerBranchWhere(locationIds),
        ],
      },
      orderBy: { updatedAt: 'desc' },
      take: 6,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        isVip: true,
        isBlocked: true,
        _count: { select: { visits: true } },
        visits: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true },
        },
      },
    });
    return people.map(({ _count, visits, ...person }: any) => ({
      ...person,
      visitCount: _count.visits,
      lastVisitAt: visits[0]?.createdAt ?? null,
    }));
  }

  async findByPhone(phone: string, tenantId: string, locationIds?: string[]) {
    const { variants, digits } = getPhoneVariants(phone);
    const conditions: any[] = [{ phone: { in: variants } }];
    if (digits.length >= 7) {
      conditions.push({ phone: { contains: digits.slice(-10) } });
    }

    const customer = await this.prisma.extendedClient.customer.findFirst({
      where: {
        tenantId,
        AND: [{ OR: conditions }, customerBranchWhere(locationIds)],
      },
      include: {
        visits: {
          ...(locationIds
            ? { where: { locationId: { in: locationIds } } }
            : {}),
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            service: { include: { serviceFlow: true } },
            queue: { include: { location: true } },
            location: true,
            bookingPayments: true,
            visitInvoice: true,
            visitSteps: {
              include: { templateStep: true },
              orderBy: { stepOrder: 'asc' },
            },
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException(`Customer not found with phone ${phone}`);
    }

    let age: number | null = null;
    let gender: string | null = null;
    for (const v of customer.visits || []) {
      // Map visitSteps to steps for frontend convenience
      v.steps = v.visitSteps;
      const meta = v.metadata || {};
      const form = v.formResponses || {};
      if (!age && (meta.age || form.age)) {
        const parsed = parseInt(meta.age || form.age, 10);
        if (!isNaN(parsed)) age = parsed;
      }
      if (!gender && (meta.gender || form.gender)) {
        gender = String(meta.gender || form.gender);
      }
      if (age && gender) break;
    }

    return {
      ...customer,
      age,
      gender,
    };
  }

  async findOne(id: string, tenantId: string, locationIds?: string[]) {
    const customer = await this.prisma.extendedClient.customer.findFirst({
      where: { id, tenantId, ...customerBranchWhere(locationIds) },
      include: {
        visits: {
          ...(locationIds
            ? { where: { locationId: { in: locationIds } } }
            : {}),
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            service: { include: { serviceFlow: true } },
            queue: { include: { location: true } },
            location: true,
            bookingPayments: true,
            visitInvoice: true,
            visitSteps: {
              include: { templateStep: true },
              orderBy: { stepOrder: 'asc' },
            },
          },
        },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    let age: number | null = null;
    let gender: string | null = null;
    for (const v of customer.visits || []) {
      // Map visitSteps to steps for frontend convenience
      v.steps = v.visitSteps;
      const meta = v.metadata || {};
      const form = v.formResponses || {};
      if (!age && (meta.age || form.age)) {
        const parsed = parseInt(meta.age || form.age, 10);
        if (!isNaN(parsed)) age = parsed;
      }
      if (!gender && (meta.gender || form.gender)) {
        gender = String(meta.gender || form.gender);
      }
      if (age && gender) break;
    }

    return {
      ...customer,
      age,
      gender,
    };
  }

  async update(id: string, tenantId: string, given: UpdateCustomerDto) {
    const customer = await this.prisma.extendedClient.customer.findFirst({
      where: { id, tenantId },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    const { name, phone, email, notes, isVip, isBlocked } = given;
    return this.prisma.extendedClient.customer.update({
      where: { id },
      data: { name, phone, email, notes, isVip, isBlocked },
    });
  }
}
