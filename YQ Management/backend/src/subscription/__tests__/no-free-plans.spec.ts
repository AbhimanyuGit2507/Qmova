import {
  type CanActivate,
  type ExecutionContext,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import type { SubscriptionStatus } from '@prisma/client';
import request from 'supertest';
import { RolesGuard } from '../../auth/roles.guard';
import { WorkspaceGuard } from '../../auth/workspace.guard';
import { BillingController } from '../../billing/billing.controller';
import { SubscriptionController } from '../subscription.controller';
import { SubscriptionService } from '../subscription.service';

/**
 * A workspace owner must never be able to switch a plan on, move its end date
 * or unlock limits without a payment. These tests send the real HTTP requests
 * an owner could send, and compare the stored subscription before and after.
 */

const DAY = 86_400_000;

const PLANS = [
  { id: 'trial', name: 'Free Trial', type: 'TRIAL', price: 0, trialDays: 14 },
  { id: 'basic', name: 'Basic', type: 'BASIC', price: 100, trialDays: 0 },
  { id: 'growth', name: 'Growth', type: 'GROWTH', price: 200, trialDays: 0 },
  { id: 'plus', name: 'Plus', type: 'PLUS', price: 400, trialDays: 0 },
].map((p) => ({
  annualPrice: p.price * 10,
  currency: 'ZAR',
  billingInterval: 'monthly',
  active: true,
  features: {},
  limits: {},
  maxQueues: null,
  ...p,
}));

type Row = Record<string, unknown> & {
  status: SubscriptionStatus;
  currentPeriodEnd: Date;
  planId: string;
};

function world(initial: Row | null) {
  const state = { sub: initial };
  const withPlan = () =>
    state.sub
      ? { ...state.sub, plan: PLANS.find((p) => p.id === state.sub?.planId) }
      : null;
  const save = ({ data }: { data: Partial<Row> }) => {
    state.sub = { ...(state.sub as Row), ...data };
    return Promise.resolve(withPlan());
  };
  const none = {
    findMany: jest.fn().mockResolvedValue([]),
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
  };
  const prisma = {
    subscription: {
      findUnique: jest.fn(() => Promise.resolve(withPlan())),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(save),
      update: jest.fn(save),
      upsert: jest.fn(({ update }: { update: Partial<Row> }) =>
        save({ data: update }),
      ),
      updateMany: jest.fn(async (args: { data: Partial<Row> }) => {
        await save(args);
        return { count: 1 };
      }),
    },
    plan: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(PLANS.find((p) => p.id === where.id) ?? null),
      ),
    },
    planPrice: { findUnique: jest.fn().mockResolvedValue(null) },
    transaction: { findFirst: jest.fn().mockResolvedValue(null) },
    visit: { count: jest.fn().mockResolvedValue(0) },
    location: { findFirst: jest.fn().mockResolvedValue(null) },
    user: { findFirst: jest.fn().mockResolvedValue(null) },
    queue: none,
    location: none,
    service: none,
  };
  return { state, prisma };
}

const row = (over: Partial<Row> = {}): Row => ({
  id: 's1',
  tenantId: 't1',
  planId: 'growth',
  status: 'ACTIVE',
  billingInterval: 'monthly',
  currentPeriodStart: new Date(Date.now() - 20 * DAY),
  currentPeriodEnd: new Date(Date.now() + 10 * DAY),
  nextBillingDate: new Date(Date.now() + 10 * DAY),
  trialStartDate: null,
  trialEndDate: null,
  cancelAtPeriodEnd: false,
  cancellationDate: null,
  endedAt: null,
  metadata: {},
  ...over,
});

const past = new Date(Date.now() - 5 * DAY);
const STATES: [string, Row | null][] = [
  ['no subscription', null],
  ['ACTIVE', row()],
  [
    'TRIAL',
    row({
      status: 'TRIAL',
      planId: 'trial',
      trialEndDate: new Date(Date.now() + 2 * DAY),
    }),
  ],
  ['EXPIRED', row({ status: 'EXPIRED', currentPeriodEnd: past })],
  ['PAST_DUE', row({ status: 'PAST_DUE', currentPeriodEnd: past })],
  ['CANCELLED', row({ status: 'CANCELLED', currentPeriodEnd: past })],
  [
    'CANCELLED before its period ended',
    row({ status: 'CANCELLED', cancellationDate: past, endedAt: past }),
  ],
  [
    'complimentary',
    row({ metadata: { isFree: true }, currentPeriodEnd: past }),
  ],
];

