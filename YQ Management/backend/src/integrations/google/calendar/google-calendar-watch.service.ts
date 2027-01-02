import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import type { GoogleCalendarWatch } from '@prisma/client';
import { aFewAtOnce } from '../../../common/a-few-at-once';
import { PrismaService } from '../../../prisma/prisma.service';
import { GoogleService } from '../google.service';
import { GOOGLE_CALENDAR_CLIENT_FACTORY } from './google-calendar.client';
import type { GoogleCalendarClientFactory } from './google-calendar.client';
import {
  GOOGLE_CALENDAR_QUEUE,
  GOOGLE_JOB_OPTS,
  INBOUND_JOB,
  InboundJobData,
} from './google-calendar.constants';
import {
  generateChannelToken,
  hashChannelToken,
  verifyChannelToken,
} from './google-calendar-token';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Renew a channel when it expires within this window. */
const RENEW_WINDOW_MS = 36 * 60 * 60 * 1000;
/** Requested channel lifetime (Google may grant less; we use what it returns). */
const CHANNEL_TTL_SECONDS = 7 * 24 * 60 * 60;
/** With a live channel the poll is only a safety net. */
const PUSH_SAFETY_POLL_MS = 6 * 60 * 60 * 1000;
/** Without push (non-https dev, or channel creation failing) poll this often. */
const NO_PUSH_POLL_MS = 15 * 60 * 1000;
/** Rebuild from scratch weekly so the sync window keeps rolling forward. */
const FULL_RESYNC_MS = 7 * DAY_MS;

export interface NotificationHeaders {
  channelId?: string;
  token?: string;
  resourceId?: string;
  resourceState?: string;
  messageNumber?: string;
}

/**
 * Owns the per-location Google watch rows: creating and renewing push
 * channels, verifying notifications, and cleaning up on disconnect or when a
 * location stops using a calendar. The actual event sync is in
 * GoogleCalendarInboundService.
 */
@Injectable()
export class GoogleCalendarWatchService implements OnModuleInit {
  private readonly logger = new Logger(GoogleCalendarWatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly googleService: GoogleService,
    @Inject(GOOGLE_CALENDAR_CLIENT_FACTORY)
    private readonly clients: GoogleCalendarClientFactory,
    @InjectQueue(GOOGLE_CALENDAR_QUEUE) private readonly queue: Queue,
  ) {}

  onModuleInit() {
    this.googleService.onBeforeDisconnect((integrationId, tenantId) =>
      this.stopForIntegration(integrationId, tenantId),
    );
    this.googleService.onLocationLinksChanged((tenantId) =>
      this.reconcileTenant(tenantId),
    );
  }

  get enabled(): boolean {
    return this.config.get<string>('GOOGLE_CALENDAR_INBOUND_SYNC') !== 'false';
  }

  /** Public HTTPS URL Google posts to. Null when push cannot work. */
  get webhookUrl(): string | null {
    const explicit = this.config.get<string>('GOOGLE_CALENDAR_WEBHOOK_URL');
    const backend = this.config.get<string>('BACKEND_URL');
    const url =
      explicit ||
      (backend ? `${backend.replace(/\/$/, '')}/webhooks/google-calendar` : '');
    return url.startsWith('https://') ? url : null;
  }

  // ─── Notification verification ───────────────────────────────────────────

  /**
   * Returns the watch a notification belongs to, or null when the channel is
   * unknown or the secret token does not match (so anyone who learns a channel
   * id still cannot trigger syncs).
   */
  async verifyNotification(headers: NotificationHeaders) {
    if (!headers.channelId) return null;
    const watch = await this.prisma.googleCalendarWatch.findUnique({
      where: { channelId: headers.channelId },
    });
    if (!watch) return null;
    if (!verifyChannelToken(headers.token, watch.channelTokenHash)) return null;
    if (
      watch.resourceId &&
      headers.resourceId &&
      headers.resourceId !== watch.resourceId
    ) {
      return null;
    }
    return watch;
  }

