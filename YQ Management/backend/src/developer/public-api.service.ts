import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus, Prisma, VisitState } from '@prisma/client';
import { createHash } from 'crypto';
import { assertTenantOwns } from '../common/tenant-ownership';
import { PrismaService } from '../prisma/prisma.service';
import { withTenant } from '../prisma/with-tenant';
import { RedisService } from '../redis/redis.service';
import { decrypt } from '../utils/encryption.util';
import { VisitService } from '../visit/visit.service';
import type { CreateVisitRequestDto } from './dto/public-api.dto';

// Deliberately short, explicit lists: integrations get what they need to show
// or sync a record, and nothing clinical or payment-related.
const named = { select: { id: true, name: true } } as const;
const visitSelect = {
  id: true,
  displayId: true,
  currentState: true,
  source: true,
  createdAt: true,
  scheduledTime: true,
  checkInTime: true,
  serviceStart: true,
  completedAt: true,
  rating: true,
  service: named,
  queue: named,
  location: named,
  customer: { select: { name: true } },
} satisfies Prisma.VisitSelect;
const appointmentSelect = {
  id: true,
  status: true,
  bookingSource: true,
  scheduledStart: true,
  scheduledEnd: true,
  createdAt: true,
  service: named,
  location: named,
  staff: named,
  customer: { select: { name: true } },
} satisfies Prisma.AppointmentSelect;
const serviceSelect = {
  id: true,
  name: true,
  description: true,
  locationId: true,
  expectedDuration: true,
  allowAppointments: true,
  basePrice: true,
  priceCurrency: true,
} satisfies Prisma.ServiceSelect;
const locationSelect = {
  id: true,
  name: true,
  address: true,
  city: true,
  timezone: true,
} satisfies Prisma.LocationSelect;

const MAX_PAGE = 100;
const IDEMPOTENCY_SECONDS = 24 * 60 * 60;
// Longer than any create takes, short enough that a crash does not block retries.
const IDEMPOTENCY_PENDING_SECONDS = 60;

export interface PageQuery {
  limit?: string;
  after?: string;
}
export interface ListQuery extends PageQuery {
  status?: string;
  from?: string;
  to?: string;
  locationId?: string;
}

const parseEnum = <T extends string>(
  value: string | undefined,
  allowed: Record<string, T>,
): T | undefined => {
  if (!value) return undefined;
  if (!Object.keys(allowed).includes(value)) {
    throw new BadRequestException(
      `status must be one of ${Object.keys(allowed).join(', ')}.`,
    );
  }
  return allowed[value];
};

const parseDate = (value: string | undefined, label: string) => {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException(`${label} is not a valid date.`);
  }
  return d;
};

const range = (q: ListQuery) => {
  const gte = parseDate(q.from, 'from');
  const lte = parseDate(q.to, 'to');
  return gte || lte
    ? { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) }
    : undefined;
};

const withPlainName = <T extends { customer: { name: string } | null }>(
  row: T,
): T =>
  row.customer?.name
    ? { ...row, customer: { name: decrypt(row.customer.name) } }
    : row;

