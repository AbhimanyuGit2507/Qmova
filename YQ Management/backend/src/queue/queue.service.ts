import { awaitingPayment } from '../visit/awaiting-payment';
import { hasWhatsApp } from '../whatsapp/whatsapp-provider';
import {
  markVisitCalled,
  calledByColleague,
  placeToGo,
} from '../visit/called-marker';
import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  getBranchScope,
  assertLocationAllowed,
  scopeWhere,
  type BranchScopedUser,
} from '../membership/branch-scope.util';
import { RedisService } from '../redis/redis.service';
import { QueueStatus, VisitState } from '@prisma/client';
import { QueueGateway } from './queue.gateway';
import { CreateQueueDto, UpdateQueueDto } from './dto/queue.dto';
import {
  assertTenantOwns,
  assertTenantOwnsAll,
} from '../common/tenant-ownership';
import { WebhooksService } from '../webhooks/webhooks.service';
import { VisitService } from '../visit/visit.service';
import { SubscriptionService } from '../subscription/subscription.service';

import { resolveTvPrivacyMode } from '../common/privacy.util';
import { compareWaiting } from '@yq/shared';
import { whyLinesClosed } from './line-open';
import { lineOutlooks, type LineOutlook } from './line-outlook';
import { publicCalledList, publicWaitingList } from './waiting-today';
import {
  STAGE_IN_LINE,
  joinPlace,
  loadLines,
  waitingFor,
  waitingInOrder,
} from '../visit/queue-place';