  /** Verified notification -> sync job. Google's own retries of a message are deduplicated. */
  async handleNotification(headers: NotificationHeaders): Promise<boolean> {
    const watch = await this.verifyNotification(headers);
    if (!watch) return false;
    // "sync" is the handshake sent right after the channel is created.
    if (headers.resourceState === 'sync') return true;
    await this.enqueueSync(
      watch.id,
      headers.messageNumber
        ? `${watch.channelId}-${headers.messageNumber}`
        : undefined,
    );
    return true;
  }

  async enqueueSync(watchId: string, jobId?: string) {
    const data: InboundJobData = { watchId };
    await this.queue.add(INBOUND_JOB, data, {
      ...GOOGLE_JOB_OPTS,
      ...(jobId ? { jobId } : {}),
    });
  }

  // ─── Reconcile (connect / calendar change / unlink) ──────────────────────

  /** Makes watch rows match which locations of the tenant use which calendar. */
  async reconcileTenant(tenantId: string) {
    if (!this.enabled) return;
    const [locations, watches] = await Promise.all([
      this.prisma.location.findMany({
        where: { tenantId, googleIntegrationId: { not: null } },
        select: { id: true, googleIntegrationId: true, googleCalendarId: true },
      }),
      this.prisma.googleCalendarWatch.findMany({ where: { tenantId } }),
    ]);
    await this.reconcile(tenantId, locations, watches);
  }

  /** Cron: same, across every tenant. */
  async reconcileAll() {
    if (!this.enabled) return;
    const [locations, watches] = await Promise.all([
      this.prisma.location.findMany({
        where: { googleIntegrationId: { not: null } },
        select: {
          id: true,
          tenantId: true,
          googleIntegrationId: true,
          googleCalendarId: true,
        },
      }),
      this.prisma.googleCalendarWatch.findMany(),
    ]);
    const tenants = new Set([
      ...locations.map((l) => l.tenantId),
      ...watches.map((w) => w.tenantId),
    ]);
    await aFewAtOnce(
      [...tenants],
      5,
      (tenantId) =>
        this.reconcile(
          tenantId,
          locations.filter((l) => l.tenantId === tenantId),
          watches.filter((w) => w.tenantId === tenantId),
        ),
      (tenantId, err) =>
        this.logger.error(
          `Reconcile failed for tenant ${tenantId}: ${err.message}`,
        ),
    );
  }

  private async reconcile(
    tenantId: string,
    locations: Array<{
      id: string;
      googleIntegrationId: string | null;
      googleCalendarId: string | null;
    }>,
    watches: Array<{
      id: string;
      locationId: string;
      integrationId: string;
      calendarId: string;
      channelId: string | null;
      resourceId: string | null;
    }>,
  ) {
    const byLocation = new Map(watches.map((w) => [w.locationId, w]));
    const linked = new Set(locations.map((l) => l.id));

    for (const watch of watches) {
      if (!linked.has(watch.locationId)) await this.teardown(watch);
    }

    for (const loc of locations) {
      const calendarId = loc.googleCalendarId || 'primary';
      const existing = byLocation.get(loc.id);
      if (
        existing &&
        existing.integrationId === loc.googleIntegrationId &&
        existing.calendarId === calendarId
      ) {
        continue;
      }
      if (existing) await this.teardown(existing);
      await this.createWatch({
        tenantId,
        locationId: loc.id,
        integrationId: loc.googleIntegrationId as string,
        calendarId,
      });
    }
  }

  private async createWatch(p: {
    tenantId: string;
    locationId: string;
    integrationId: string;
    calendarId: string;
  }) {
    const watch = await this.prisma.googleCalendarWatch.create({ data: p });
    await this.startChannel(watch).catch((err) =>
      this.recordError(watch.id, `watch: ${err.message}`),
    );
    await this.enqueueSync(watch.id);
    return watch;
  }

  // ─── Channels ────────────────────────────────────────────────────────────

