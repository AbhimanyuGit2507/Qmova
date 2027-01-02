/**
 * Real-database concurrency scenarios. Needs a throwaway Postgres + Redis:
 *   CONCURRENCY_DATABASE_URL=postgresql://…/yq_concurrency_test npm run test:concurrency
 * The pool is forced to 5 so any query that grabs a second connection inside
 * a transaction starves deterministically instead of passing by luck.
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { ConcurrencyFixture, Fired } from './support/concurrency-fixtures';

const url = process.env.CONCURRENCY_DATABASE_URL;
const maybe = url ? describe : describe.skip;

maybe('concurrency (real DB, pool=5)', () => {
  let app: INestApplication;
  let prisma: any;
  let fx: ConcurrencyFixture;
  let fire: (n: number, make: (i: number) => request.Test) => Promise<Fired[]>;

  const join = (body: any, extra: Record<string, string> = {}) => {
    const r = request(app.getHttpServer()).post('/public-visit/join-multiple');
    for (const [k, v] of Object.entries(extra)) r.set(k, v);
    return r.send(body);
  };
  const bookBody = (i: number, bookings: any[]) => ({
    customerName: `Customer ${i}`,
    phone: `+2782000${String(i).padStart(4, '0')}`,
    bookings,
  });

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_POOL_MAX = '5';
    const { Test } = require('@nestjs/testing');
    const { ValidationPipe } = require('@nestjs/common');
    const { ThrottlerGuard } = require('@nestjs/throttler');
    const { JwtService } = require('@nestjs/jwt');
    const { AppModule } = require('../src/app.module');
    const { PrismaService } = require('../src/prisma/prisma.service');
    const {
      AllExceptionsFilter,
    } = require('../src/common/filters/all-exceptions.filter');
    const { HttpAdapterHost } = require('@nestjs/core');
    const support = require('./support/concurrency-fixtures');
    fire = support.fireConcurrently;

    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = mod.createNestApplication();
    app.use(require('cookie-parser')());
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    app.useGlobalFilters(
      new AllExceptionsFilter(app.get(HttpAdapterHost), app.get(PrismaService)),
    );
    app.getHttpAdapter().getInstance().set('trust proxy', 'loopback');
    await app.init();
    // One listening server: per-request listeners reset sockets under load.
    await app.listen(0);
    prisma = app.get(PrismaService);
    fx = await support.seedConcurrencyTenant(prisma, app.get(JwtService));
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  }, 30_000);

  it('C1: 50 bookings for one slot never return 5xx', async () => {
    const res = await fire(50, (i) =>
      join(
        bookBody(i, [
          { serviceId: fx.apptServiceId, scheduledFor: fx.slotIso },
        ]),
      ),
    );
    const ok = res.filter((r) => r.status === 201);
    expect(res.filter((r) => r.status >= 500)).toEqual([]);
    expect(ok).toHaveLength(1);
    for (const r of res.filter((r) => r.status !== 201)) {
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('SLOT_TAKEN');
    }
    const rows = await prisma.visit.count({
      where: {
        serviceId: fx.apptServiceId,
        scheduledTime: new Date(fx.slotIso),
      },
    });
    expect(rows).toBe(1);
  }, 120_000);

  it('C2: 50 walk-ins all get unique tickets', async () => {
    const res = await fire(50, (i) =>
      join(
        bookBody(100 + i, [
          { serviceId: fx.walkInServiceId, queueId: fx.walkInQueueId },
        ]),
      ),
    );
    expect(res.filter((r) => r.status >= 500)).toEqual([]);
    expect(res.every((r) => r.status === 201)).toBe(true);
    const ids = res.map((r) => r.body[0].displayId);
    expect(new Set(ids).size).toBe(50);
  }, 120_000);

  async function seedFlowVisits(n: number, offset: number): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const r = await join(
        bookBody(offset + i, [
          { serviceId: fx.flowServiceId, queueId: fx.flowQueueId },
        ]),
        { 'X-Forwarded-For': `198.51.100.${(i % 250) + 1}` },
      );
      expect(r.status).toBe(201);
      ids.push(r.body[0].id);
    }
    return ids;
  }
  const start = (id: string) =>
    request(app.getHttpServer())
      .post(`/visits/${id}/start`)
      .set('Authorization', `Bearer ${fx.ownerToken}`);

  it('C3: 20 concurrent starts on distinct flow visits', async () => {
    const ids = await seedFlowVisits(20, 200);
    const res = await fire(20, (i) => start(ids[i]));
    expect(res.map((r) => r.status)).toEqual(Array(20).fill(201));
    for (const r of res) expect(r.ms).toBeLessThan(3000);
    for (const id of ids) {
      const v = await prisma.visit.findUnique({
        where: { id },
        include: { visitSteps: true },
      });
      expect(v.currentState).toBe('IN_SERVICE');
      expect(
        v.visitSteps.filter((s: any) => s.status === 'ACTIVE'),
      ).toHaveLength(1);
    }
  }, 120_000);

  it('C4: 10 concurrent starts on one visit -> one 201, rest 409', async () => {
    const [id] = await seedFlowVisits(1, 300);
    const res = await fire(10, () => start(id));
    expect(res.filter((r) => r.status === 201)).toHaveLength(1);
    expect(res.filter((r) => r.status === 409)).toHaveLength(9);
  }, 120_000);

  it('C5: customer ORDER submission activates the next stage', async () => {
    const r = await join(
      bookBody(400, [
        { serviceId: fx.orderFlowServiceId, queueId: fx.orderQueueId },
      ]),
    );
    expect(r.status).toBe(201);
    const visit = r.body[0];
    const orderStep = await prisma.visitStep.findFirst({
      where: { visitId: visit.id, type: 'ORDER' },
    });
    const res = await request(app.getHttpServer())
      .post(`/public-visit/${visit.accessToken}/submit-order/${orderStep.id}`)
      .send({ selectedItems: [{ id: 'tea', qty: 1 }] });
    expect(res.status).toBe(201);
    const after = await prisma.visit.findUnique({
      where: { id: visit.id },
      include: { visitSteps: { orderBy: { stepOrder: 'asc' } } },
    });
    expect(after.operatorId).toBeNull();
    expect(after.visitSteps[0].assignedStaffId).toBeNull();
    expect(after.visitSteps[1].status).toBe('ACTIVE');
  }, 60_000);

  it('C6: a cart with one taken appointment rolls back entirely', async () => {
    const phone = '+27820099999';
    const first = await join({
      customerName: 'Holder',
      phone: '+27820088888',
      bookings: [{ serviceId: fx.apptService2Id, scheduledFor: fx.slotIso2 }],
    });
    expect(first.status).toBe(201);
    const res = await join({
      customerName: 'Cart',
      phone,
      bookings: [
        { serviceId: fx.walkInServiceId, queueId: fx.walkInQueueId },
        { serviceId: fx.apptService2Id, scheduledFor: fx.slotIso2 },
      ],
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SLOT_TAKEN');
    const customer = await prisma.customer.findFirst({
      where: { tenantId: fx.tenantId, phone },
    });
    const visits = customer
      ? await prisma.visit.count({ where: { customerId: customer.id } })
      : 0;
    expect(visits).toBe(0);
  }, 60_000);

  it('C7: Idempotency-Key reused after a 409 returns 409 again', async () => {
    const key = `idem-${Date.now()}`;
    const body = bookBody(700, [
      { serviceId: fx.apptServiceId, scheduledFor: fx.slotIso },
    ]);
    const a = await join(body, { 'Idempotency-Key': key });
    const b = await join(body, { 'Idempotency-Key': key });
    for (const r of [a, b]) {
      expect(r.status).toBe(409);
      expect(r.status).toBeLessThan(500);
    }
  }, 60_000);
});
