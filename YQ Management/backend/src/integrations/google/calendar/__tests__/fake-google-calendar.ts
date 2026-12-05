import type {
  GoogleCalendarClient,
  GoogleCalendarClientFactory,
  ListEventsParams,
  ListEventsResult,
  WatchParams,
} from '../google-calendar.client';
import type { GCalEvent } from '../google-calendar.mapper';

export function apiError(status: number, message = `status ${status}`) {
  return Object.assign(new Error(message), { response: { status } });
}

/** Scriptable in-memory stand-in for the Calendar API. */
export class FakeGoogleCalendarClient implements GoogleCalendarClient {
  inserted: Array<{ calendarId: string; event: GCalEvent }> = [];
  updated: Array<{ calendarId: string; eventId: string; event: GCalEvent }> =
    [];
  deleted: Array<{ calendarId: string; eventId: string }> = [];
  watches: WatchParams[] = [];
  stopped: Array<{ channelId: string; resourceId: string }> = [];
  listCalls: ListEventsParams[] = [];

  insertError?: Error;
  updateError?: Error;
  deleteError?: Error;
  /** Pages returned by listEvents, consumed in order (a function can throw). */
  listResponses: Array<
    ListEventsResult | ((p: ListEventsParams) => ListEventsResult)
  > = [];

  async insertEvent(calendarId: string, event: GCalEvent) {
    if (this.insertError) throw this.insertError;
    this.inserted.push({ calendarId, event });
    return { id: event.id as string };
  }
  async updateEvent(calendarId: string, eventId: string, event: GCalEvent) {
    if (this.updateError) throw this.updateError;
    this.updated.push({ calendarId, eventId, event });
  }
  async deleteEvent(calendarId: string, eventId: string) {
    if (this.deleteError) throw this.deleteError;
    this.deleted.push({ calendarId, eventId });
  }
  async listEvents(params: ListEventsParams) {
    this.listCalls.push(params);
    const next = this.listResponses.shift();
    if (!next) return { items: [], nextSyncToken: 'tok-default' };
    return typeof next === 'function' ? next(params) : next;
  }
  async watchEvents(params: WatchParams) {
    this.watches.push(params);
    return {
      resourceId: `res-${this.watches.length}`,
      expiration: new Date(Date.now() + 7 * 24 * 3600 * 1000),
    };
  }
  async stopChannel(channelId: string, resourceId: string) {
    this.stopped.push({ channelId, resourceId });
  }
}

export function fakeFactory(
  client: GoogleCalendarClient,
): GoogleCalendarClientFactory {
  return { forIntegration: jest.fn().mockResolvedValue(client) };
}
