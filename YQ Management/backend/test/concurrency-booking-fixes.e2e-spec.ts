/**
 * Online bookings and their Appointment row, on a real database (the sync is a
 * Postgres trigger). Same throwaway Postgres + Redis as concurrency.e2e-spec.
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { ConcurrencyFixture } from './support/concurrency-fixtures';

const url = process.env.CONCURRENCY_DATABASE_URL;
const maybe = url ? describe : describe.skip;

maybe('online booking appointments (real DB)', () => {
  let app: INestApplication;
  let prisma: any;
  let fx: ConcurrencyFixture;
  let n = 0;

  const slot = (daysAhead: number, hour: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + daysAhead);
    d.setUTCHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const book = (scheduledFor: string) => {
    n += 1;
    return request(app.getHttpServer())
      .post('/public-visit/join-multiple')
      .send({
        customerName: `Booker ${n}`,
        phone: `+2783000${String(n).padStart(4, '0')}`,
        bookings: [{ serviceId: fx.apptServiceId, scheduledFor }],
      });
  };
  const booked = async (scheduledFor: string) => {
    const res = await book(scheduledFor);
    expect(res.status).toBe(201);
    return prisma.visit.findUnique({
      where: { id: res.body[0].id },
      include: { appointment: true },
    });
  };
  const appointment = (id: string) =>
    prisma.appointment.findUnique({ where: { id } });
  // What a booking waiting for online payment looks like.
  const holdForPayment = async (v: any) => {
    await prisma.appointment.update({
      where: { id: v.appointmentId },
      data: { status: 'PENDING_VERIFICATION' },
    });
    await setState(v.id, 'PENDING_PAYMENT');
  };
  const setState = (id: string, currentState: string) =>
    prisma.visit.update({ where: { id }, data: { currentState } });
  const staff = (method: 'patch' | 'delete' | 'get' | 'post', path: string) =>
    request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${fx.ownerToken}`);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    const { Test } = require('@nestjs/testing');
    const { ValidationPipe } = require('@nestjs/common');
    const { ThrottlerGuard } = require('@nestjs/throttler');
    const { JwtService } = require('@nestjs/jwt');
    const { AppModule } = require('../src/app.module');
    const { PrismaService } = require('../src/prisma/prisma.service');
    const support = require('./support/concurrency-fixtures');

    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = mod.createNestApplication();
    app.use(require('cookie-parser')());
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
    fx = await support.seedConcurrencyTenant(prisma, app.get(JwtService));
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  it('creates one linked appointment and counts the slot once', async () => {
    await prisma.service.update({
      where: { id: fx.apptServiceId },
      data: { concurrentSlots: 2 },
    });
    const at = slot(2, 9);
    const visit = await booked(at);
    expect(visit.appointment).toMatchObject({
      status: 'SCHEDULED',
      customerId: visit.customerId,
      serviceId: fx.apptServiceId,
    });
    expect(visit.appointment.scheduledStart.toISOString()).toBe(at);
    // Capacity 2: the first booking must not take both places.
    await booked(at);
    const third = await book(at);
    expect(third.status).toBeGreaterThanOrEqual(400);
    await prisma.service.update({
      where: { id: fx.apptServiceId },
      data: { concurrentSlots: 1 },
    });
  }, 60_000);

  it('follows the visit through check-in, service and completion', async () => {
    const v = await booked(slot(2, 10));
    for (const [state, status] of [
      ['CHECKED_IN', 'CHECKED_IN'],
      ['IN_SERVICE', 'IN_PROGRESS'],
      ['COMPLETED', 'COMPLETED'],
    ]) {
      await setState(v.id, state);
      expect((await appointment(v.appointmentId)).status).toBe(status);
    }
  }, 60_000);

  it('frees an unpaid booking without recording a cancellation', async () => {
    const v = await booked(slot(2, 11));
    await holdForPayment(v);
    await setState(v.id, 'CANCELLED');
    expect((await appointment(v.appointmentId)).status).toBe('REJECTED');
    await setState(v.id, 'SCHEDULED');
    expect((await appointment(v.appointmentId)).status).toBe('SCHEDULED');
  }, 60_000);

  it('a customer cancel closes the appointment and frees the slot', async () => {
    const at = slot(2, 12);
    const v = await booked(at);
    const res = await request(app.getHttpServer())
      .post(`/public-visit/${v.accessToken}/cancel`)
      .send({});
    expect(res.status).toBeLessThan(300);
    expect((await appointment(v.appointmentId)).status).toBe('CANCELLED');
    await booked(at);
  }, 60_000);

  it('a staff reschedule moves the visit too, without clashing with itself', async () => {
    const v = await booked(slot(3, 9));
    const start = new Date(slot(3, 9));
    start.setUTCMinutes(15);
    const res = await staff('patch', `/appointments/${v.appointmentId}`).send({
      scheduledStart: start.toISOString(),
      scheduledEnd: new Date(start.getTime() + 30 * 60_000).toISOString(),
    });
    expect(res.status).toBe(200);
    const moved = await prisma.visit.findUnique({ where: { id: v.id } });
    expect(moved.scheduledTime.toISOString()).toBe(start.toISOString());
  }, 60_000);

  it('deleting the appointment cancels its upcoming visit', async () => {
    const v = await booked(slot(3, 14));
    const res = await staff('delete', `/appointments/${v.appointmentId}`);
    expect(res.status).toBe(200);
    const after = await prisma.visit.findUnique({ where: { id: v.id } });
    expect(after.currentState).toBe('CANCELLED');
  }, 60_000);

  it('hides bookings still waiting for online payment from the schedule', async () => {
    const at = slot(4, 9);
    const v = await booked(at);
    await holdForPayment(v);
    const list = await staff('get', '/appointments');
    expect(list.status).toBe(200);
    expect(list.body.map((a: any) => a.id)).not.toContain(v.appointmentId);
  }, 60_000);

  it('does not use up a ticket number when the booking fails', async () => {
    const walkIn = () => ({
      serviceId: fx.walkInServiceId,
      queueId: fx.walkInQueueId,
    });
    const join = (bookings: any[]) => {
      n += 1;
      return request(app.getHttpServer())
        .post('/public-visit/join-multiple')
        .send({
          customerName: `Walker ${n}`,
          phone: `+2783000${String(n).padStart(4, '0')}`,
          bookings,
        });
    };
    const number = (res: any) =>
      Number(res.body[0].displayId.replace(/\D/g, ''));

    const first = await join([walkIn()]);
    expect(first.status).toBe(201);
    // Both items want the one place in a slot: each looks free on its own, so
    // this fails inside the booking transaction and nothing is booked.
    const twice = { serviceId: fx.apptServiceId, scheduledFor: slot(5, 10) };
    const failed = await join([walkIn(), twice, twice]);
    expect(failed.status).toBeGreaterThanOrEqual(400);
    const next = await join([walkIn()]);
    expect(number(next)).toBe(number(first) + 1);
  }, 60_000);

  it('says whether a portal address is free with a 200 either way', async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: fx.tenantId },
    });
    const check = (value: string) =>
      request(app.getHttpServer()).get(
        `/tenant/subdomain-available?subdomain=${encodeURIComponent(value)}`,
      );
    const free = await check(`free-${Date.now()}`);
    expect(free.status).toBe(200);
    expect(free.body.available).toBe(true);
    const taken = await check(tenant.subdomain.toUpperCase());
    expect(taken.status).toBe(200);
    expect(taken.body).toEqual({
      available: false,
      subdomain: tenant.subdomain,
      suggestion: expect.any(String),
    });
    // What it offers instead can really be taken.
    const offered = await check(taken.body.suggestion);
    expect(offered.body.available).toBe(true);
    // The owner's own address is not "taken" for them.
    const mine = await staff(
      'get',
      `/tenant/subdomain-available?subdomain=${tenant.subdomain}`,
    );
    expect(mine.body.available).toBe(true);
  }, 60_000);

  it('answers a signed-out session probe with no user instead of 401', async () => {
    const probe = (token?: string) => {
      const r = request(app.getHttpServer()).get('/auth/session');
      return token ? r.set('Authorization', `Bearer ${token}`) : r;
    };
    for (const token of [undefined, 'not-a-token']) {
      const res = await probe(token);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ user: null });
    }
    const signedIn = await probe(fx.ownerToken);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.user.tenantId).toBe(fx.tenantId);
    expect(signedIn.body.user.password).toBeUndefined();
    // The protected endpoint is unchanged.
    const me = await request(app.getHttpServer()).get('/auth/me');
    expect(me.status).toBe(401);
  }, 60_000);

  it('gives a kiosk ticket only with the business kiosk key', async () => {
    const join = (key?: string) => {
      n += 1;
      const r = request(app.getHttpServer()).post(
        `/public-visit/queue/${fx.walkInQueueId}/join`,
      );
      if (key) r.set('x-kiosk-key', key);
      return r.send({ name: `Kiosk ${n}`, source: 'KIOSK' });
    };
    const issued = await staff('get', '/tenant/kiosk-key');
    expect(issued.status).toBe(200);
    const ok = await join(issued.body.key);
    expect(ok.status).toBe(201);
    const visit = await prisma.visit.findUnique({ where: { id: ok.body.id } });
    expect(visit.source).toBe('KIOSK');
    expect((await join()).status).toBe(403);
    expect((await join('x'.repeat(43))).status).toBe(403);
  }, 60_000);

  it('gives new flows CHECKOUT payment unless told otherwise', async () => {
    const flowFor = (serviceId: string) =>
      prisma.serviceFlow.findUnique({ where: { serviceId } });
    const created = await staff('post', '/service').send({
      name: `Plain ${Date.now()}`,
      expectedDuration: 15,
      locationId: fx.locationId,
    });
    expect(created.status).toBe(201);
    expect((await flowFor(created.body.id)).paymentTiming).toBe('CHECKOUT');
    // A flow created with no timing at all takes the column default.
    const bare = await prisma.service.create({
      data: {
        tenantId: fx.tenantId,
        locationId: fx.locationId,
        name: `Bare ${Date.now()}`,
        expectedDuration: 15,
      },
    });
    await prisma.serviceFlow.create({
      data: { tenantId: fx.tenantId, serviceId: bare.id, name: 'f' },
    });
    expect((await flowFor(bare.id)).paymentTiming).toBe('CHECKOUT');
  }, 60_000);
});
