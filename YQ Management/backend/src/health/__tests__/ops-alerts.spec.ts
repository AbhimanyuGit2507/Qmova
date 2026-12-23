import type { ExecutionContext } from '@nestjs/common';
import { MetricsTokenGuard } from '../metrics-token.guard';
import { evaluateOps, OpsSnapshot } from '../ops-alert-rules';
import { OpsAlertsService } from '../ops-alerts.service';

const now = new Date('2026-12-23T12:00:00Z');
const hoursAgo = (h: number) => now.getTime() / 1000 - h * 3600;
const good = (h: number) => ({
  ok: true,
  lastAttempt: hoursAgo(h),
  lastSuccess: hoursAgo(h),
  note: '',
});
const healthy: OpsSnapshot = {
  now,
  outbox: {
    pending: 1,
    failed: 900,
    recentlyFailed: 0,
    lagSeconds: 2,
    activeVisits: 3,
  },
  failedJobs: {
    queue_webhooks: 50,
    queue_whatsapp: 0,
    whatsapp: 1,
    'whatsapp-webhooks': 0,
    communication: 0,
    google_calendar_sync: 0,
  },
  backups: {
    'backup-db': good(20),
    'backup-offsite': null,
    'restore-test': good(100),
  },
  offsiteExpected: false,
  unreachable: [],
};
const keys = (s: Partial<OpsSnapshot>) =>
  evaluateOps({ ...healthy, ...s }).map((a) => a.key);

describe('evaluateOps', () => {
  it('is quiet on a healthy platform, old failures and customers’ broken webhooks included', () => {
    expect(keys({})).toEqual([]);
  });

  it('reports delays, failed jobs and anything it could not read', () => {
    expect(
      keys({
        outbox: { ...healthy.outbox!, lagSeconds: 900, recentlyFailed: 9 },
        failedJobs: { ...healthy.failedJobs!, communication: 5 },
        unreachable: ['the database'],
      }),
    ).toEqual([
      'unreachable:the database',
      'outbox-lag',
      'outbox-failed',
      'jobs-failed:communication',
    ]);
  });

  it('reports a stale, missing or never-run backup', () => {
    expect(
      keys({ backups: { ...healthy.backups!, 'backup-db': good(31) } }),
    ).toEqual(['backup:backup-db']);
    expect(
      keys({ backups: { ...healthy.backups!, 'backup-db': null } }),
    ).toEqual(['backup:backup-db']);
    expect(keys({ offsiteExpected: true })).toEqual(['backup:backup-offsite']);
  });

  it('reports a failed restore test at once', () => {
    const failed = { ...good(1), ok: false, note: 'Customer 0/40' };
    const [alert] = evaluateOps({
      ...healthy,
      backups: { ...healthy.backups!, 'restore-test': failed },
    });
    expect(alert.message).toContain('Customer 0/40');
  });

  it('allows one failed dump while the last good one is recent', () => {
    const retrying = { ...good(20), ok: false, note: 'pg_dump failed' };
    expect(
      keys({ backups: { ...healthy.backups!, 'backup-db': retrying } }),
    ).toEqual([]);
  });
});

describe('OpsAlertsService.report', () => {
  const saved = process.env;
  let store: Record<string, string>;
  const send = jest.fn();
  const redis = {
    client: {
      hgetall: () => Promise.resolve({ ...store }),
      hset: (_k: string, v: Record<string, string>) =>
        Promise.resolve(Object.assign(store, v)),
      hdel: (_k: string, ...names: string[]) => {
        for (const n of names) delete store[n];
        return Promise.resolve(names.length);
      },
    },
  };
  const service = () =>
    new OpsAlertsService(
      {} as never,
      redis as never,
      { sendViaSes: send } as never,
    );
  const alert = { key: 'outbox-lag', message: 'Late' };

  beforeEach(() => {
    process.env = { ...saved, ALERT_EMAIL: 'a@x.test, b@x.test' };
    delete process.env.ALERT_WEBHOOK_URL;
    store = {};
    send.mockReset().mockResolvedValue({ success: true });
  });
  afterAll(() => {
    process.env = saved;
  });

  it('sends once, stays quiet while it lasts, then says it is resolved', async () => {
    await service().report([alert]);
    await service().report([alert]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({
      to: ['a@x.test', 'b@x.test'],
    });
    await service().report([]);
    expect(send).toHaveBeenCalledTimes(2);
    expect(store).toEqual({});
  });

  it('tries again when nobody received it', async () => {
    send.mockResolvedValue({ success: true, mocked: true });
    await service().report([alert]);
    await service().report([alert]);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('does not call things resolved while the platform cannot be read', async () => {
    await service().report([alert]);
    await service().report([{ key: 'unreachable:the database', message: 'x' }]);
    expect(Object.keys(store)).toContain('outbox-lag');
  });
});

describe('MetricsTokenGuard', () => {
  const saved = process.env.METRICS_TOKEN;
  const ask = (authorization?: string) =>
    new MetricsTokenGuard().canActivate({
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization } }),
      }),
    } as unknown as ExecutionContext);
  afterAll(() => {
    if (saved === undefined) delete process.env.METRICS_TOKEN;
    else process.env.METRICS_TOKEN = saved;
  });

  it('hides the page until a token is configured', () => {
    delete process.env.METRICS_TOKEN;
    expect(() => ask('Bearer ')).toThrow('Not Found');
  });

  it('accepts only the exact token', () => {
    process.env.METRICS_TOKEN = 'secret-token';
    expect(() => ask()).toThrow('Unauthorized');
    expect(() => ask('Bearer secret-toke')).toThrow('Unauthorized');
    expect(ask('Bearer secret-token')).toBe(true);
  });
});
