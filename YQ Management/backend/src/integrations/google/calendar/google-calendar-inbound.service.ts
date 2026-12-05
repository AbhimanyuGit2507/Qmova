import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  GOOGLE_CALENDAR_CLIENT_FACTORY,
  GoogleCalendarClient,
  googleErrorStatus,
} from './google-calendar.client';
import type { GoogleCalendarClientFactory } from './google-calendar.client';
import {
  GCalEvent,
  eventToBlockOff,
  isQmovaOriginated,
} from './google-calendar.mapper';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_HORIZON_DAYS = 180;
/** Event types that describe the owner, not time they are busy. */
const NON_BLOCKING_EVENT_TYPES = new Set(['workingLocation', 'birthday']);

interface WatchWithLocation {
  id: string;
  tenantId: string;
  integrationId: string;
  calendarId: string;
  locationId: string;
  syncToken: string | null;
  location: {
    id: string;
    timezone: string;
    googleIntegrationId: string | null;
    googleCalendarId: string | null;
  };
}

/**
 * Google -> Qmova. Pulls changed events (incrementally via syncToken) and
 * mirrors busy ones as BlockOff rows (source GOOGLE, externalId = event id) so
 * the slot engine treats them as unavailable. Idempotent: every pass upserts
 * by (location, source, externalId), so replays and overlapping runs converge.
 */
@Injectable()
export class GoogleCalendarInboundService {
  private readonly logger = new Logger(GoogleCalendarInboundService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(GOOGLE_CALENDAR_CLIENT_FACTORY)
    private readonly clients: GoogleCalendarClientFactory,
  ) {}

  private get horizonDays(): number {
    const n = Number(this.config.get('GOOGLE_CALENDAR_SYNC_HORIZON_DAYS'));
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_HORIZON_DAYS;
  }

  /** Job body. Throws on failure so BullMQ retries. */
  async syncWatch(watchId: string, now = new Date()): Promise<void> {
    const watch = (await this.prisma.googleCalendarWatch.findUnique({
      where: { id: watchId },
      include: {
        location: {
          select: {
            id: true,
            timezone: true,
            googleIntegrationId: true,
            googleCalendarId: true,
          },
        },
      },
    })) as WatchWithLocation | null;
    if (!watch) return; // disconnected meanwhile

    // Stale row (location relinked); reconcile will replace it.
    if (
      watch.location.googleIntegrationId !== watch.integrationId ||
      (watch.location.googleCalendarId || 'primary') !== watch.calendarId
    ) {
      return;
    }

    const client = await this.clients.forIntegration(watch.integrationId);

    try {
      await this.runPass(watch, client, now, watch.syncToken);
    } catch (err) {
      // 410 Gone: the sync token expired or was invalidated. Start over.
      if (watch.syncToken && googleErrorStatus(err) === 410) {
        this.logger.warn(
          `Sync token expired for watch ${watch.id}; running a full resync`,
        );
        await this.prisma.googleCalendarWatch.update({
          where: { id: watch.id },
          data: { syncToken: null },
        });
        await this.runPass(watch, client, now, null);
        return;
      }
      await this.prisma.googleCalendarWatch
        .updateMany({
          where: { id: watch.id },
          data: {
            lastError: String((err as Error)?.message ?? err).slice(0, 500),
          },
        })
        .catch(() => undefined);
      throw err;
    }
  }

  private async runPass(
    watch: WatchWithLocation,
    client: GoogleCalendarClient,
    now: Date,
    syncToken: string | null,
  ) {
    const full = !syncToken;
    const timeMin = new Date(now.getTime() - DAY_MS).toISOString();
    const timeMax = new Date(
      now.getTime() + this.horizonDays * DAY_MS,
    ).toISOString();

    const seen = new Set<string>();
    let pageToken: string | undefined;
    let nextSyncToken: string | null = null;

    do {
      const page = await client.listEvents({
        calendarId: watch.calendarId,
        ...(syncToken ? { syncToken } : { timeMin, timeMax }),
        pageToken,
      });
      await this.applyEvents(watch, page.items, now, seen);
      pageToken = page.nextPageToken || undefined;
      if (page.nextSyncToken) nextSyncToken = page.nextSyncToken;
    } while (pageToken);

    if (full) {
      // A full listing is authoritative: drop block-offs for events that no
      // longer exist or no longer block (deleted while we were not watching).
      await this.prisma.blockOff.deleteMany({
        where: {
          locationId: watch.locationId,
          source: 'GOOGLE',
          externalId: { notIn: [...seen] },
        },
      });
    }

    await this.prisma.googleCalendarWatch.update({
      where: { id: watch.id },
      data: {
        syncToken: nextSyncToken,
        lastSyncedAt: now,
        ...(full ? { lastFullSyncAt: now } : {}),
        lastError: null,
      },
    });
  }

  /** Applies one page of events. `seen` collects ids that hold a block-off. */
  async applyEvents(
    watch: Pick<WatchWithLocation, 'tenantId' | 'locationId' | 'location'>,
    events: GCalEvent[],
    now: Date,
    seen: Set<string> = new Set(),
  ) {
    const candidates = events.filter((e) => !!e.id);
    if (candidates.length === 0) return;

    // Events written before the origin marker existed (stored by id on the appointment).
    const legacy = new Set(
      (
        await this.prisma.appointment.findMany({
          where: {
            tenantId: watch.tenantId,
            googleEventId: { in: candidates.map((e) => e.id as string) },
          },
          select: { googleEventId: true },
        })
      ).map((a) => a.googleEventId as string),
    );

    for (const event of candidates) {
      const id = event.id as string;

      // Loop prevention: our own pushes must never come back as block-offs.
      if (isQmovaOriginated(event) || legacy.has(id)) continue;

      const eventType = event.eventType;
      const block =
        eventType && NON_BLOCKING_EVENT_TYPES.has(eventType)
          ? null
          : eventToBlockOff(event, watch.location.timezone);

      if (!block || block.endTime <= now) {
        // Cancelled, freed, declined, or already over: make sure nothing blocks.
        await this.prisma.blockOff.deleteMany({
          where: {
            locationId: watch.locationId,
            source: 'GOOGLE',
            externalId: id,
          },
        });
        continue;
      }

      await this.prisma.blockOff.upsert({
        where: {
          locationId_source_externalId: {
            locationId: watch.locationId,
            source: 'GOOGLE',
            externalId: id,
          },
        },
        create: {
          tenantId: watch.tenantId,
          locationId: watch.locationId,
          source: 'GOOGLE',
          externalId: id,
          startTime: block.startTime,
          endTime: block.endTime,
          reason: block.reason,
        },
        update: {
          startTime: block.startTime,
          endTime: block.endTime,
          reason: block.reason,
        },
      });
      seen.add(id);
    }
  }
}
