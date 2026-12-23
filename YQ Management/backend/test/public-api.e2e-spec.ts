/**
 * The public API and signed webhooks through the whole app on a real database:
 * guards, validation, tenant separation, queue and delivery log.
 */
import request from 'supertest';
import { createHmac, randomUUID } from 'crypto';
import { createServer, IncomingHttpHeaders, Server } from 'http';
import type { AddressInfo } from 'net';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppModule } from '../src/app.module';
import { ApiKeyService } from '../src/developer/api-key.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { SubscriptionService } from '../src/subscription/subscription.service';
import { WebhookUrlValidator } from '../src/webhooks/webhook-url-validator.service';
import { WebhooksService } from '../src/webhooks/webhooks.service';

const url = process.env.CONCURRENCY_DATABASE_URL;
const maybe = url ? describe : describe.skip;

maybe('public API and webhooks (real DB)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let receiver: Server;
  const received: { headers: IncomingHttpHeaders; body: string }[] = [];
  const mine = randomUUID();
  const other = randomUUID();
  const keys: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let secret: string;
  let endpointId: string;

  const api = (method: 'get' | 'post', path: string, key = keys.full) =>
    request(app.getHttpServer() as Server)
      [method](`/public-api/v1${path}`)
      .set('Authorization', `Bearer ${key}`);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;

    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0);
    prisma = app.get(PrismaService);
    // Plans are covered elsewhere. The receiver runs on this machine, which the
    // address check rightly refuses.
    const plans = app.get(SubscriptionService);
    jest.spyOn(plans, 'requireFeature').mockResolvedValue(undefined);
    jest.spyOn(plans, 'checkLimit').mockResolvedValue(undefined as never);
    const urls = app.get(WebhookUrlValidator);
    jest.spyOn(urls, 'validate').mockResolvedValue(undefined);
    jest
      .spyOn(urls, 'validateAndResolve')
      .mockResolvedValue({ hostname: 'x', addresses: [] } as never);

    for (const [label, tenantId] of [
      ['mine', mine],
      ['other', other],
    ]) {
      await prisma.tenant.create({
        data: { id: tenantId, name: label, subdomain: `api-${tenantId}` },
      });
      const location = await prisma.location.create({
        data: { tenantId, name: `${label} branch`, timezone: 'UTC' },
      });
      const service = await prisma.service.create({
        data: { tenantId, name: `${label} service`, locationId: location.id },
      });
      const queue = await prisma.queue.create({
        data: {
          tenantId,
          name: `${label} queue`,
          locationId: location.id,
          status: 'ACTIVE',
          services: { connect: { id: service.id } },
        },
      });
      ids[`${label}Location`] = location.id;
      ids[`${label}Service`] = service.id;
      ids[`${label}Queue`] = queue.id;
    }
    const apiKeys = app.get(ApiKeyService);
    const make = async (tenantId: string, scopes?: string[]) =>
      (await apiKeys.create(tenantId, null, { name: 'k', scopes })).key;
    keys.full = await make(mine, [
      'visits:read',
      'visits:write',
      'appointments:read',
      'catalog:read',
    ]);
    keys.plain = await make(mine);
    keys.other = await make(other);

    receiver = createServer((req, res) => {
      let body = '';
      req.on('data', (c: Buffer) => (body += c.toString()));
      req.on('end', () => {
        received.push({ headers: req.headers, body });
        res.end();
      });
    });
    await new Promise<void>((done) => receiver.listen(0, '127.0.0.1', done));
    const { port } = receiver.address() as AddressInfo;
    const hook = await app
      .get(WebhooksService)
      .createWebhook(mine, { url: `http://127.0.0.1:${port}/` });
    secret = hook.secret;
    endpointId = hook.id;
  }, 120_000);

  afterAll(async () => {
    receiver?.close();
    await app?.close();
  });

  const visitBody = (extra: object = {}) => ({
    customerName: 'Ada Example',
    serviceId: ids.mineService,
    locationId: ids.mineLocation,
    ...extra,
  });

  it('refuses unknown keys and keys without the scope', async () => {
    await api('get', '/visits', 'qk_live_wrong').expect(401);
    await api('get', '/visits', keys.plain).expect(200);
    await api('post', '/visits', keys.plain).send(visitBody()).expect(403);
  });

  it('lists only this workspace’s services and locations', async () => {
    const services = await api('get', '/services').expect(200);
    expect(services.body).toMatchObject({
      data: [{ id: ids.mineService }],
      nextCursor: null,
    });
    const locations = await api('get', '/locations').expect(200);
    expect(locations.body).toMatchObject({ data: [{ id: ids.mineLocation }] });
    expect(locations.headers['x-ratelimit-limit']).toBe('120');
  });

  it('creates a visit once per Idempotency-Key, pages and cancels', async () => {
    const key = randomUUID();
    const create = () =>
      api('post', '/visits').set('Idempotency-Key', key).send(visitBody());
    const first = await create().expect(201);
    const again = await create().expect(201);
    const { id } = first.body as { id: string };
    expect((again.body as { id: string }).id).toBe(id);
    expect(first.body).toMatchObject({
      customer: { name: 'Ada Example' },
      queue: { id: ids.mineQueue },
    });
    await api('post', '/visits').send(visitBody()).expect(201);

    const page1 = await api('get', '/visits?limit=1').expect(200);
    const one = page1.body as { data: { id: string }[]; nextCursor: string };
    const page2 = await api(
      'get',
      `/visits?limit=1&after=${one.nextCursor}`,
    ).expect(200);
    const two = page2.body as { data: { id: string }[]; nextCursor: null };
    expect(two.nextCursor).toBeNull();
    expect(two.data[0].id).not.toBe(one.data[0].id);

    await api('get', `/visits/${id}`, keys.other).expect(404);
    const cancelled = await api('post', `/visits/${id}/cancel`)
      .send({ reason: 'Customer called' })
      .expect(200);
    expect(cancelled.body).toMatchObject({ currentState: 'CANCELLED' });
  });

  it('refuses another workspace’s ids and unknown fields', async () => {
    await api('post', '/visits')
      .send(visitBody({ serviceId: ids.otherService }))
      .expect(400);
    await api('post', '/visits')
      .send(visitBody({ priority: 99 }))
      .expect(400);
    await api('get', '/visits?status=NOPE').expect(400);
  });

  it('cannot cancel another workspace’s visit', async () => {
    const list = await api('get', '/visits?limit=1').expect(200);
    const { id } = (list.body as { data: { id: string }[] }).data[0];
    const { key } = await app
      .get(ApiKeyService)
      .create(other, null, { name: 'w', scopes: ['visits:write'] });
    await api('post', `/visits/${id}/cancel`, key).send({}).expect(404);
  });

  it('delivers the visit to the webhook, signed, and logs it', async () => {
    const find = () =>
      received.find((r) => r.headers['x-qmova-event'] === 'VISIT_CREATED');
    for (let i = 0; i < 100 && !find(); i++) {
      await new Promise((done) => setTimeout(done, 200));
    }
    const { headers, body } = find()!;
    const time = headers['x-qmova-timestamp'] as string;
    expect(headers['x-qmova-signature']).toBe(
      `v1=${createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')}`,
    );
    expect(JSON.parse(body)).toMatchObject({
      event: 'VISIT_CREATED',
      data: { tenantId: mine, customer: { name: 'Ada Example' } },
    });
    expect(body).not.toMatch(/token/i);
    await new Promise((done) => setTimeout(done, 300));
    const log = await app.get(WebhooksService).listDeliveries(endpointId, mine);
    expect(log.some((d) => d.status === 'DELIVERED')).toBe(true);
    await expect(
      app.get(WebhooksService).listDeliveries(endpointId, other),
    ).rejects.toThrow('not found');
  }, 60_000);

  it('limits each key to 120 calls a minute', async () => {
    const statuses: number[] = [];
    // Enough for both sides of a minute change.
    for (let i = 0; i < 250 && !statuses.includes(429); i++) {
      statuses.push((await api('get', '/locations', keys.plain)).status);
    }
    expect(statuses).toContain(429);
  }, 60_000);
});