import { readSmartRules, tooLateToJoin } from '../location/smart-rules';
import { acceptsWalkIns } from './walk-in';

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly queueGateway: QueueGateway,
    private readonly webhooksService: WebhooksService,
    private readonly visitService: VisitService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  /** 403 when the queue sits in a branch outside the caller's scope. Unknown ids pass (the handler 404s). */
  async assertQueueInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    queueId: string,
  ): Promise<void> {
    if (getBranchScope(user).all) return;
    const queue = await this.prisma.queue.findFirst({
      where: { id: queueId, tenantId },
      select: { locationId: true },
    });
    assertLocationAllowed(user, queue?.locationId);
  }

  /** Same, for a ticket (visit) addressed by id. */
  async assertTokenInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    visitId: string,
  ): Promise<void> {
    if (getBranchScope(user).all) return;
    const visit = await this.prisma.visit.findFirst({
      where: { id: visitId, tenantId },
      select: { locationId: true },
    });
    assertLocationAllowed(user, visit?.locationId);
  }

  async createQueue(
    tenantId: string,
    data: CreateQueueDto,
    skipLimitCheck: boolean = false,
  ) {
    await this.assertOwn(tenantId, data);

    if (!skipLimitCheck) {
      // SECURITY: Enforce plan limits
      const currentQueuesCount = await this.prisma.queue.count({
        where: { tenantId },
      });

      await this.subscriptionService.checkLimit(
        tenantId,
        'queues',
        currentQueuesCount,
      );
    }

    const queue = await this.prisma.queue.create({
      data: {
        tenantId,
        name: data.name,
        status: QueueStatus.ACTIVE,
        tokenDisplayConfig: data.tokenDisplayConfig && {
          ...data.tokenDisplayConfig,
        },
        locationId: data.locationId,
        services: { connect: data.serviceIds.map((id) => ({ id })) },
      },
    });

    await this.redisService.client.hset(`queue:${queue.id}:state`, {
      status: QueueStatus.ACTIVE,
      name: queue.name,
    });
    return queue;
  }

  private async assertOwn(tenantId: string, data: UpdateQueueDto) {
    await assertTenantOwns(this.prisma, tenantId, {
      locationId: data.locationId,
    });
    await assertTenantOwnsAll(this.prisma, tenantId, {
      serviceIds: data.serviceIds,
    });
  }

  async updateQueueForTenant(
    queueId: string,
    tenantId: string,
    data: UpdateQueueDto,
  ) {
    await this.getQueueByIdForTenant(queueId, tenantId);
    await this.assertOwn(tenantId, data);
    const queue = await this.prisma.queue.update({
      where: { id: queueId },
      data: {
        name: data.name,
        tokenDisplayConfig: data.tokenDisplayConfig && {
          ...data.tokenDisplayConfig,
        },
        locationId: data.locationId,
        maxCapacity:
          data.maxCapacity === undefined ? undefined : data.maxCapacity || null,
        services: data.serviceIds && {
          set: data.serviceIds.map((id) => ({ id })),
        },
      },
    });
    if (data.name) {
      await this.redisService.client.hset(
        `queue:${queueId}:state`,
        'name',
        data.name,
      );
    }
    return queue;
  }

  async deleteQueueForTenant(queueId: string, tenantId: string) {
    await this.getQueueByIdForTenant(queueId, tenantId);
    await this.redisService.client
      .del(`queue:${queueId}:state`)
      .catch(() => {});
    await this.prisma.blockOff.deleteMany({ where: { queueId } });
    await this.prisma.visit.updateMany({
      where: { queueId },
      data: { queueId: null },
    });
    await this.prisma.queue.delete({
      where: { id: queueId },
    });
    return { success: true };
  }

  async purgeUnlinkedQueues(tenantId: string) {
    const unlinkedQueues = await this.prisma.queue.findMany({
      where: {
        tenantId,
        services: { none: {} },
      },
      select: { id: true, name: true },
    });

    const queueIds = unlinkedQueues.map((q) => q.id);
    if (queueIds.length > 0) {
      await this.prisma.blockOff.deleteMany({
        where: { queueId: { in: queueIds } },
      });
      await this.prisma.visit.updateMany({
        where: { queueId: { in: queueIds } },
        data: { queueId: null },
      });
      await this.prisma.queue.deleteMany({
        where: { id: { in: queueIds } },
      });
      for (const q of unlinkedQueues) {
        await this.redisService.client
          .del(`queue:${q.id}:state`)
          .catch(() => {});
      }
    }

    return { success: true, purgedCount: queueIds.length };
  }

  async getQueuesForTenant(
    user: BranchScopedUser & { tenantId: string },
    locationId?: string,
  ) {
    const { serviceIds } = getBranchScope(user);
    return this.prisma.queue.findMany({
      where: scopeWhere(user, {
        tenantId: user.tenantId,
        ...(locationId ? { locationId } : {}),
        // Someone limited to some services only sees the lines of those.
        ...(serviceIds.length
          ? { services: { some: { id: { in: serviceIds } } } }
          : {}),
      }),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        location: true,
        services: true,
        _count: {
          select: {
            visits: {
              where: { currentState: { in: ['WAITING', 'CHECKED_IN'] } },
            },
          },
        },
      },
    });
  }

  /** For the team: which lines are full, or run past closing time. */
  async outlook(
    user: BranchScopedUser & { tenantId: string },
    locationId?: string,
  ): Promise<LineOutlook[]> {
    assertLocationAllowed(user, locationId);
    return lineOutlooks(
      this.prisma,
      await this.getQueuesForTenant(user, locationId),
    );
  }

  async getPublicQueuesForTenant(tenantId: string) {
    const queues = await this.prisma.queue.findMany({
      where: { tenantId, status: { not: QueueStatus.CLOSED } },
      include: {
        services: {
          select: {
            id: true,
            name: true,
            description: true,
            department: true,
            expectedDuration: true,
            communicationConfig: true,
            asksPartySize: true,
            concurrentSlots: true,
            useLocationHours: true,
            businessHoursOverride: true,
            exceptionDatesOverride: true,
          },
        },
        location: {
          select: {
            timezone: true,
            businessHours: true,
            exceptionDates: true,
            smartRules: true,
          },
        },
      },
    });
    const ids = queues.map((q) => q.id);
    const [why, inLine] = await Promise.all([
      whyLinesClosed(this.prisma, ids),
      loadLines(this.prisma, ids),
    ]);
    // This list feeds walk-in screens: hide appointment-only services, and a
    // queue that has nothing else. The config itself stays private.
    return queues.flatMap((queue) => {
      const open = queue.services.filter(acceptsWalkIns);
      if (queue.services.length > 0 && open.length === 0) return [];
      const place = joinPlace(inLine.get(queue.id)!);
      const late = open.map((s) =>
        tooLateToJoin({ ...s, location: queue.location }, place),
      );
      const closed =
        why.get(queue.id) ?? (late.every(Boolean) ? (late[0] ?? null) : null);
      return [
        {
          id: queue.id,
          name: queue.name,
          tenantId: queue.tenantId,
          locationId: queue.locationId,
          formConfig: queue.formConfig,
          // Full or on a break counts as paused for someone at a kiosk.
          status: closed ? QueueStatus.PAUSED : queue.status,
          closedBecause: closed,
          services: open.map(
            ({
              id,
              name,
              description,
              department,
              expectedDuration,
              asksPartySize,
            }) => ({
              id,
              name,
              description,
              department,
              expectedDuration,
              asksPartySize,
            }),
          ),
        },
      ];
    });
  }

  /** What a lobby screen needs to know about its line. Public: keep it short. */
  async getPublicQueue(id: string) {
    const queue = await this.prisma.queue.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        status: true,
        tenantId: true,
        locationId: true,
        location: { select: { name: true, timezone: true } },
      },
    });
    if (!queue) throw new NotFoundException('This line does not exist');
    const why = await whyLinesClosed(this.prisma, [id]);
    return { ...queue, closedBecause: why.get(id) ?? null };
  }

  async getQueueByIdForTenant(id: string, tenantId: string) {
    const queue = await this.prisma.queue.findFirst({
      where: { id, tenantId },
      include: { location: true, services: true },
    });

    if (!queue) {
      throw new NotFoundException('Queue not found');
    }

    return queue;
  }

  async getQueueTokens(queueId: string) {
    const queue = await this.prisma.queue.findUnique({
      where: { id: queueId },
      include: {
        tenant: {
          select: {
            strictPrivacyMode: true,
            customerExperience: true,
            businessType: true,
          },
        },
      },
    });
    return publicWaitingList(
      this.prisma,
      { queueId },
      resolveTvPrivacyMode(queue?.tenant),
    );
  }

  async getQueueTokensForTenant(queueId: string, tenantId: string) {
    await this.getQueueByIdForTenant(queueId, tenantId);
    return this.getQueueTokens(queueId);
  }

  async getRecentlyCalledTokens(queueId: string) {
    const queue = await this.prisma.queue.findUnique({
      where: { id: queueId },
      include: {
        tenant: {
          select: {
            strictPrivacyMode: true,
            customerExperience: true,
            businessType: true,
          },
        },
      },
    });
    const privacyMode = resolveTvPrivacyMode(queue?.tenant);
    return publicCalledList(this.prisma, { queueId }, privacyMode);
  }

  async updateQueueStatus(queueId: string, status: QueueStatus) {
    const queue = await this.prisma.$transaction(async (tx) => {
      const updatedQueue = await tx.queue.update({
        where: { id: queueId },
        data: { status },
      });

      if (status === 'PAUSED_FOR_EMERGENCY') {
        const waitingVisits = await tx.visit.findMany({
          where: { queueId, currentState: 'WAITING' },
          select: { id: true, tenantId: true },
        });

        for (const visit of waitingVisits) {
          await tx.outboxEvent.create({
            data: {
              type: 'QUEUE_EMERGENCY_PAUSED',
              payload: {
                visitId: visit.id,
                queueId,
                tenantId: visit.tenantId,
              },
            },
          });
        }
      }

      return updatedQueue;
    });

    try {
      await this.redisService.client.hset(
        `queue:${queue.id}:state`,
        'status',
        status,
      );
    } catch (err) {
      console.error('Failed to sync queue status to Redis', err);
    }

    this.queueGateway.broadcastQueueUpdate(queueId, 'queue_status_changed', {
      queueId,
      status,
    });
    this.queueGateway.broadcastTenantUpdate(
      queue.tenantId,
      'queue_status_changed',
      {
        queueId,
        locationId: queue.locationId,
        status,
      },
    );
    return queue;
  }

  async updateQueueStatusForTenant(
    queueId: string,
    tenantId: string,
    status: QueueStatus,
  ) {
    await this.getQueueByIdForTenant(queueId, tenantId);
    return this.updateQueueStatus(queueId, status);
  }

  async advanceTurn(queueId: string) {
    const queue = await this.prisma.queue.findUnique({
      where: { id: queueId },
    });
    if (
      queue &&
      (queue.status === 'PAUSED' || queue.status === 'PAUSED_FOR_EMERGENCY')
    ) {
      throw new ConflictException(
        'Queue is currently paused. Please resume the queue to advance turns.',
      );
    }
    return this.visitService.advanceTurn(queueId);
  }

  /**
   * Announce-only: looks up the next WAITING/CHECKED_IN visit in the queue
   * and fires a VISIT_CALLED outbox event WITHOUT changing state.
   * Used by the "Call Next" button in the pipeline panel so the TV
   * announcement plays and WhatsApp is sent, but service does not start yet.
   */
  async announceNext(queueId: string, operatorId?: string) {
    const queue = await this.prisma.queue.findUnique({
      where: { id: queueId },
      include: {
        tenant: {
          select: {
            id: true,
            whatsappConnected: true,
            whatsappInstanceId: true,
            whatsappProvider: true,
            metaCloudPhoneNumberId: true,
          },
        },
        location: { select: { smartRules: true } },
      },
    });
    if (
      queue &&
      (queue.status === 'PAUSED' || queue.status === 'PAUSED_FOR_EMERGENCY')
    ) {
      return {
        announced: false,
        message:
          'Queue is currently paused. Please resume the queue to call the next customer.',
      };
    }

    const previous =
      queue &&
      operatorId &&
      readSmartRules(queue.location?.smartRules).completeOnCallNext
        ? await this.completeCallersVisit(queueId, queue.tenantId, operatorId)
        : undefined;

    // One at a time per line: two counters that press together get two people.
    const next = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`call-next:${queueId}`}))`;
      const waiting = await waitingFor(
        tx,
        operatorId,
        await waitingInOrder(tx, queueId, {
          customer: { select: { name: true, phone: true } },
          service: { select: { name: true } },
          queue: { select: { name: true } },
          visitSteps: STAGE_IN_LINE,
        }),
      );
      const visit = waiting.find(
        (v) => !calledByColleague(v.metadata, operatorId),
      );
      if (!visit) return { someone: waiting.length > 0 };
      const calledTo = await placeToGo(
        tx,
        visit.tenantId,
        operatorId,
        visit.visitSteps,
      );
      const calledAt = await markVisitCalled(
        tx,
        visit.id,
        visit.tenantId,
        new Date(),
        calledTo,
        operatorId,
      );
      return { visit, calledTo, calledAt };
    });

    if (!next.visit) {
      return {
        announced: false,
        message: next.someone
          ? 'A colleague has already called everyone in this line.'
          : 'Nobody is waiting in this line.',
        previous,
      };
    }
    const { visit: nextVisit, calledTo, calledAt } = next;
    await this.prisma.outboxEvent.create({
      data: {
        type: 'VISIT_CALLED',
        payload: {
          visitId: nextVisit.id,
          queueId,
          tenantId: nextVisit.tenantId,
          displayId: nextVisit.displayId,
          customerName: nextVisit.customer?.name,
          serviceName: nextVisit.service?.name,
          queueName: nextVisit.queue?.name,
          resourceName: calledTo ?? undefined,
          calledAt,
          announceOnly: true,
        },
      },
    });

    const isWhatsappConnected = hasWhatsApp(queue?.tenant);

    return {
      announced: true,
      visitId: nextVisit.id,
      displayId: nextVisit.displayId,
      customerName: nextVisit.customer?.name,
      calledTo,
      whatsappConnected: isWhatsappConnected,
      hasCustomerPhone: Boolean(nextVisit.customer?.phone),
      whatsappSent: isWhatsappConnected && Boolean(nextVisit.customer?.phone),
      previous,
    };
  }

  /**
   * Smart Rule "complete previous visit when calling next": finishes the
   * caller's own in-service visit in this queue through the normal
   * completion path. Unpaid visits and visits with stages still ahead stay
   * open, and the desk is told why. Other counters' visits are never touched.
   */
  private async completeCallersVisit(
    queueId: string,
    tenantId: string,
    operatorId: string,
  ): Promise<
    | { visitId: string; completed: true }
    | {
        visitId: string;
        completed: false;
        reason: 'UNPAID' | 'STAGES_LEFT' | 'ERROR';
      }
    | undefined
  > {
    const serving = await this.prisma.visit.findMany({
      where: { queueId, tenantId, currentState: 'IN_SERVICE', operatorId },
      orderBy: { serviceStart: 'desc' },
      take: 20,
      select: {
        id: true,
        metadata: true,
        visitSteps: {
          where: {
            status: { in: ['LOCKED', 'PENDING', 'DEFERRED', 'QUEUED'] },
            type: { not: 'CHECK_OUT' },
          },
          select: { id: true },
        },
      },
    });
    const current = serving.find(
      (v) => !awaitingPayment('IN_SERVICE', v.metadata),
    );
    if (!current) return undefined;
    if (current.visitSteps.length > 0) {
      return { visitId: current.id, completed: false, reason: 'STAGES_LEFT' };
    }
    try {
      const done = await this.visitService.completeService(
        current.id,
        tenantId,
        operatorId,
        { sendToPay: true },
      );
      if (done && 'awaitingPayment' in done) {
        return { visitId: current.id, completed: false, reason: 'UNPAID' };
      }
      return { visitId: current.id, completed: true };
    } catch (err: any) {
      this.logger.warn(
        `Smart rule could not complete visit ${current.id}: ${err?.message}`,
      );
      return { visitId: current.id, completed: false, reason: 'ERROR' };
    }
  }

  async completeToken(visitId: string, tenantId?: string, operatorId?: string) {
    return this.visitService.completeService(visitId, tenantId, operatorId);
  }

  async skipToken(visitId: string, tenantId?: string) {
    return this.visitService.skipVisit(visitId, tenantId);
  }
}