/** Reads run under the tenant row-level-security setting as a second lock. */
@Injectable()
export class PublicApiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visits: VisitService,
    private readonly redis: RedisService,
  ) {}

  async listVisits(tenantId: string, q: ListQuery) {
    const createdAt = range(q);
    const currentState = parseEnum(q.status, VisitState);
    const { data, nextCursor } = await this.page(q, (paging) =>
      withTenant(this.prisma, tenantId, (tx) =>
        tx.visit.findMany({
          where: {
            tenantId,
            ...(currentState ? { currentState } : {}),
            ...(q.locationId ? { locationId: q.locationId } : {}),
            ...(createdAt ? { createdAt } : {}),
          },
          select: visitSelect,
          ...paging,
        }),
      ),
    );
    return { data: data.map(withPlainName), nextCursor };
  }

  async getVisit(tenantId: string, id: string) {
    const visit = await withTenant(this.prisma, tenantId, (tx) =>
      tx.visit.findFirst({ where: { id, tenantId }, select: visitSelect }),
    );
    if (!visit) throw new NotFoundException('Visit not found.');
    return withPlainName(visit);
  }

  async listAppointments(tenantId: string, q: ListQuery) {
    const scheduledStart = range(q);
    const status = parseEnum(q.status, AppointmentStatus);
    const { data, nextCursor } = await this.page(q, (paging) =>
      withTenant(this.prisma, tenantId, (tx) =>
        tx.appointment.findMany({
          where: {
            tenantId,
            ...(status ? { status } : {}),
            ...(q.locationId ? { locationId: q.locationId } : {}),
            ...(scheduledStart ? { scheduledStart } : {}),
          },
          select: appointmentSelect,
          ...paging,
        }),
      ),
    );
    return { data: data.map(withPlainName), nextCursor };
  }

  async getAppointment(tenantId: string, id: string) {
    const row = await withTenant(this.prisma, tenantId, (tx) =>
      tx.appointment.findFirst({
        where: { id, tenantId },
        select: appointmentSelect,
      }),
    );
    if (!row) throw new NotFoundException('Appointment not found.');
    return withPlainName(row);
  }

  listServices(tenantId: string, q: PageQuery & { locationId?: string }) {
    return this.page(q, (paging) =>
      withTenant(this.prisma, tenantId, (tx) =>
        tx.service.findMany({
          where: {
            tenantId,
            isArchived: false,
            // A service without a location is offered at every location.
            ...(q.locationId
              ? { OR: [{ locationId: q.locationId }, { locationId: null }] }
              : {}),
          },
          select: serviceSelect,
          ...paging,
        }),
      ),
    );
  }

  listLocations(tenantId: string, q: PageQuery) {
    return this.page(q, (paging) =>
      withTenant(this.prisma, tenantId, (tx) =>
        tx.location.findMany({
          where: { tenantId },
          select: locationSelect,
          ...paging,
        }),
      ),
    );
  }

  /**
   * Adds a walk-in through the same path as the front desk, so tickets, plan
   * limits, service steps and messages all behave the same. Repeating a call
   * with the same Idempotency-Key returns the first visit.
   */
  async createVisit(
    tenantId: string,
    dto: CreateVisitRequestDto,
    idempotencyKey?: string,
  ) {
    if (idempotencyKey && idempotencyKey.length > 200) {
      throw new BadRequestException('Idempotency-Key is too long.');
    }
    const slot =
      idempotencyKey &&
      `api-idem:${tenantId}:${createHash('sha256').update(idempotencyKey).digest('hex')}`;
    if (slot) {
      const claimed = await this.redis.client.set(
        slot,
        'pending',
        'EX',
        IDEMPOTENCY_PENDING_SECONDS,
        'NX',
      );
      if (claimed !== 'OK') {
        const earlier = await this.redis.client.get(slot);
        if (earlier && earlier !== 'pending') {
          return this.getVisit(tenantId, earlier);
        }
        throw new ConflictException(
          'A call with this Idempotency-Key is still running. Try again shortly.',
        );
      }
    }

    let id: string;
    try {
      const queueId = await this.findQueue(tenantId, dto);
      const visit = await this.visits.joinQueue(
        queueId,
        {
          name: dto.customerName.trim(),
          phone: dto.phone || null,
          email: dto.email || null,
          serviceId: dto.serviceId,
          accompanyingGuests: dto.accompanyingGuests ?? 0,
        },
        { staff: true, publicPhone: true },
      );
      id = visit.id;
    } catch (err) {
      // Nothing was created, so the same key may be used again.
      if (slot) await this.redis.client.del(slot);
      throw err;
    }
    if (slot) await this.redis.client.set(slot, id, 'EX', IDEMPOTENCY_SECONDS);
    return this.getVisit(tenantId, id);
  }

  async cancelVisit(tenantId: string, id: string, reason?: string) {
    await this.visits.cancelVisit(
      id,
      tenantId,
      undefined,
      'API',
      reason?.trim() || 'Cancelled by a connected system',
    );
    return this.getVisit(tenantId, id);
  }

  private async findQueue(
    tenantId: string,
    dto: CreateVisitRequestDto,
  ): Promise<string> {
    await assertTenantOwns(this.prisma, tenantId, {
      locationId: dto.locationId,
      serviceId: dto.serviceId,
      queueId: dto.queueId,
    });
    const queue = await this.prisma.queue.findFirst({
      where: {
        tenantId,
        locationId: dto.locationId,
        services: { some: { id: dto.serviceId } },
        ...(dto.queueId ? { id: dto.queueId } : { status: 'ACTIVE' }),
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!queue) {
      throw new BadRequestException(
        dto.queueId
          ? 'That queue does not offer this service at this location.'
          : 'No open queue offers this service at this location.',
      );
    }
    return queue.id;
  }

  /** One extra row tells whether there is another page without a count query. */
  private async page<T extends { id: string }>(
    q: PageQuery,
    find: (paging: {
      orderBy: { id: 'asc' };
      take: number;
      cursor?: { id: string };
      skip?: number;
    }) => Promise<T[]>,
  ) {
    const limit = Math.min(
      Math.max(parseInt(q.limit ?? '50', 10) || 50, 1),
      MAX_PAGE,
    );
    const rows = await find({
      orderBy: { id: 'asc' },
      take: limit + 1,
      ...(q.after ? { cursor: { id: q.after }, skip: 1 } : {}),
    });
    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    return { data, nextCursor: hasMore ? data[data.length - 1].id : null };
  }
}
