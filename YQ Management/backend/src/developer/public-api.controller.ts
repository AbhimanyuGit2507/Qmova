import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Optional,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Prisma, VisitState } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { UsageService } from '../usage/usage.service';
import { withTenant } from '../prisma/with-tenant';
import { decrypt } from '../utils/encryption.util';
import { ApiKeyGuard, RequireScope } from './api-key.guard';

// Deliberately a short, explicit list: integrations get what they need to
// show or sync a visit, and nothing clinical or payment-related.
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
  service: { select: { id: true, name: true } },
  queue: { select: { id: true, name: true } },
  location: { select: { id: true, name: true } },
  customer: { select: { name: true } },
} satisfies Prisma.VisitSelect;

const MAX_PAGE = 100;

const parseState = (value: string): VisitState => {
  if (!(value in VisitState)) {
    throw new BadRequestException(
      `status must be one of ${Object.keys(VisitState).join(', ')}.`,
    );
  }
  return value as VisitState;
};

const parseDate = (value: string | undefined, label: string) => {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException(`${label} is not a valid date.`);
  }
  return d;
};

/** Read-only API for a workspace's own integrations, authenticated with an API key. */
@Controller('public-api/v1')
@UseGuards(ApiKeyGuard)
export class PublicApiController {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly subscriptionService?: SubscriptionService,
    @Optional() private readonly usageService?: UsageService,
  ) {}

  @Get('visits')
  @RequireScope('visits:read')
  async listVisits(
    @Req() req: { user: { tenantId: string } },
    @Query('limit') limitRaw?: string,
    @Query('after') after?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('locationId') locationId?: string,
  ) {
    if (this.subscriptionService) {
      await this.subscriptionService.requireFeature(
        req.user.tenantId,
        'apiAccess',
        'Developer API Access',
      );
    }
    void this.usageService?.recordUsage(req.user.tenantId, { apiCalls: 1 });
    const limit = Math.min(
      Math.max(parseInt(limitRaw ?? '50', 10) || 50, 1),
      MAX_PAGE,
    );
    const gte = parseDate(from, 'from');
    const lte = parseDate(to, 'to');

    const where: Prisma.VisitWhereInput = {
      tenantId: req.user.tenantId,
      ...(status ? { currentState: parseState(status) } : {}),
      ...(locationId ? { locationId } : {}),
      ...(gte || lte
        ? { createdAt: { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) } }
        : {}),
    };

    // One extra row tells us whether there is another page without a count query.
    // Runs under the tenant row-level-security setting as a backstop to the
    // tenantId filter above (see prisma/with-tenant.ts).
    const rows = await withTenant(this.prisma, req.user.tenantId, (tx) =>
      tx.visit.findMany({
        where,
        select: visitSelect,
        orderBy: { id: 'asc' },
        take: limit + 1,
        ...(after ? { cursor: { id: after }, skip: 1 } : {}),
      }),
    );
    const hasMore = rows.length > limit;
    const data = (hasMore ? rows.slice(0, limit) : rows).map((v) =>
      v.customer?.name
        ? { ...v, customer: { name: decrypt(v.customer.name) } }
        : v,
    );
    return {
      data,
      nextCursor: hasMore ? data[data.length - 1].id : null,
    };
  }

  @Get('visits/:id')
  @RequireScope('visits:read')
  async getVisit(
    @Req() req: { user: { tenantId: string } },
    @Param('id') id: string,
  ) {
    if (this.subscriptionService) {
      await this.subscriptionService.requireFeature(
        req.user.tenantId,
        'apiAccess',
        'Developer API Access',
      );
    }
    void this.usageService?.recordUsage(req.user.tenantId, { apiCalls: 1 });
    const visit = await withTenant(this.prisma, req.user.tenantId, (tx) =>
      tx.visit.findFirst({
        where: { id, tenantId: req.user.tenantId },
        select: visitSelect,
      }),
    );
    if (!visit) throw new NotFoundException('Visit not found.');
    if (visit.customer?.name) {
      return {
        ...visit,
        customer: { name: decrypt(visit.customer.name) },
      };
    }
    return visit;
  }
}
