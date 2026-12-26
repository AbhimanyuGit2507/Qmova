import { WhatsappConnectionService } from '../whatsapp-connection.service';
import { WhatsappEvolutionClient } from '../whatsapp-evolution.client';
import { WhatsappService } from '../whatsapp.service';

const NAME = 'tenant_abc12345';
type State = 'connecting' | 'close' | 'open';

/**
 * Stands in for the gateway (Evolution API 2.3.7), including its bad habit:
 * a deleted link keeps its name for a moment, so making it again is refused.
 */
function gateway(start: { state: State; code?: string } | null) {
  let link = start;
  let leaving = 0;
  const calls: string[] = [];
  const ok = (data: unknown) => ({ status: 200, data });
  const fail = (status: number) => ({
    status,
    data: null,
    error: { message: `gateway said ${status}`, status, raw: '' },
  });
  const down = { is: false, noCodes: false };
  const fetchEvo = (path: string, method = 'GET') => {
    const action = path.split('/')[2];
    calls.push(`${method} ${action}`);
    if (down.is) return Promise.resolve(fail(503));
    if (leaving > 0 && --leaving === 0) link = null;
    if (action === 'create') {
      if (link) return Promise.resolve(fail(403));
      link = {
        state: 'connecting',
        code: down.noCodes ? undefined : '2@fresh-code',
      };
      return Promise.resolve(ok({ qrcode: { code: link.code, base64: null } }));
    }
    if (path.startsWith('/webhook')) return Promise.resolve(ok({}));
    if (!link) return Promise.resolve(fail(404));
    if (action === 'delete') {
      leaving = 3;
      return Promise.resolve(ok({}));
    }
    if (action === 'connect' && link.state !== 'open') {
      return Promise.resolve(ok({ code: link.code, base64: null }));
    }
    return Promise.resolve(ok({ instance: { state: link.state } }));
  };
  return { calls, down, fetchEvo: jest.fn(fetchEvo), link: () => link };
}

function build(start: { state: State; code?: string } | null = null) {
  const tenant = {
    id: 'abc12345-0000',
    whatsappInstanceId: NAME,
    whatsappProvider: null,
  };
  const prisma = {
    tenant: {
      findUnique: jest.fn().mockResolvedValue(tenant),
      findFirst: jest.fn().mockResolvedValue(tenant),
      update: jest.fn().mockResolvedValue(tenant),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const store = new Map<string, string>();
  const redis = {
    client: {
      get: (key: string) => Promise.resolve(store.get(key) ?? null),
      set: (key: string, value: string) =>
        Promise.resolve(store.set(key, value)),
      del: (key: string) => Promise.resolve(store.delete(key)),
      lpush: jest.fn().mockResolvedValue(1),
      ltrim: jest.fn().mockResolvedValue('OK'),
    },
  };
  const log = { logRequest: jest.fn(), logWebhook: jest.fn() };
  const evo = new WhatsappEvolutionClient(
    prisma as never,
    redis as never,
    log as never,
  );
  const gw = gateway(start);
  evo.fetchEvo = gw.fetchEvo as never;
  evo.sleep = () => Promise.resolve();
  const connection = new WhatsappConnectionService(
    prisma as never,
    redis as never,
    evo,
  );
  const realtime = { broadcastTenantUpdate: jest.fn() };
  const service = Object.assign(Object.create(WhatsappService.prototype), {
    prisma,
    redisService: redis,
    whatsappLogger: log,
    realtime,
    evo,
    connection,
    logger: { debug: jest.fn(), log: jest.fn(), warn: jest.fn() },
  }) as WhatsappService;
  return { gw, connection, service, realtime };
}

describe('linking a phone by QR code', () => {
  it('gives the page the code, and keeps giving it while it waits', async () => {
    const { connection } = build();
    expect((await connection.connect('t')).qr).toBe('2@fresh-code');
    // The page asks for the status every two seconds.
    expect(await connection.status('t')).toMatchObject({
      state: 'connecting',
      qr: '2@fresh-code',
    });
  });

  it('shows the code that is already waiting when asked again', async () => {
    const { connection, gw } = build({
      state: 'connecting',
      code: '2@waiting-code',
    });
    expect((await connection.connect('t')).qr).toBe('2@waiting-code');
    expect(gw.calls).not.toContain('DELETE delete');
  });

  it('replaces a stuck link, although its name is freed late', async () => {
    const { connection, gw } = build({ state: 'connecting' });
    expect((await connection.connect('t')).qr).toBe('2@fresh-code');
    expect(gw.link()?.code).toBe('2@fresh-code');
  });

  it('leaves a phone that is already linked alone', async () => {
    const { connection, gw } = build({ state: 'open' });
    expect(await connection.connect('t')).toMatchObject({ state: 'open' });
    expect(gw.calls).not.toContain('DELETE delete');
  });

  it('says so when no code can be made', async () => {
    const broken = build();
    broken.gw.down.is = true;
    await expect(broken.connection.connect('t')).rejects.toThrow('QR code');
    const silent = build();
    silent.gw.down.noCodes = true;
    await expect(silent.connection.connect('t')).rejects.toThrow('QR code');
  });

  it('passes on each new code, because WhatsApp changes it', async () => {
    const { connection, service, realtime } = build();
    await connection.connect('t');
    await service.handleWebhook(NAME, {
      event: 'qrcode.updated',
      data: { qrcode: { code: '2@second-code', base64: 'data:image/png,x' } },
    });
    expect((await connection.status('t')).qr).toBe('2@second-code');
    expect(realtime.broadcastTenantUpdate).toHaveBeenCalledWith(
      'abc12345-0000',
      'whatsapp_connection_update',
      expect.objectContaining({ state: 'connecting', qr: '2@second-code' }),
    );
  });

  it('takes the code away once it is scanned', async () => {
    const { connection, service } = build();
    await connection.connect('t');
    await service.handleWebhook(NAME, {
      event: 'connection.update',
      data: { state: 'connecting' },
    });
    expect((await connection.status('t')).qr).toBeUndefined();
  });

  it('does not delete a new link on a late "logged out" from the old one', async () => {
    const { service, gw } = build({ state: 'connecting', code: '2@new' });
    const loggedOut = {
      event: 'connection.update',
      data: { state: 'close', statusReason: 401 },
    };
    await service.handleWebhook(NAME, loggedOut);
    expect(gw.calls).not.toContain('DELETE delete');

    const old = build({ state: 'close' });
    await old.service.handleWebhook(NAME, loggedOut);
    expect(old.gw.calls).toContain('DELETE delete');
  });
});
