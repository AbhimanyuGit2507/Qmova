import { ForbiddenException } from '@nestjs/common';
import { GoogleCalendarWatchService } from '../google-calendar-watch.service';
import { GoogleCalendarWebhookController } from '../google-calendar-webhook.controller';
import {
  generateChannelToken,
  hashChannelToken,
  verifyChannelToken,
} from '../google-calendar-token';
import { INBOUND_JOB } from '../google-calendar.constants';
import { FakeGoogleCalendarClient, fakeFactory } from './fake-google-calendar';

const TOKEN = 'secret-channel-token';

const LINKED = [
  {
    id: 'l1',
    tenantId: 't1',
    googleIntegrationId: 'i1',
    googleCalendarId: null,
  },
];

function setup(
  opts: { backendUrl?: string; watches?: any[]; locations?: any[] } = {},
) {
  const watchRows: any[] = opts.watches ?? [
    {
      id: 'w1',
      tenantId: 't1',
      locationId: 'l1',
      integrationId: 'i1',
      calendarId: 'primary',
      channelId: 'chan-1',
      channelTokenHash: hashChannelToken(TOKEN),
      resourceId: 'res-1',
      expiration: new Date(Date.now() + 5 * 24 * 3600_000),
      syncToken: 'tok',
      lastSyncedAt: new Date(),
      lastFullSyncAt: new Date(),
    },
  ];
  const blockOffDeletes: any[] = [];
  const prisma: any = {
    googleCalendarWatch: {
      findUnique: jest
        .fn()
        .mockImplementation(
          async ({ where }: any) =>
            watchRows.find((w) => w.channelId === where.channelId) ?? null,
        ),
      findMany: jest
        .fn()
        .mockImplementation(async (args?: any) =>
          watchRows.filter(
            (w) =>
              !args?.where?.integrationId ||
              (w.integrationId === args.where.integrationId &&
                w.tenantId === args.where.tenantId),
          ),
        ),
      create: jest.fn().mockImplementation(async ({ data }: any) => {
        const row = {
          id: `w-${watchRows.length + 1}`,
          channelId: null,
          resourceId: null,
          ...data,
        };
        watchRows.push(row);
        return row;
      }),
      update: jest.fn().mockImplementation(async ({ where, data }: any) => {
        const row = watchRows.find((w) => w.id === where.id);
        Object.assign(row, data);
        return row;
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockImplementation(async ({ where }: any) => {
        const i = watchRows.findIndex((w) => w.id === where.id);
        if (i >= 0) watchRows.splice(i, 1);
        return { count: 1 };
      }),
    },
    location: {
      findMany: jest.fn().mockResolvedValue(opts.locations ?? LINKED),
    },
    blockOff: {
      deleteMany: jest.fn().mockImplementation((args: any) => {
        blockOffDeletes.push(args);
        return Promise.resolve({ count: 0 });
      }),
    },
    $transaction: jest
      .fn()
      .mockImplementation((ops: Promise<any>[]) => Promise.all(ops)),
  };
  const config: any = {
    get: jest.fn((k: string) =>
      k === 'BACKEND_URL'
        ? (opts.backendUrl ?? 'https://api.example.test')
        : undefined,
    ),
  };
  const hooks: { disconnect?: any; links?: any } = {};
  const googleService: any = {
    onBeforeDisconnect: jest.fn((fn) => (hooks.disconnect = fn)),
    onLocationLinksChanged: jest.fn((fn) => (hooks.links = fn)),
  };
  const client = new FakeGoogleCalendarClient();
  const queue: any = { add: jest.fn().mockResolvedValue(undefined) };
  const service = new GoogleCalendarWatchService(
    prisma,
    config,
    googleService,
    fakeFactory(client),
    queue,
  );
  return { service, prisma, client, queue, watchRows, hooks, blockOffDeletes };
}

describe('channel token helpers', () => {
  it('verifies only the matching secret, in constant time form', () => {
    const t = generateChannelToken();
    const h = hashChannelToken(t);
    expect(h).not.toContain(t);
    expect(verifyChannelToken(t, h)).toBe(true);
    expect(verifyChannelToken(t + 'x', h)).toBe(false);
    expect(verifyChannelToken(undefined, h)).toBe(false);
    expect(verifyChannelToken(t, null)).toBe(false);
    expect(generateChannelToken()).not.toBe(t);
  });
});

describe('GoogleCalendarWatchService webhook verification', () => {
  const good = {
    channelId: 'chan-1',
    token: TOKEN,
    resourceId: 'res-1',
    resourceState: 'exists',
    messageNumber: '7',
  };

  it('accepts a valid notification and queues an inbound sync (deduplicated per message)', async () => {
    const { service, queue } = setup();
    await expect(service.handleNotification(good)).resolves.toBe(true);
    expect(queue.add).toHaveBeenCalledWith(
      INBOUND_JOB,
      { watchId: 'w1' },
      expect.objectContaining({ jobId: 'chan-1-7' }),
    );
  });

  it('rejects a wrong token without queuing anything', async () => {
    const { service, queue } = setup();
    await expect(
      service.handleNotification({ ...good, token: 'nope' }),
    ).resolves.toBe(false);
    await expect(
      service.handleNotification({ ...good, token: undefined }),
    ).resolves.toBe(false);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('rejects an unknown channel and a mismatching resource id', async () => {
    const { service, queue } = setup();
    await expect(
      service.handleNotification({ ...good, channelId: 'ghost' }),
    ).resolves.toBe(false);
    await expect(
      service.handleNotification({ ...good, resourceId: 'other' }),
    ).resolves.toBe(false);
    await expect(service.handleNotification({ token: TOKEN })).resolves.toBe(
      false,
    );
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('acknowledges the initial "sync" handshake without a sync job', async () => {
    const { service, queue } = setup();
    await expect(
      service.handleNotification({ ...good, resourceState: 'sync' }),
    ).resolves.toBe(true);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('controller answers 403 for an invalid notification and 200 for a valid one', async () => {
    const { service } = setup();
    const controller = new GoogleCalendarWebhookController(service);
    await expect(
      controller.receive('chan-1', 'bad', 'res-1', 'exists', '1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      controller.receive('chan-1', TOKEN, 'res-1', 'exists', '2'),
    ).resolves.toEqual({ ok: true });
  });
});

describe('GoogleCalendarWatchService lifecycle', () => {
  it('reconcile opens a channel (token stored hashed) and queues the initial sync', async () => {
    const { service, client, queue, watchRows } = setup({
      watches: [],
      locations: [
        { id: 'l1', googleIntegrationId: 'i1', googleCalendarId: null },
      ],
    });
    await service.reconcileTenant('t1');

    expect(client.watches).toHaveLength(1);
    expect(client.watches[0].calendarId).toBe('primary');
    expect(client.watches[0].address).toBe(
      'https://api.example.test/webhooks/google-calendar',
    );
    const row = watchRows[0];
    expect(row.channelTokenHash).toBe(
      hashChannelToken(client.watches[0].token),
    );
    expect(row.channelTokenHash).not.toBe(client.watches[0].token);
    expect(queue.add).toHaveBeenCalledWith(
      INBOUND_JOB,
      { watchId: row.id },
      expect.anything(),
    );
  });

  it('falls back to polling (no channel) when there is no public https URL', async () => {
    const { service, client, watchRows, queue } = setup({
      watches: [],
      backendUrl: 'http://localhost:3000',
      locations: [
        { id: 'l1', googleIntegrationId: 'i1', googleCalendarId: 'cal' },
      ],
    });
    await service.reconcileTenant('t1');
    expect(client.watches).toHaveLength(0);
    expect(watchRows[0].channelId).toBeNull();
    expect(queue.add).toHaveBeenCalled();
  });

  it('records a Google failure on the watch instead of throwing', async () => {
    const { service, client, prisma } = setup({
      watches: [],
      locations: [
        { id: 'l1', googleIntegrationId: 'i1', googleCalendarId: null },
      ],
    });
    client.watchEvents = jest
      .fn()
      .mockRejectedValue(new Error('push not allowed'));
    await expect(service.reconcileTenant('t1')).resolves.toBeUndefined();
    expect(prisma.googleCalendarWatch.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { lastError: 'watch: push not allowed' },
      }),
    );
  });

  it('tears down the old watch (stop channel, drop Google block-offs) when the calendar changes', async () => {
    const { service, client, watchRows, blockOffDeletes } = setup({
      locations: [
        { id: 'l1', googleIntegrationId: 'i1', googleCalendarId: 'new-cal' },
      ],
    });
    await service.reconcileTenant('t1');
    expect(client.stopped).toEqual([
      { channelId: 'chan-1', resourceId: 'res-1' },
    ]);
    expect(blockOffDeletes[0].where).toEqual({
      locationId: 'l1',
      source: 'GOOGLE',
    });
    expect(watchRows.some((w) => w.id === 'w1')).toBe(false);
    expect(watchRows.find((w) => w.calendarId === 'new-cal')).toBeDefined();
  });

  it('disconnect hook stops channels and removes block-offs', async () => {
    const { service, client, watchRows, blockOffDeletes, hooks } = setup();
    service.onModuleInit();
    await hooks.disconnect('i1', 't1');
    expect(client.stopped).toEqual([
      { channelId: 'chan-1', resourceId: 'res-1' },
    ]);
    expect(blockOffDeletes).toHaveLength(1);
    expect(watchRows).toHaveLength(0);
  });

  it('a failing stop at Google does not block cleanup', async () => {
    const { service, client, watchRows } = setup();
    client.stopChannel = jest.fn().mockRejectedValue(new Error('revoked'));
    await service.stopForIntegration('i1', 't1');
    expect(watchRows).toHaveLength(0);
  });

  it('renewal opens a new channel before stopping the old one', async () => {
    const soon = new Date(Date.now() + 3600_000);
    const { service, client, watchRows } = setup();
    watchRows[0].expiration = soon;
    await service.tick();
    expect(client.watches).toHaveLength(1);
    expect(client.stopped).toEqual([
      { channelId: 'chan-1', resourceId: 'res-1' },
    ]);
    expect(watchRows[0].channelId).not.toBe('chan-1');
    expect(watchRows[0].expiration.getTime()).toBeGreaterThan(soon.getTime());
  });

  it('does not renew a healthy channel', async () => {
    const { service, client } = setup();
    await service.tick();
    expect(client.watches).toHaveLength(0);
  });

  it('forces a full resync once a week by clearing the sync token', async () => {
    const { service, watchRows, queue } = setup();
    watchRows[0].lastFullSyncAt = new Date(Date.now() - 8 * 24 * 3600_000);
    await service.tick();
    expect(watchRows[0].syncToken).toBeNull();
    expect(queue.add).toHaveBeenCalledWith(
      INBOUND_JOB,
      { watchId: 'w1' },
      expect.anything(),
    );
  });
});
