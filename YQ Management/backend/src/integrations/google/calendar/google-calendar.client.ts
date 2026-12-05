import { Injectable, NotFoundException } from '@nestjs/common';
import { calendar as googleCalendar } from '@googleapis/calendar';
import { PrismaService } from '../../../prisma/prisma.service';
import { GoogleService } from '../google.service';
import type { GCalEvent } from './google-calendar.mapper';

/** Injection token for the factory; tests provide a fake. */
export const GOOGLE_CALENDAR_CLIENT_FACTORY = 'GOOGLE_CALENDAR_CLIENT_FACTORY';

export interface ListEventsParams {
  calendarId: string;
  syncToken?: string;
  timeMin?: string;
  timeMax?: string;
  pageToken?: string;
}

export interface ListEventsResult {
  items: GCalEvent[];
  nextPageToken?: string | null;
  nextSyncToken?: string | null;
}

export interface WatchParams {
  calendarId: string;
  channelId: string;
  token: string;
  address: string;
  ttlSeconds: number;
}

/** The slice of the Calendar API the sync needs. */
export interface GoogleCalendarClient {
  insertEvent(calendarId: string, event: GCalEvent): Promise<{ id: string }>;
  updateEvent(
    calendarId: string,
    eventId: string,
    event: GCalEvent,
  ): Promise<void>;
  deleteEvent(calendarId: string, eventId: string): Promise<void>;
  listEvents(params: ListEventsParams): Promise<ListEventsResult>;
  watchEvents(
    params: WatchParams,
  ): Promise<{ resourceId: string; expiration: Date | null }>;
  stopChannel(channelId: string, resourceId: string): Promise<void>;
}

export interface GoogleCalendarClientFactory {
  /** Authenticated client for a stored integration (tokens decrypted and refreshed inside). */
  forIntegration(integrationId: string): Promise<GoogleCalendarClient>;
}

/** HTTP status of a googleapis/gaxios error, if any. */
export function googleErrorStatus(err: any): number | undefined {
  const raw = err?.response?.status ?? err?.status ?? err?.code;
  const n = typeof raw === 'string' ? Number(raw) : raw;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
}

@Injectable()
export class DefaultGoogleCalendarClientFactory implements GoogleCalendarClientFactory {
  constructor(
    private readonly prisma: PrismaService,
    private readonly googleService: GoogleService,
  ) {}

  async forIntegration(integrationId: string): Promise<GoogleCalendarClient> {
    const integration = await this.prisma.googleIntegration.findUnique({
      where: { id: integrationId },
    });
    if (!integration) throw new NotFoundException('Google integration gone');

    // Decrypts the stored tokens (field encryption) and refreshes if needed.
    const auth = await this.googleService.getAuthenticatedClient(integration);
    const cal = googleCalendar({ version: 'v3', auth });

    return {
      insertEvent: async (calendarId, event) => {
        const res = await cal.events.insert({
          calendarId,
          requestBody: { ...event, id: event.id ?? undefined } as any,
        });
        return { id: res.data.id as string };
      },
      updateEvent: async (calendarId, eventId, event) => {
        await cal.events.patch({
          calendarId,
          eventId,
          requestBody: event as any,
        });
      },
      deleteEvent: async (calendarId, eventId) => {
        await cal.events.delete({ calendarId, eventId });
      },
      listEvents: async (p) => {
        const res = await cal.events.list({
          calendarId: p.calendarId,
          maxResults: 250,
          singleEvents: true,
          pageToken: p.pageToken,
          // A sync token cannot be combined with time filters.
          ...(p.syncToken
            ? { syncToken: p.syncToken, showDeleted: true }
            : { timeMin: p.timeMin, timeMax: p.timeMax }),
        });
        return {
          items: res.data.items || [],
          nextPageToken: res.data.nextPageToken,
          nextSyncToken: res.data.nextSyncToken,
        };
      },
      watchEvents: async (p) => {
        const res = await cal.events.watch({
          calendarId: p.calendarId,
          requestBody: {
            id: p.channelId,
            type: 'web_hook',
            address: p.address,
            token: p.token,
            params: { ttl: String(p.ttlSeconds) },
          },
        });
        return {
          resourceId: res.data.resourceId as string,
          expiration: res.data.expiration
            ? new Date(Number(res.data.expiration))
            : null,
        };
      },
      stopChannel: async (channelId, resourceId) => {
        await cal.channels.stop({
          requestBody: { id: channelId, resourceId },
        });
      },
    };
  }
}
