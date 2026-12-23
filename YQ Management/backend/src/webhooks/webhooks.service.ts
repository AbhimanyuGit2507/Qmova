import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { WebhookEndpoint } from '@prisma/client';
import type { Queue } from 'bullmq';
import { createHash } from 'crypto';
import type * as dns from 'dns';
import * as http from 'http';
import * as https from 'https';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { decrypt, encrypt } from '../utils/encryption.util';
import type { CreateWebhookEndpointDto } from './dto/webhook-endpoint.dto';
import { buildWebhookBody, webhookVisitSelect } from './webhook-payload';
import { newWebhookSecret, signWebhook } from './webhook-signature';
import { WebhookUrlValidator } from './webhook-url-validator.service';

export const DELIVER_JOB = 'deliver';
const MAX_ENDPOINTS = 20;
const LOG_DAYS = 30;
// Tried at once, then after 30 s, 1, 2, 4, 8, 16 and 32 minutes: about an hour.
const DELIVERY_JOB_OPTIONS = {
  attempts: 8,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: true,
  // The body holds customer details; do not keep it in Redis for ever.
  removeOnFail: { age: 24 * 60 * 60 },
} as const;

export interface DeliveryJob {
  deliveryId: string;
  endpointId: string;
  event: string;
  body: string;
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private prisma: PrismaService,
    @Optional() private readonly urlValidator?: WebhookUrlValidator,
    @Optional()
    @InjectQueue('queue_webhooks')
    private readonly queue?: Queue,
  ) {}

  /** The signing secret is in this answer and never shown again. */
  async createWebhook(tenantId: string, input: CreateWebhookEndpointDto) {
    if (this.urlValidator) {
      await this.urlValidator.validate(input.url);
    }
    const count = await this.prisma.webhookEndpoint.count({
      where: { tenantId },
    });
    if (count >= MAX_ENDPOINTS) {
      throw new BadRequestException(
        `A workspace can have up to ${MAX_ENDPOINTS} webhooks. Remove one first.`,
      );
    }
    const secret = input.secret || newWebhookSecret();
    const endpoint = await this.prisma.webhookEndpoint.create({
      data: {
        tenantId,
        url: input.url,
        secret: encrypt(secret),
        events: [...new Set(input.events ?? [])],
        payloadFormat: input.payloadFormat ?? 'DEFAULT',
      },
    });
    return { ...this.present(endpoint), secret };
  }

  async getWebhooks(tenantId: string) {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      include: {
        deliveries: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { status: true, responseStatus: true, createdAt: true },
        },
      },
    });
    return endpoints.map(({ deliveries, ...endpoint }) => ({
      ...this.present(endpoint),
      lastDelivery: deliveries[0] ?? null,
    }));
  }

  /** Replaces the signing secret; the old one stops being used at once. */
  async rotateSecret(id: string, tenantId: string) {
    await this.findOwned(id, tenantId);
    const secret = newWebhookSecret();
    await this.prisma.webhookEndpoint.update({
      where: { id },
      data: { secret: encrypt(secret) },
    });
    return { id, secret };
  }

  async setActive(id: string, tenantId: string, active: boolean) {
    await this.findOwned(id, tenantId);
    return this.present(
      await this.prisma.webhookEndpoint.update({
        where: { id },
        data: { active },
      }),
    );
  }

  async deleteWebhook(id: string, tenantId: string) {
    await this.findOwned(id, tenantId);
    return this.present(
      await this.prisma.webhookEndpoint.delete({ where: { id } }),
    );
  }

  async listDeliveries(id: string, tenantId: string, limit = 50) {
    await this.findOwned(id, tenantId);
    return this.prisma.webhookDelivery.findMany({
      where: { endpointId: id, tenantId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(Math.trunc(limit) || 50, 1), 100),
    });
  }

  /**
   * Queues one delivery per address, so a broken address is retried alone and
   * the working ones do not receive the event again. `sourceKey` is the same
   * when the calling job is retried, which keeps the deliveries single too.
   */
  async triggerWebhooks(
    tenantId: string,
    eventName: string,
    payload: { visitId?: unknown; queueId?: unknown },
    sourceKey: string,
  ) {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: {
        tenantId,
        active: true,
        // No events chosen means every event.
        OR: [{ events: { has: eventName } }, { events: { isEmpty: true } }],
      },
    });
    if (endpoints.length === 0) return;

    const visit =
      typeof payload.visitId === 'string'
        ? await this.prisma.visit.findFirst({
            where: { id: payload.visitId, tenantId },
            select: webhookVisitSelect,
          })
        : null;
    const at = new Date();

    const jobs = endpoints.map((endpoint) => ({
      deliveryId: createHash('sha256')
        .update(`${sourceKey}:${endpoint.id}`)
        .digest('hex')
        .slice(0, 32),
      endpointId: endpoint.id,
      event: eventName,
      body: buildWebhookBody(
        endpoint.payloadFormat,
        eventName,
        { visitId: payload.visitId, queueId: payload.queueId, tenantId },
        visit,
        at,
      ),
    }));
    await this.prisma.webhookDelivery.createMany({
      data: jobs.map((job) => ({
        id: job.deliveryId,
        tenantId,
        endpointId: job.endpointId,
        event: eventName,
      })),
      skipDuplicates: true,
    });
    if (!this.queue) throw new Error('Webhook queue is not available');
    await this.queue.addBulk(
      jobs.map((data: DeliveryJob) => ({
        name: DELIVER_JOB,
        data,
        opts: { ...DELIVERY_JOB_OPTIONS, jobId: data.deliveryId },
      })),
    );
  }

  /** One attempt. Throws when it should be tried again. */
  async deliver(job: DeliveryJob, attempt: number, isLastAttempt: boolean) {
    const endpoint = await this.prisma.webhookEndpoint.findUnique({
      where: { id: job.endpointId },
    });
    if (!endpoint) return; // Removed, and its log with it.

    let responseStatus: number | null = null;
    let error: string | null = null;
    if (!endpoint.active) {
      error = 'The webhook was switched off';
    } else {
      try {
        responseStatus = await this.send(endpoint, job);
        if (responseStatus >= 300 && responseStatus < 400) {
          error = 'The address redirects, which is not allowed';
        } else if (responseStatus < 200 || responseStatus >= 300) {
          error = `The address answered ${responseStatus}`;
        }
      } catch (err) {
        error = describeFailure(err);
      }
    }

    const retry = Boolean(error) && endpoint.active && !isLastAttempt;
    await this.prisma.webhookDelivery.updateMany({
      where: { id: job.deliveryId },
      data: {
        status: !error ? 'DELIVERED' : retry ? 'PENDING' : 'FAILED',
        attempts: attempt,
        responseStatus,
        error,
        lastAttemptAt: new Date(),
      },
    });
    if (error && endpoint.active) {
      throw new Error(`Webhook ${endpoint.id} failed to deliver: ${error}`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  @SingleInstance('webhooks.pruneDeliveries', 600)
  async pruneDeliveries() {
    await this.prisma.webhookDelivery.deleteMany({
      where: {
        createdAt: { lt: new Date(Date.now() - LOG_DAYS * 24 * 3600 * 1000) },
      },
    });
  }

  private async send(
    endpoint: WebhookEndpoint,
    job: DeliveryJob,
  ): Promise<number> {
    const timestamp = Math.floor(Date.now() / 1000);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Qmova-Webhooks/1',
      'x-yq-event': job.event,
      'X-Qmova-Event': job.event,
      // Stays the same across retries, so receivers can ignore repeats.
      'X-Qmova-Delivery': job.deliveryId,
      'X-Qmova-Timestamp': String(timestamp),
    };
    // Addresses added before signing existed have no secret until it is rotated.
    if (endpoint.secret) {
      headers['X-Qmova-Signature'] = signWebhook(
        decrypt(endpoint.secret),
        timestamp,
        job.body,
      );
    }
    // Checked on every attempt: the name may point somewhere private by now.
    const pinned = this.urlValidator?.validateAndResolve
      ? await this.urlValidator.validateAndResolve(endpoint.url)
      : undefined;
    const signal = AbortSignal.timeout(10_000);
    return pinned?.addresses?.length
      ? this.sendPinnedRequest(
          endpoint.url,
          headers,
          job.body,
          pinned.addresses,
          signal,
        )
      : this.sendFallbackFetch(endpoint.url, headers, job.body, signal);
  }

  private async findOwned(id: string, tenantId: string) {
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id, tenantId },
    });
    if (!endpoint) throw new NotFoundException('Webhook not found');
    return endpoint;
  }

  private present(endpoint: WebhookEndpoint) {
    return {
      id: endpoint.id,
      url: endpoint.url,
      events: endpoint.events,
      active: endpoint.active,
      payloadFormat: endpoint.payloadFormat,
      createdAt: endpoint.createdAt,
      signed: Boolean(endpoint.secret),
    };
  }

  private async sendFallbackFetch(
    url: string,
    headers: Record<string, string>,
    body: string,
    signal: AbortSignal,
  ): Promise<number> {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body,
      redirect: 'manual',
      signal,
    });
    return res.status;
  }

  private sendPinnedRequest(
    url: string,
    headers: Record<string, string>,
    body: string,
    addresses: dns.LookupAddress[],
    signal: AbortSignal,
  ): Promise<number> {
    const parsed = new URL(url);
    const transport = parsed.protocol === 'https:' ? https : http;
    const primary = addresses[0];

    return new Promise<number>((resolve, reject) => {
      const req = transport.request(
        parsed,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
          signal,
          // Pin socket resolution to the validated IP(s) so DNS cannot rebind after validation.
          lookup: (_host, opts, cb) => {
            if (typeof opts === 'object' && opts?.all) {
              cb(null, addresses);
            } else {
              cb(null, primary.address, primary.family);
            }
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 500);
        },
      );
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }
}

/** A short reason safe to show to the business that owns the address. */
function describeFailure(err: unknown): string {
  if (err instanceof BadRequestException) return err.message;
  const { name, code } = err as { name?: string; code?: string };
  if (name === 'TimeoutError' || name === 'AbortError') {
    return 'The address did not answer within 10 seconds';
  }
  return `Could not reach the address${code ? ` (${code})` : ''}`;
}