  /** Opens (or replaces) the push channel. Throws if Google refuses. */
  async startChannel(watch: {
    id: string;
    integrationId: string;
    calendarId: string;
    channelId: string | null;
    resourceId: string | null;
  }) {
    const address = this.webhookUrl;
    if (!address) return; // no public https URL: polling only

    const { channelId: oldChannelId, resourceId: oldResourceId } = watch;
    const client = await this.clients.forIntegration(watch.integrationId);
    const channelId = randomUUID();
    const token = generateChannelToken();
    const res = await client.watchEvents({
      calendarId: watch.calendarId,
      channelId,
      token,
      address,
      ttlSeconds: CHANNEL_TTL_SECONDS,
    });

    // Persist the new channel before stopping the old one, so a notification
    // from the old channel is rejected rather than half-trusted.
    await this.prisma.googleCalendarWatch.update({
      where: { id: watch.id },
      data: {
        channelId,
        channelTokenHash: hashChannelToken(token),
        resourceId: res.resourceId,
        expiration: res.expiration,
        lastError: null,
      },
    });

    if (oldChannelId && oldResourceId) {
      await client
        .stopChannel(oldChannelId, oldResourceId)
        .catch((err) =>
          this.logger.warn(`Could not stop old channel: ${err.message}`),
        );
    }
  }

  /** Stops the channel (best effort) and forgets the watch and its block-offs. */
  private async teardown(watch: {
    id: string;
    locationId: string;
    integrationId: string;
    channelId: string | null;
    resourceId: string | null;
  }) {
    if (watch.channelId && watch.resourceId) {
      try {
        const client = await this.clients.forIntegration(watch.integrationId);
        await client.stopChannel(watch.channelId, watch.resourceId);
      } catch (err: any) {
        this.logger.warn(
          `Could not stop channel ${watch.channelId}: ${err.message}`,
        );
      }
    }
    await this.prisma.$transaction([
      this.prisma.blockOff.deleteMany({
        where: { locationId: watch.locationId, source: 'GOOGLE' },
      }),
      this.prisma.googleCalendarWatch.deleteMany({ where: { id: watch.id } }),
    ]);
  }

  /** Disconnect: stop every channel of the integration before its tokens are deleted. */
  async stopForIntegration(integrationId: string, tenantId: string) {
    const watches = await this.prisma.googleCalendarWatch.findMany({
      where: { integrationId, tenantId },
    });
    for (const watch of watches) {
      await this.teardown(watch).catch((err) =>
        this.logger.error(
          `Teardown failed for watch ${watch.id}: ${err.message}`,
        ),
      );
    }
  }

  // ─── Cron tick ───────────────────────────────────────────────────────────

  /** Renew expiring channels, repair missing ones, schedule safety-net syncs. */
  async tick(now = new Date()) {
    if (!this.enabled) return;
    await this.reconcileAll();

    const watches = await this.prisma.googleCalendarWatch.findMany();
    await aFewAtOnce(
      watches,
      5,
      (watch) =>
        this.lookAfter(watch, now).catch(async (err: Error) => {
          await this.recordError(watch.id, err.message);
          throw err;
        }),
      (watch, err) =>
        this.logger.warn(
          `Calendar watch ${watch.id} maintenance failed: ${err.message}`,
        ),
    );
  }

  private async lookAfter(watch: GoogleCalendarWatch, now: Date) {
    const expiring =
      !watch.expiration ||
      watch.expiration.getTime() - now.getTime() < RENEW_WINDOW_MS;
    if (this.webhookUrl && (!watch.channelId || expiring)) {
      await this.startChannel(watch);
    }

    let syncToken = watch.syncToken;
    if (
      syncToken &&
      (!watch.lastFullSyncAt ||
        now.getTime() - watch.lastFullSyncAt.getTime() > FULL_RESYNC_MS)
    ) {
      await this.prisma.googleCalendarWatch.update({
        where: { id: watch.id },
        data: { syncToken: null },
      });
      syncToken = null;
    }

    const pollEvery =
      watch.channelId && this.webhookUrl
        ? PUSH_SAFETY_POLL_MS
        : NO_PUSH_POLL_MS;
    const due =
      !watch.lastSyncedAt ||
      !syncToken ||
      now.getTime() - watch.lastSyncedAt.getTime() > pollEvery;
    if (due) await this.enqueueSync(watch.id);
  }

  private async recordError(watchId: string, message: string) {
    await this.prisma.googleCalendarWatch
      .updateMany({
        where: { id: watchId },
        data: { lastError: message.slice(0, 500) },
      })
      .catch(() => undefined);
  }
}
