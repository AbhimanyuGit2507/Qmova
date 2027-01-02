import { BROADCAST_ONLY_TYPES, VISIT_LIFECYCLE_TYPES } from './outbox-types';
import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { withRlsBypass } from '../prisma/with-tenant';
import { RedisService } from '../redis/redis.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AppointmentUpdatedEvent,
  DomainEvents,
  VisitChangedEvent,
} from '../events/domain-events';
import { RealtimeBus } from '../events/realtime.bus';
import { WebhooksService } from '../webhooks/webhooks.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import {
  VisitNotificationService,
  VisitNotificationType,
} from '../communication/visit-notification.service';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import type { OutboxEvent } from '@prisma/client';
import { aFewAtOnce } from '../common/a-few-at-once';

const VISIT_NOTIFICATION_TYPES: VisitNotificationType[] = [
  'VISIT_CREATED',
  'VISIT_CHECKED_IN',
  'VISIT_CALLED',
  'VISIT_STARTED',
  'VISIT_CANCELLED',
  'VISIT_MISSED',
  'VISIT_COMPLETED',
  'STEP_ACTIVATED',
];

const POLL_INTERVAL_MS = 1000;
const MAX_ATTEMPTS = 3;
/** Wait before the second and the third attempt, so a short Redis outage does
 *  not use them all up and lose the notification. */
const RETRY_DELAYS_MS = [5_000, 30_000];
/** How long a shutdown waits for the event in hand. Keep the drain time plus
 *  this well below SHUTDOWN_FORCE_EXIT_MS (see main.ts). */
const SHUTDOWN_WAIT_MS = 5_000;
const BUSINESSES_AT_ONCE = 8;
/** An event taken this long ago and still not done goes back in the queue. */
const STUCK_AFTER_MS = 5 * 60_000;

/** Waiting, and not held back after a failed attempt. */
const dueNow = () => ({
  status: 'PENDING',
  OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
});

/**
 * OutboxProcessorService — transactional outbox poller.
 *
 * Responsibilities (and ONLY these):
 *  1. Poll the `OutboxEvent` table for PENDING events.
 *  2. Atomically claim events (PENDING → PROCESSING) to prevent double-processing
 *     across multiple backend instances.
 *  3. Dispatch each event to the appropriate handler:
 *     - WebSocket broadcast (via RealtimeBus -> QueueGateway)
 *     - Webhook firing (via BullMQ queue_webhooks)
 *     - WhatsApp lifecycle notifications (via BullMQ queue_whatsapp)
 *  4. Mark events as COMPLETED, or retry them later and finally mark them FAILED.
 *  5. Recover stuck PROCESSING events via a cron job.
 *
 * All WhatsApp notification logic lives in VisitNotificationService.
 * This class has zero knowledge of message content or WhatsApp APIs.
 */
