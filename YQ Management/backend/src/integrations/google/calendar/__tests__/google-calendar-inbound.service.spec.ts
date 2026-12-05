import { GoogleCalendarInboundService } from '../google-calendar-inbound.service';
import { QMOVA_ORIGIN_KEY } from '../google-calendar.mapper';
import {
  FakeGoogleCalendarClient,
  apiError,
  fakeFactory,
} from './fake-google-calendar';

const NOW = new Date('2027-01-10T08:00:00Z');

function future(hours: number) {
  return new Date(NOW.getTime() + hours * 3600_000).toISOString();
}

function busy(id: string, startH = 2, endH = 3) {
  return {
    id,
    status: 'confirmed',
    start: { dateTime: future(startH) },
    end: { dateTime: future(endH) },
  };
}

function setup(
  opts: { syncToken?: string | null; legacyEventIds?: string[] } = {},
) {
  const watch: any = {
    id: 'w1',
    tenantId: 't1',
    integrationId: 'i1',
    calendarId: 'primary',
    locationId: 'l1',
    syncToken: opts.syncToken ?? null,
    location: {
      id: 'l1',
      timezone: 'UTC',
      googleIntegrationId: 'i1',
      googleCalendarId: null,
    },
  };
  const blockOffs: any[] = [];
  const prisma: any = {
    googleCalendarWatch: {
      findUnique: jest.fn().mockImplementation(async () => ({ ...watch })),
      update: jest.fn().mockImplementation(async ({ data }: any) => {
        Object.assign(watch, data);
        return watch;
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    appointment: {
      findMany: jest
        .fn()
        .mockImplementation(async ({ where }: any) =>
          (opts.legacyEventIds ?? [])
            .filter((id) => where.googleEventId.in.includes(id))
            .map((id) => ({ googleEventId: id })),
        ),
    },
    blockOff: {
      rows: blockOffs,
      upsert: jest
        .fn()
        .mockImplementation(async ({ where, create, update }: any) => {
          const k = where.locationId_source_externalId;
          const row = blockOffs.find(
            (r) =>
              r.locationId === k.locationId &&
              r.source === k.source &&
              r.externalId === k.externalId,
          );
          if (row) Object.assign(row, update);
          else blockOffs.push({ ...create });
        }),
      deleteMany: jest.fn().mockImplementation(async ({ where }: any) => {
        const before = blockOffs.length;
        for (let i = blockOffs.length - 1; i >= 0; i--) {
          const r = blockOffs[i];
          if (r.locationId !== where.locationId || r.source !== where.source)
            continue;
          const ext = where.externalId;
          const match =
            typeof ext === 'string'
              ? r.externalId === ext
              : ext?.notIn
                ? !ext.notIn.includes(r.externalId)
                : true;
          if (match) blockOffs.splice(i, 1);
        }
        return { count: before - blockOffs.length };
      }),
    },
  };
  const client = new FakeGoogleCalendarClient();
  const config: any = { get: jest.fn() };
  const service = new GoogleCalendarInboundService(
    prisma,
    config,
    fakeFactory(client),
  );
  return { service, prisma, client, watch, blockOffs };
}

describe('GoogleCalendarInboundService', () => {
  it('full sync creates block-offs (source GOOGLE, linked by event id) and stores the sync token', async () => {
    const { service, client, blockOffs, watch } = setup();
    client.listResponses = [
      { items: [busy('e1'), busy('e2', 5, 6)], nextSyncToken: 'tok-1' },
    ];

    await service.syncWatch('w1', NOW);

    expect(client.listCalls[0].syncToken).toBeUndefined();
    expect(client.listCalls[0].timeMin).toBeDefined();
    expect(
      blockOffs.map((b) => [b.source, b.externalId, b.locationId]),
    ).toEqual([
      ['GOOGLE', 'e1', 'l1'],
      ['GOOGLE', 'e2', 'l1'],
    ]);
    expect(watch.syncToken).toBe('tok-1');
    expect(watch.lastFullSyncAt).toEqual(NOW);
  });

  it('follows pagination and keeps the token from the last page', async () => {
    const { service, client, blockOffs, watch } = setup();
    client.listResponses = [
      { items: [busy('e1')], nextPageToken: 'p2' },
      { items: [busy('e2', 5, 6)], nextSyncToken: 'tok-2' },
    ];
    await service.syncWatch('w1', NOW);
    expect(client.listCalls[1].pageToken).toBe('p2');
    expect(blockOffs).toHaveLength(2);
    expect(watch.syncToken).toBe('tok-2');
  });

  it('incremental sync uses the syncToken, updates moved events and removes cancelled ones', async () => {
    const { service, client, blockOffs, watch } = setup({ syncToken: 'tok-1' });
    blockOffs.push(
      {
        locationId: 'l1',
        source: 'GOOGLE',
        externalId: 'e1',
        startTime: new Date(future(2)),
        endTime: new Date(future(3)),
      },
      {
        locationId: 'l1',
        source: 'GOOGLE',
        externalId: 'e2',
        startTime: new Date(future(5)),
        endTime: new Date(future(6)),
      },
    );
    client.listResponses = [
      {
        items: [busy('e1', 8, 9), { id: 'e2', status: 'cancelled' }],
        nextSyncToken: 'tok-2',
      },
    ];

    await service.syncWatch('w1', NOW);

    expect(client.listCalls[0].syncToken).toBe('tok-1');
    expect(client.listCalls[0].timeMin).toBeUndefined();
    expect(blockOffs).toHaveLength(1);
    expect(blockOffs[0].externalId).toBe('e1');
    expect(blockOffs[0].startTime.toISOString()).toBe(future(8));
    expect(watch.syncToken).toBe('tok-2');
    expect(watch.lastFullSyncAt).toBeUndefined();
  });

  it('ignores events written by Qmova (marker) and legacy-linked appointment events', async () => {
    const { service, client, blockOffs } = setup({
      legacyEventIds: ['legacy1'],
    });
    client.listResponses = [
      {
        items: [
          {
            ...busy('ours'),
            extendedProperties: {
              private: { [QMOVA_ORIGIN_KEY]: 'appointment' },
            },
          },
          busy('legacy1'),
          busy('theirs'),
        ],
        nextSyncToken: 'tok',
      },
    ];

    await service.syncWatch('w1', NOW);

    expect(blockOffs.map((b) => b.externalId)).toEqual(['theirs']);
  });

  it('removes the block-off when an event becomes free, and skips events already over', async () => {
    const { service, client, blockOffs } = setup({ syncToken: 't' });
    blockOffs.push({ locationId: 'l1', source: 'GOOGLE', externalId: 'e1' });
    client.listResponses = [
      {
        items: [
          { ...busy('e1'), transparency: 'transparent' },
          {
            id: 'old',
            start: { dateTime: future(-5) },
            end: { dateTime: future(-4) },
          },
        ],
        nextSyncToken: 'tok',
      },
    ];
    await service.syncWatch('w1', NOW);
    expect(blockOffs).toHaveLength(0);
  });

  it('410 Gone clears the sync token and performs a full resync that drops stale block-offs', async () => {
    const { service, client, blockOffs, watch } = setup({ syncToken: 'stale' });
    blockOffs.push(
      {
        locationId: 'l1',
        source: 'GOOGLE',
        externalId: 'gone-in-google',
        startTime: new Date(future(2)),
        endTime: new Date(future(3)),
      },
      { locationId: 'l1', source: 'MANUAL', externalId: null },
    );
    client.listResponses = [
      () => {
        throw apiError(410, 'Sync token is no longer valid');
      },
      { items: [busy('fresh')], nextSyncToken: 'tok-new' },
    ];

    await service.syncWatch('w1', NOW);

    expect(client.listCalls).toHaveLength(2);
    expect(client.listCalls[0].syncToken).toBe('stale');
    expect(client.listCalls[1].syncToken).toBeUndefined();
    expect(client.listCalls[1].timeMin).toBeDefined();
    expect(blockOffs.map((b) => b.externalId)).toEqual([null, 'fresh']);
    expect(watch.syncToken).toBe('tok-new');
    expect(watch.lastFullSyncAt).toEqual(NOW);
  });

  it('other errors propagate (so the queue retries) and the sync token is kept', async () => {
    const { service, client, watch } = setup({ syncToken: 'tok-1' });
    client.listResponses = [
      () => {
        throw apiError(500);
      },
    ];
    await expect(service.syncWatch('w1', NOW)).rejects.toThrow('status 500');
    expect(watch.syncToken).toBe('tok-1');
  });

  it('skips a watch whose location was relinked to another calendar', async () => {
    const { service, client, watch } = setup();
    watch.location.googleCalendarId = 'other@group.calendar.google.com';
    await service.syncWatch('w1', NOW);
    expect(client.listCalls).toHaveLength(0);
  });
});