const FREE_UNLOCK = {
  planId: 'plus',
  startTrial: true,
  trialDays: 36500,
  metadata: {
    customFeatures: { apiAccess: true },
    customLimits: { maxLocations: 9999 },
  },
};

const OWNER_CALLS: [method: 'put' | 'post', path: string, body: object][] = [];
for (const base of [
  '/billing/subscriptions',
  '/billing/workspace/subscription',
]) {
  OWNER_CALLS.push(
    ['post', base, { planId: 'plus' }],
    ['post', base, FREE_UNLOCK],
    ['put', `${base}/upgrade`, { planId: 'plus' }],
    ['put', `${base}/upgrade`, { planId: 'plus', billingInterval: 'YEARLY' }],
    ['put', `${base}/downgrade`, { planId: 'plus' }],
    ['put', `${base}/downgrade`, { planId: 'growth' }],
    ['put', `${base}/downgrade`, { planId: 'basic' }],
    ['put', `${base}/downgrade`, { planId: 'trial' }],
    ['post', `${base}/resume`, {}],
    ['post', `${base}/resume`, { planId: 'plus' }],
    ['post', `${base}/renew`, {}],
    ['post', `${base}/expire-trial`, {}],
    ['post', `${base}/trial`, { planId: 'plus' }],
    ['post', `${base}/trial`, FREE_UNLOCK],
  );
}

class AsOwner implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    ctx.switchToHttp().getRequest<{ user: unknown }>().user = {
      id: 'u1',
      tenantId: 't1',
      role: 'OWNER',
    };
    return true;
  }
}

async function start(initial: Row | null) {
  const w = world(initial);
  const service = new (
    SubscriptionService as unknown as new (
      ...args: unknown[]
    ) => SubscriptionService
  )(
    w.prisma,
    new Proxy({}, { get: () => jest.fn().mockResolvedValue(undefined) }),
    new Proxy({}, { get: () => jest.fn().mockResolvedValue({}) }),
  );
  const moduleRef = await Test.createTestingModule({
    controllers: [SubscriptionController, BillingController],
  })
    .useMocker((token) => (token === SubscriptionService ? service : {}))
    .overrideGuard(AuthGuard('jwt'))
    .useClass(AsOwner)
    .overrideGuard(RolesGuard)
    .useValue({ canActivate: () => true })
    .overrideGuard(WorkspaceGuard)
    .useValue({ canActivate: () => true })
    .compile();
  const app: INestApplication = moduleRef.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  await app.init();
  return { app, ...w };
}

describe('an owner cannot get a paid plan without paying', () => {
  for (const [name, initial] of STATES) {
    describe(`starting from ${name}`, () => {
      it.each(OWNER_CALLS)('%s %s %j', async (method, path, body) => {
        const { app, state } = await start(initial);
        try {
          await request(app.getHttpServer())[method](path).send(body);
        } finally {
          await app.close();
        }
        const before = initial;
        const after = state.sub;

        if (!before) {
          // The one-time trial is free by design; nothing else may appear.
          expect(after).toBeNull();
          return;
        }
        expect(after?.planId).toBe(before.planId);
        expect(after?.currentPeriodEnd).toEqual(before.currentPeriodEnd);
        if (before.status !== 'ACTIVE') {
          expect(after?.status).toBe(before.status);
        }
        const meta = after?.metadata as Record<string, unknown>;
        expect(meta.customFeatures).toBeUndefined();
        expect(meta.customLimits).toBeUndefined();
      });
    });
  }

  it('starts the free trial once, for the length the plan sets', async () => {
    const { app, state } = await start(null);
    const path = '/billing/subscriptions/trial';
    const res = await request(app.getHttpServer())
      .post(path)
      .send({ planId: 'trial' });
    expect(res.status).toBe(201);
    expect(state.sub?.status).toBe('TRIAL');
    const end = state.sub?.currentPeriodEnd as Date;
    expect(Math.round((end.getTime() - Date.now()) / DAY)).toBe(14);

    const again = await request(app.getHttpServer())
      .post(path)
      .send({ planId: 'trial' });
    expect(again.status).toBe(400);
    await app.close();
  });
});