@Injectable()
export class OutboxProcessorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxProcessorService.name);
  /** The run in progress; at most one per process. */
  private running: Promise<void> | null = null;
  private stopped = false;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly webhooksService: WebhooksService,
    private readonly realtime: RealtimeBus,
    private readonly visitNotificationService: VisitNotificationService,
    @InjectQueue('queue_webhooks') private readonly webhooksQueue: Queue,
    @InjectQueue('queue_whatsapp') private readonly whatsappQueue: Queue,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /**
   * A booking's calendar entry follows its visit: confirmed (also after online
   * payment), moved, cancelled or completed.
   */
  private async syncBookingCalendar(visitId: string) {
    if (!this.events) return;
    try {
      const visit =
        typeof (this.prisma as any).$transaction === 'function'
          ? await withRlsBypass(this.prisma, (tx) =>
              tx.visit.findUnique({
                where: { id: visitId },
                select: {
                  tenantId: true,
                  appointmentId: true,
                  locationId: true,
                },
              }),
            )
          : await this.prisma.visit.findUnique({
              where: { id: visitId },
              select: { tenantId: true, appointmentId: true, locationId: true },
            });
      if (!visit?.appointmentId) return;
      this.events.emit(
        DomainEvents.AppointmentUpdated,
        new AppointmentUpdatedEvent(
          visit.tenantId,
          visit.appointmentId,
          visit.locationId,
        ),
      );
    } catch (err) {
      this.logger.warn(
        `Calendar sync for visit ${visitId} skipped: ${(err as Error).message}`,
      );
    }
  }

  onModuleInit() {
    this.poll();

    // Zero-Latency Event Streaming: wake up the processor immediately when a
    // new event is published to Redis instead of waiting for the next poll cycle.
    const subscribeToEvents = () => {
      this.redisService.subscriber.subscribe('outbox_events', (err) => {
        if (err) {
          this.logger.warn(
            `Failed to subscribe to outbox_events: ${err.message}`,
          );
        } else {
          this.logger.log('Successfully subscribed to outbox_events');
        }
      });
    };

    if (this.redisService.subscriber.status === 'ready') {
      subscribeToEvents();
    } else {
      this.redisService.subscriber.once('ready', () => {
        subscribeToEvents();
      });
    }

    this.redisService.subscriber.on('message', (channel, message) => {
      if (channel === 'outbox_events' && message === 'WAKE_UP') {
        this.poll();
      }
    });
  }

  /**
   * The BullMQ queues close in the next shutdown phase, so the event in hand
   * gets time to finish first. Bounded: a send can hang while Redis is down.
   */
  async onModuleDestroy() {
    this.stopped = true;
    this.clearPollTimer();
    if (!this.running) return;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      this.running,
      new Promise<void>((done) => {
        timeout = setTimeout(done, SHUTDOWN_WAIT_MS);
      }),
    ]);
    clearTimeout(timeout);
  }

  private clearPollTimer() {
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.pollTimer = null;
  }

  /**
   * The only way to start a run. A wake-up replaces the waiting timer: leaving
   * it would add one more poll cycle per wake-up, which shutdown cannot stop.
   */
  private poll() {
    if (this.stopped || this.running) return;
    this.clearPollTimer();
    this.running = this.processOutbox().finally(() => {
      this.running = null;
      if (!this.stopped) {
        this.pollTimer = setTimeout(() => this.poll(), POLL_INTERVAL_MS);
      }
    });
  }

  /** Gives back events that somebody took and never finished. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  @SingleInstance('has.recoverStuckEvents', 580)
  async recoverStuckEvents() {
    try {
      const now = Date.now();
      const recovered = await withRlsBypass(this.prisma, (tx) =>
        tx.outboxEvent.updateMany({
          where: {
            status: 'PROCESSING',
            OR: [
              { nextAttemptAt: { lt: new Date(now) } },
              // Taken by the version before this one, which kept no time.
              {
                nextAttemptAt: null,
                createdAt: { lt: new Date(now - STUCK_AFTER_MS) },
              },
            ],
          },
          data: { status: 'PENDING', nextAttemptAt: null },
        }),
      );
      if (recovered.count > 0) {
        this.logger.warn(
          `Recovered ${recovered.count} stuck outbox events → PENDING`,
        );
      }
    } catch (err) {
      this.logger.error('Failed to recover stuck outbox events', err);
    }
  }

  private async processOutbox() {
    try {
      const events = await withRlsBypass(this.prisma, (tx) =>
        tx.outboxEvent.findMany({
          where: dueNow(),
          orderBy: { createdAt: 'asc' },
          take: 50,
        }),
      );

      // Businesses next to each other, the events of one in the order they came.
      const turns = new Map<unknown, OutboxEvent[]>();
      for (const event of events) {
        const { tenantId } = event.payload as { tenantId?: unknown };
        turns.set(tenantId, [...(turns.get(tenantId) ?? []), event]);
      }
      await aFewAtOnce(
        [...turns.values()],
        BUSINESSES_AT_ONCE,
        async (turn) => {
          for (const event of turn) await this.processEvent(event);
        },
        (_, err) => this.logger.error('Error polling outbox', err),
      );
    } catch (err) {
      this.logger.error('Error polling outbox', err);
    }
  }

  private async processEvent(event: OutboxEvent) {
    // Closing: the rest stays PENDING for another instance or the next start.
    if (this.stopped) return;
    // Atomic claim — prevents duplicate processing across multiple nodes
    const claimed = await withRlsBypass(this.prisma, (tx) =>
      tx.outboxEvent.updateMany({
        where: { id: event.id, ...dueNow() },
        data: {
          status: 'PROCESSING',
          nextAttemptAt: new Date(Date.now() + STUCK_AFTER_MS),
        },
      }),
    );
    if (claimed.count === 0) return; // Another instance claimed it first

    const payloadObj =
      event.payload && typeof event.payload === 'object'
        ? (event.payload as Record<string, unknown>)
        : {};

    try {
      await this.handleEvent(event.type, payloadObj);
      await withRlsBypass(this.prisma, (tx) =>
        tx.outboxEvent.update({
          where: { id: event.id },
          data: { status: 'COMPLETED', processedAt: new Date() },
        }),
      );
    } catch (err: any) {
      this.logger.error(
        `Failed to process outbox event ${event.id}`,
        err.stack,
      );
      const attempts =
        typeof payloadObj._attempts === 'number' ? payloadObj._attempts : 0;
      // A failure while closing is most likely our own closed queue, so it
      // does not count and another instance may take the event at once.
      const nextAttempts = this.stopped ? attempts : attempts + 1;
      const exhausted = nextAttempts >= MAX_ATTEMPTS;
      const nextAttemptAt =
        this.stopped || exhausted
          ? null
          : new Date(Date.now() + RETRY_DELAYS_MS[nextAttempts - 1]);
      await withRlsBypass(this.prisma, (tx) =>
        tx.outboxEvent.update({
          where: { id: event.id },
          data: {
            status: exhausted ? 'FAILED' : 'PENDING',
            payload: { ...payloadObj, _attempts: nextAttempts } as any,
            error: err.message || 'Unknown error',
            nextAttemptAt,
          },
        }),
      );
    }
  }

  private async handleEvent(type: string, payload: Record<string, unknown>) {
    const isVisitEvent = VISIT_LIFECYCLE_TYPES.has(type);
    const isBroadcastOnly = BROADCAST_ONLY_TYPES.has(type);

    if (isVisitEvent) {
      // 1. Broadcast via WebSocket so the operator UI updates in real-time
      if (payload.queueId) {
        this.realtime.broadcastQueueUpdate(
          payload.queueId as string,
          type.toLowerCase(),
          payload,
        );
      }
      // Also broadcast to the visit-specific room for the customer wait screen
      if (payload.visitId) {
        this.realtime.broadcastVisitUpdate(
          payload.visitId as string,
          type.toLowerCase(),
          payload,
        );
      }

      // 1b. Publish invalidation event to Redis Pub/Sub for SSE clients
      this.redisService.publishVisitUpdate({
        visitId: payload.visitId as string,
        accessToken: payload.accessToken as string,
        queueId: payload.queueId as string,
        tenantId: payload.tenantId as string,
        type,
      });

      // Also broadcast to the tenant-wide room for global lobby displays
      if (payload.tenantId) {
        const at =
          payload.visitId && !payload.locationId
            ? await this.prisma.visit.findUnique({
                where: { id: payload.visitId as string },
                select: { locationId: true },
              })
            : null;
        this.realtime.broadcastTenantUpdate(
          payload.tenantId as string,
          type.toLowerCase(),
          at ? { ...payload, locationId: at.locationId } : payload,
        );
      }

      // 2. Fire tenant webhooks (Enqueue to BullMQ)
      if (payload.tenantId) {
        await this.webhooksQueue.add(
          'process',
          {
            tenantId: payload.tenantId as string,
            type,
            payload,
          },
          {
            attempts: 5,
            backoff: { type: 'exponential', delay: 2000 }, // 2s, 4s, 8s, 16s...
            removeOnComplete: true,
          },
        );
      }

      if (payload.visitId) {
        await this.syncBookingCalendar(payload.visitId as string);
        if (payload.tenantId)
          this.events?.emit(
            DomainEvents.VisitChanged,
            new VisitChangedEvent(
              type,
              payload.tenantId as string,
              payload.visitId as string,
              payload,
            ),
          );
      }

      // 3. Send WhatsApp lifecycle notification (Enqueue to BullMQ)
      if (VISIT_NOTIFICATION_TYPES.includes(type as VisitNotificationType)) {
        await this.whatsappQueue.add(
          'process',
          {
            type,
            payload,
          },
          {
            attempts: 3,
            backoff: { type: 'exponential', delay: 2000 },
            removeOnComplete: true,
          },
        );
      }
      return;
    }

    if (isBroadcastOnly) {
      if (payload.queueId) {
        this.realtime.broadcastQueueUpdate(
          payload.queueId as string,
          type.toLowerCase(),
          payload,
        );
      }
      if (payload.visitId) {
        this.realtime.broadcastVisitUpdate(
          payload.visitId as string,
          type.toLowerCase(),
          payload,
        );
        this.redisService.publishVisitUpdate({
          visitId: payload.visitId as string,
          accessToken: payload.accessToken as string,
          queueId: payload.queueId as string,
          tenantId: payload.tenantId as string,
          type,
        });
      }
      return;
    }

    if (type === 'QUEUE_STATE_CHANGED') {
      if (payload.queueId) {
        this.realtime.broadcastQueueUpdate(
          payload.queueId as string,
          'queue_status_changed',
          payload,
        );
      }
      return;
    }

    this.logger.warn(`Unknown outbox event type: ${type}`);
  }
}
