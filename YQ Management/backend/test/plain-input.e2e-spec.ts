/**
 * What a request may change: the fields its form has, in its own business,
 * and nothing else.
 */
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  type ConcurrencyFixture,
  seedConcurrencyTenant,
} from './support/concurrency-fixtures';
import { queuesReady } from './support/queues-ready';

const maybe = process.env.CONCURRENCY_DATABASE_URL ? describe : describe.skip;

maybe('requests carry plain data (real DB)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let fx: ConcurrencyFixture;
  let other: ConcurrencyFixture;
  let staff: { id: string; token: string };
  let customerId: string;

  const send = (
    method: 'post' | 'patch',
    path: string,
    body: object,
    token?: string,
  ) => {
    const ask = request(app.getHttpServer())[method](path);
    if (token) ask.set('Authorization', `Bearer ${token}`);
    return ask.send(body);
  };
  const join = (body: object) =>
    send('post', '/public-visit/join-multiple', {
      customerName: 'Rita',
      phone: '+27820000001',
      ...body,
    });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = mod.createNestApplication<NestExpressApplication>();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.listen(0);
    prisma = app.get(PrismaService);
    const jwt = app.get(JwtService);
    fx = await seedConcurrencyTenant(prisma, jwt);
    other = await seedConcurrencyTenant(prisma, jwt);
    const user = await prisma.user.create({
      data: {
        email: `plain.${Date.now()}@example.com`,
        password: 'x',
        tenantId: fx.tenantId,
        role: 'STAFF',
        allowedPages: ['people', 'service-desk'],
      },
    });
    staff = {
      id: user.id,
      token: jwt.sign({
        sub: user.id,
        email: user.email,
        role: 'STAFF',
        tenantId: fx.tenantId,
      }),
    };
    customerId = (
      await prisma.customer.create({
        data: { tenantId: fx.tenantId, name: 'Rita', phone: '+27820000001' },
      })
    ).id;
  }, 60_000);

  afterAll(async () => {
    await queuesReady(app);
    await app.close();
  });

  it('lets staff change a customer, and only the fields of the form', async () => {
    const path = `/customer/${customerId}`;
    await send(
      'patch',
      path,
      { notes: 'Window seat', isVip: true, email: null },
      staff.token,
    ).expect(200);
    for (const body of [
      { tenant: { update: { name: 'Changed' } } },
      { tenantId: other.tenantId },
      { erasedAt: new Date().toISOString() },
      { name: { set: 'x' } },
      { name: null },
      { isVip: 'yes' },
    ])
      await send('patch', path, body, staff.token).expect(400);
    const saved = await prisma.customer.findUniqueOrThrow({
      where: { id: customerId },
      include: { tenant: true },
    });
    expect(saved).toMatchObject({
      name: 'Rita',
      notes: 'Window seat',
      isVip: true,
      tenantId: fx.tenantId,
    });
    expect(saved.tenant.name).toBe('Concurrency Tenant');
  });

  it('keeps a team profile inside the business', async () => {
    const made = await send(
      'post',
      '/staff',
      { name: 'Sam', serviceIds: [fx.apptServiceId], capacity: 2 },
      fx.ownerToken,
    ).expect(201);
    const { id } = made.body as { id: string };
    await send(
      'patch',
      `/staff/${id}`,
      { title: 'Host' },
      fx.ownerToken,
    ).expect(200);
    const foreign = await prisma.user.findFirstOrThrow({
      where: { tenantId: other.tenantId },
    });
    for (const [body, status] of [
      [{ tenant: { connect: { id: other.tenantId } } }, 400],
      [{ location: { connect: { id: other.locationId } } }, 400],
      [{ locationId: other.locationId }, 400],
      [{ serviceIds: [other.apptServiceId] }, 404],
      [{ deskToken: 'mine' }, 400],
    ] as const)
      await send('patch', `/staff/${id}`, body, fx.ownerToken).expect(status);
    await send(
      'post',
      '/staff',
      { name: 'X', userId: foreign.id },
      fx.ownerToken,
    ).expect(404);
  });

  it('invites people only to places of the business', async () => {
    const invite = (more: object) =>
      send(
        'post',
        '/users',
        { name: 'Nia', role: 'STAFF', isKioskOnly: true, ...more },
        fx.ownerToken,
      );
    await invite({ allowedServiceIds: [other.apptServiceId] }).expect(400);
    await invite({ allowedLocationIds: [other.locationId] }).expect(400);
    await invite({ role: 'SUPER_ADMIN' }).expect(400);
    await invite({ allowedServiceIds: [fx.apptServiceId] }).expect(201);
  });

  it('books with one business at a time', async () => {
    await join({
      bookings: [
        { serviceId: fx.walkInServiceId },
        { serviceId: other.walkInServiceId },
      ],
    }).expect(400);
    const stranger = await prisma.staff.create({
      data: { tenantId: other.tenantId, name: 'Stranger' },
    });
    await join({
      bookings: [{ serviceId: fx.walkInServiceId, providerId: stranger.id }],
    }).expect(400);
    expect(
      await prisma.visit.count({ where: { tenantId: other.tenantId } }),
    ).toBe(0);
  });

  it('follows and cancels a ticket by its own link alone', async () => {
    const [ticket] = (
      await join({ bookings: [{ serviceId: fx.walkInServiceId }] }).expect(201)
    ).body as { id: string; accessToken: string }[];
    const subscription = {
      endpoint: `https://fcm.googleapis.com/fcm/send/${Date.now()}`,
      keys: { p256dh: 'a', auth: 'b' },
    };
    const alerts = (body: object) =>
      send('post', '/notifications/push-subscription', body);
    await alerts({
      tenantId: fx.tenantId,
      ticketId: ticket.id,
      subscription,
    }).expect(400);
    await alerts({ accessToken: ticket.id, subscription }).expect(400);
    await alerts({ accessToken: { not: '' }, subscription }).expect(400);
    await alerts({ accessToken: ticket.accessToken, subscription }).expect(201);
    expect(
      await prisma.pushSubscription.findUnique({
        where: { endpoint: subscription.endpoint },
      }),
    ).toMatchObject({ tenantId: fx.tenantId, ticketId: ticket.id });

    const done = await send(
      'post',
      `/public-visit/${ticket.accessToken}/cancel`,
      {},
    ).expect(201);
    expect((done.body as { visit: object }).visit).toEqual({
      id: ticket.id,
      currentState: 'CANCELLED',
      cancelReason: 'Cancelled by customer',
    });
  });

  it('wants a proved code before self check-in', async () => {
    const visit = await prisma.visit.findFirstOrThrow({
      where: { tenantId: fx.tenantId },
    });
    const location = { tenantId: fx.tenantId, locationId: fx.locationId };
    await prisma.checkInOtp.create({
      data: {
        ...location,
        phone: '+27820000001',
        code: '123456',
        verified: true,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await send('post', `/public-checkin/${visit.id}/confirm`, {}).expect(401);
  });
});
