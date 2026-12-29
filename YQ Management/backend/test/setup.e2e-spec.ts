/**
 * Setting up a new business on a real database: what is on the plan is what
 * the business gets, once, however often the button is pressed.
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
import { queuesReady } from './support/queues-ready';

const maybe = process.env.CONCURRENCY_DATABASE_URL ? describe : describe.skip;

const PLAN = {
  businessType: 'wedding_seating',
  services: [
    {
      name: 'Dinner',
      about: 'Dinner in the garden.',
      minutes: 90,
      price: 120.5,
      book: false,
      party: true,
      questions: [{ ask: 'Any allergies?', kind: 'text', must: false }],
      stages: [
        {
          name: 'Ticket check',
          customer: 'Show your ticket.',
          staff: 'Look at the ticket.',
          where: 'Gate 1',
          who: 'Host',
          results: [
            { name: 'Valid', to: 'Meal' },
            { name: 'Not valid', to: 'end' },
          ],
        },
        {
          name: 'Health form',
          kind: 'form',
          questions: [{ ask: 'Do you feel well?', kind: 'choice' }],
        },
        { name: 'Meal', kind: 'collect', count: 1, unit: 'meal', scan: true },
        { name: 'Rest', kind: 'wait', minutes: 15, optional: true },
      ],
    },
    { name: 'Coffee', price: 25, walkIn: true, spots: 3 },
  ],
  pay: 'arrival',
  seating: { title: 'Zanele & Bheki', tables: 20, seatsPerTable: 8 },
  welcome: { title: 'Welcome', message: 'We are happy you are here.' },
  hours: { saturday: '10:00-23:00' },
};

maybe('setting up a business (real DB)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let jwt: JwtService;

  const newBusiness = async (role: 'OWNER' | 'STAFF' = 'OWNER') => {
    const stamp = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
    const tenant = await prisma.tenant.create({
      data: { name: 'New business', subdomain: `setup-${stamp}` },
    });
    const user = await prisma.user.create({
      data: {
        email: `setup.${stamp}@example.com`,
        password: 'x',
        tenantId: tenant.id,
        role,
      },
    });
    const token = jwt.sign({
      sub: user.id,
      email: user.email,
      role,
      tenantId: tenant.id,
    });
    return { tenantId: tenant.id, token };
  };
  const post = (path: string, token: string | null, body: object) => {
    const req = request(app.getHttpServer()).post(path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return req.send(body);
  };
  const press = (token: string | null, plan: object = PLAN, more = {}) =>
    post('/onboarding/setup/apply', token, {
      plan,
      placeName: 'Main hall',
      timezone: 'Africa/Johannesburg',
      currency: 'ZAR',
      ...more,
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
    jwt = app.get(JwtService);
  }, 60_000);

  afterAll(async () => {
    await queuesReady(app);
    await app.close();
  });

  it('creates everything that is on the plan', async () => {
    const { tenantId, token } = await newBusiness();
    const res = await press(token);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ missing: [] });

    const services = await prisma.service.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      include: { queues: true },
    });
    expect(services).toMatchObject([
      {
        name: 'Dinner',
        expectedDuration: 90,
        basePrice: 12050,
        allowAppointments: false,
        formConfig: [expect.objectContaining({ label: 'Any allergies?' })],
      },
      { name: 'Coffee', basePrice: 2500, concurrentSlots: 3 },
    ]);
    expect(services.every((s) => s.queues.length === 1)).toBe(true);

    const flow = await prisma.serviceFlow.findFirstOrThrow({
      where: { tenantId, serviceId: services[0].id },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    expect(flow.paymentTiming).toBe('CHECKIN');
    const own = flow.steps.filter(
      (s) => !['CHECK_IN', 'CHECK_OUT', 'PAYMENT'].includes(s.type),
    );
    expect(own.map((s) => s.name)).toEqual([
      'Ticket check',
      'Health form',
      'Meal',
      'Rest',
    ]);
    expect(own[0]).toMatchObject({
      customerInstruction: 'Show your ticket.',
      staffInstruction: 'Look at the ticket.',
      locationDescription: 'Gate 1',
    });

    const list = await prisma.seatingPlan.findFirstOrThrow({
      where: { tenantId },
      include: { tables: true },
    });
    expect(list.title).toBe('Zanele & Bheki');
    expect(list.serviceId).toBe(services[0].id);
    expect(list.tables).toHaveLength(20);
    expect(list.tables.every((t) => t.seats === 8)).toBe(true);
  });

  it('creates it once when the button is pressed many times', async () => {
    const { tenantId, token } = await newBusiness();
    const all = await Promise.all(
      Array.from({ length: 6 }, () => press(token)),
    );
    expect(all.map((r) => r.status)).toEqual(Array(6).fill(201));
    expect(
      new Set(all.map((r) => JSON.stringify(r.body.serviceIds))).size,
    ).toBe(1);
    expect(await prisma.service.count({ where: { tenantId } })).toBe(2);
    expect(await prisma.location.count({ where: { tenantId } })).toBe(1);
    expect(await prisma.seatingPlan.count({ where: { tenantId } })).toBe(1);
    // Another plan later changes nothing either.
    await press(token, { services: [{ name: 'Other' }] }).expect(201);
    expect(await prisma.service.count({ where: { tenantId } })).toBe(2);
  });

  it('keeps out strangers and staff, and refuses nonsense', async () => {
    await press(null).expect(401);
    const staff = await newBusiness('STAFF');
    await press(staff.token).expect(403);
    await post('/onboarding/setup/propose', null, { message: 'x' }).expect(401);
    await post('/onboarding/setup/propose', staff.token, {
      message: 'x',
    }).expect(403);
    const { token, tenantId } = await newBusiness();
    await press(token, { services: [] }).expect(400);
    await press(token, PLAN, { tenantId: staff.tenantId }).expect(400);
    await post('/onboarding/setup/propose', token, {}).expect(400);
    expect(await prisma.service.count({ where: { tenantId } })).toBe(0);
  });

  it('gives a ready-made set-up that can be created as it is', async () => {
    const { token, tenantId } = await newBusiness();
    const res = await post('/onboarding/setup/propose', token, {
      template: 'auto_repair_shop',
    });
    expect(res.status).toBe(201);
    const { plan } = res.body as { plan: { services: unknown[] } };
    const made = await press(token, plan);
    expect(made.body).toMatchObject({ missing: [], seating: null });
    expect(await prisma.service.count({ where: { tenantId } })).toBe(
      plan.services.length,
    );
  });
});
