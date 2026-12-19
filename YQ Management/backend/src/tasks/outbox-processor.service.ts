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
import { AppointmentUpdatedEvent, DomainEvents } from '../events/domain-events';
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
 *  4. Mark events as COMPLETED or FAILED.
 *  5. Recover stuck PROCESSING events via a cron job.
 *
 * All WhatsApp notification logic lives in VisitNotificationService.
 * This class has zero knowledge of message content or WhatsApp APIs.
 */
@Injectable()
export class OutboxProcessorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxProcessorService.name);
  private isProcessing = false;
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
    this.processOutbox();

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
        if (!this.stopped && !this.isProcessing) this.processOutbox();
      }
    });
  }

  onModuleDestroy() {
    this.stopped = true;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  /** Recovers events stuck in PROCESSING state for more than 5 minutes. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  @SingleInstance('has.recoverStuckEvents', 580)
  async recoverStuckEvents() {
    try {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      const recovered = await withRlsBypass(this.prisma, (tx) =>
        tx.outboxEvent.updateMany({
          where: { status: 'PROCESSING', createdAt: { lt: fiveMinutesAgo } },
          data: { status: 'PENDING' },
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
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      const events = await withRlsBypass(this.prisma, (tx) =>
        tx.outboxEvent.findMany({
          where: { status: 'PENDING' },
          orderBy: { createdAt: 'asc' },
          take: 50,
        }),
      );

      for (const event of events) {
        // Atomic claim — prevents duplicate processing across multiple nodes
        const claimed = await withRlsBypass(this.prisma, (tx) =>
          tx.outboxEvent.updateMany({
            where: { id: event.id, status: 'PENDING' },
            data: { status: 'PROCESSING' },
          }),
        );
        if (claimed.count === 0) continue; // Another instance claimed it first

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
          const nextAttempts = attempts + 1;
          const exhausted = nextAttempts >= 3;
          await withRlsBypass(this.prisma, (tx) =>
            tx.outboxEvent.update({
              where: { id: event.id },
              data: {
                status: exhausted ? 'FAILED' : 'PENDING',
                payload: { ...payloadObj, _attempts: nextAttempts } as any,
                error: err.message || 'Unknown error',
              },
            }),
          );
        }
      }
    } catch (err) {
      this.logger.error('Error polling outbox', err);
    } finally {
      this.isProcessing = false;
      if (!this.stopped) {
        this.pollTimer = setTimeout(() => this.processOutbox(), 1000); // Safe 1s poll cycle
      }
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
        this.realtime.broadcastTenantUpdate(
          payload.tenantId as string,
          type.toLowerCase(),
          payload,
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

      // 4. Automated CSAT/NPS Surveys exactly 1 hour later
      if (type === 'VISIT_COMPLETED') {
        await this.whatsappQueue.add(
          'process',
          {
            type: 'VISIT_CSAT',
            payload,
          },
          {
            delay: 60 * 60 * 1000, // 1 hour delay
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
