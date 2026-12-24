import * as crypto from 'crypto';
import { PaystackBillingService } from '../paystack-billing.service';

const cfg = { maxAttempts: 3, retryDelaysDays: [1, 2] };
const now = new Date('2026-03-01T10:00:00Z');
const DUE = new Date('2026-03-01T00:00:00Z');

function sub(metaExtra: Record<string, any> = {}, over: any = {}) {
  return {
    id: 's1',
    tenantId: 't1',
    planId: 'p1',
    status: 'ACTIVE',
    billingInterval: 'monthly',
    cancelAtPeriodEnd: false,
    currentPeriodEnd: DUE,
    nextBillingDate: DUE,
    ...over,
    metadata: {
      provider: 'PAYSTACK',
      currency: 'ZAR',
      recurring: true,
      paystack: { authorizationCode: 'AUTH_x', email: 'a@b.co' },
      ...metaExtra,
    },
  };
}

function build(subs: any[]) {
  const txs = new Map<string, any>();
  const prisma: any = {
    subscription: {
      findMany: jest.fn().mockResolvedValue(subs),
      findUnique: jest.fn().mockResolvedValue(subs[0] ?? null),
      update: jest.fn().mockResolvedValue({}),
      upsert: jest.fn().mockResolvedValue({}),
    },
    plan: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'p1',
        name: 'Growth',
        price: 49900,
        currency: 'ZAR',
        annualPrice: 0,
      }),
    },
    planPrice: { findUnique: jest.fn().mockResolvedValue(null) },
    transaction: {
      create: jest.fn().mockImplementation(({ data }: any) => {
        if (txs.has(data.transactionRef)) {
          return Promise.reject(
            Object.assign(new Error('dup'), { code: 'P2002' }),
          );
        }
        txs.set(data.transactionRef, { id: data.transactionRef, ...data });
        return Promise.resolve({});
      }),
      findUnique: jest
        .fn()
        .mockImplementation(({ where }: any) =>
          Promise.resolve(txs.get(where.transactionRef) ?? null),
        ),
      update: jest.fn().mockImplementation(({ where, data }: any) => {
        const t = [...txs.values()].find((x) => x.id === where.id);
        Object.assign(t, data);
        return Promise.resolve(t);
      }),
      updateMany: jest.fn().mockImplementation(({ where, data }: any) => {
        const t = txs.get(where.transactionRef);
        if (t) Object.assign(t, data);
        return Promise.resolve({ count: t ? 1 : 0 });
      }),
    },
    processedWebhook: {
      create: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn(),
    },
  };
  prisma.$transaction = jest.fn((fn: (db: any) => unknown) => fn(prisma));
  const http = { request: jest.fn() };
  const svc = new PaystackBillingService(prisma, http);
  return { svc, prisma, http, txs };
}

beforeEach(() => {
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_12345';
});
afterEach(() => {
  delete process.env.PAYSTACK_SECRET_KEY;
});

describe('PaystackBillingService renewals', () => {
  it('charges the stored authorization and extends the period on success', async () => {
    const { svc, prisma, http } = build([sub()]);
    http.request.mockImplementation(async (r: any) => ({
      status: 200,
      json: {
        status: true,
        data: {
          id: 77,
          status: 'success',
          reference: r.body.reference,
          amount: r.body.amount,
          currency: 'ZAR',
        },
      },
    }));
    const out = await svc.runDueRenewals(now, cfg);
    expect(out).toMatchObject({ due: 1, renewed: 1 });
    const req = http.request.mock.calls[0][0];
    expect(req.url).toContain('/transaction/charge_authorization');
    expect(req.body).toMatchObject({
      authorization_code: 'AUTH_x',
      amount: 49900,
      currency: 'ZAR',
    });
    expect(req.body.reference).toMatch(/^qmova_renew_s1_/);
    const up = prisma.subscription.upsert.mock.calls[0][0].update;
    expect(up.status).toBe('ACTIVE');
    expect(up.currentPeriodEnd.getTime()).toBe(now.getTime() + 30 * 86400000);
  });

  it('moves to PAST_DUE and schedules a retry on failure', async () => {
    const { svc, prisma, http } = build([sub()]);
    http.request.mockResolvedValue({
      status: 200,
      json: {
        status: true,
        data: { status: 'failed', gateway_response: 'Insufficient funds' },
      },
    });
    const out = await svc.runDueRenewals(now, cfg);
    expect(out).toMatchObject({ retryScheduled: 1 });
    const data = prisma.subscription.update.mock.calls[0][0].data;
    expect(data.status).toBe('PAST_DUE');
    expect(data.metadata.dunning).toMatchObject({
      attempt: 1,
      lastFailureReason: 'Insufficient funds',
    });
    expect(data.metadata.dunning.nextAttemptAt).toBe(
      '2026-03-02T10:00:00.000Z',
    );
  });

  it('skips subscriptions waiting for their retry slot', async () => {
    const waiting = sub({
      dunning: { attempt: 1, nextAttemptAt: '2026-03-02T10:00:00.000Z' },
    });
    const { svc, http } = build([waiting]);
    const out = await svc.runDueRenewals(now, cfg);
    expect(out.due).toBe(0);
    expect(http.request).not.toHaveBeenCalled();
  });

  it('suspends (EXPIRED) after the last allowed attempt fails', async () => {
    const last = sub(
      { dunning: { attempt: 2, nextAttemptAt: '2026-03-01T00:00:00.000Z' } },
      { status: 'PAST_DUE' },
    );
    const { svc, prisma, http } = build([last]);
    http.request.mockResolvedValue({
      status: 200,
      json: { status: true, data: { status: 'failed' } },
    });
    const out = await svc.runDueRenewals(now, cfg);
    expect(out).toMatchObject({ suspended: 1 });
    const data = prisma.subscription.update.mock.calls[0][0].data;
    expect(data.status).toBe('EXPIRED');
    expect(data.metadata.suspendedAt).toBeDefined();
  });

  it('counts a missing card as a failed attempt without calling Paystack', async () => {
    const { svc, http } = build([sub({ paystack: undefined })]);
    const out = await svc.runDueRenewals(now, cfg);
    expect(out.retryScheduled).toBe(1);
    expect(http.request).not.toHaveBeenCalled();
  });

  it('cancels at period end instead of charging', async () => {
    const { svc, prisma, http } = build([sub({}, { cancelAtPeriodEnd: true })]);
    const out = await svc.runDueRenewals(now, cfg);
    expect(out.cancelled).toBe(1);
    expect(http.request).not.toHaveBeenCalled();
    expect(prisma.subscription.update.mock.calls[0][0].data.status).toBe(
      'CANCELLED',
    );
  });

  it('never charges twice for the same attempt reference', async () => {
    const { svc, http, txs } = build([sub()]);
    http.request.mockResolvedValue({
      status: 200,
      json: { status: true, data: { status: 'abandoned' } },
    });
    const ref = `qmova_renew_s1_${DUE.getTime()}_1`;
    txs.set(ref, { id: ref, transactionRef: ref, status: 'PENDING' });
    const out = await svc.runDueRenewals(now, cfg);
    expect(out.retryScheduled).toBe(1);
    expect(
      http.request.mock.calls.every(
        (c: any) => !c[0].url.includes('charge_authorization'),
      ),
    ).toBe(true);
  });
});

describe('a renewal whose outcome is not known', () => {
  const ref = `qmova_renew_s1_${DUE.getTime()}_1`;
  const unpaid = { id: ref, transactionRef: ref, status: 'PENDING' };

  it.each([
    ['no answer', () => Promise.reject(new Error('socket hang up'))],
    ['a server error', () => Promise.resolve({ status: 502, json: null })],
    [
      'still pending',
      () =>
        Promise.resolve({
          status: 200,
          json: { status: true, data: { status: 'pending' } },
        }),
    ],
  ])('%s is not a failed attempt', async (_name, answer) => {
    const { svc, prisma, http, txs } = build([sub()]);
    http.request.mockImplementation(answer);
    expect(await svc.runDueRenewals(now, cfg)).toMatchObject({ pending: 1 });
    const { data } = prisma.subscription.update.mock.calls[0][0];
    expect(data.status).toBeUndefined();
    expect(data.metadata.dunning.attempt).toBe(0);
    expect(txs.get(ref).status).toBe('PENDING');
  });

  it('is asked about again and never charged a second time', async () => {
    const { svc, http, txs } = build([sub()]);
    txs.set(ref, { ...unpaid });
    http.request.mockResolvedValue({
      status: 200,
      json: { status: true, data: { status: 'pending' } },
    });
    expect(await svc.runDueRenewals(now, cfg)).toMatchObject({ pending: 1 });
    expect(http.request).toHaveBeenCalledTimes(1);
    expect(http.request.mock.calls[0][0].url).toContain('/verify/');
  });

  it('is charged when Paystack never received it', async () => {
    const { svc, http, txs } = build([sub()]);
    txs.set(ref, { ...unpaid });
    http.request
      .mockResolvedValueOnce({
        status: 404,
        json: { status: false, message: 'Transaction reference not found' },
      })
      .mockResolvedValueOnce({
        status: 200,
        json: { status: true, data: { status: 'failed' } },
      });
    expect(await svc.runDueRenewals(now, cfg)).toMatchObject({
      retryScheduled: 1,
    });
    expect(http.request.mock.calls[1][0].body.reference).toBe(ref);
  });
});

describe('PaystackBillingService webhook', () => {
  const sign = (b: string) =>
    crypto.createHmac('sha512', 'sk_test_12345').update(b).digest('hex');

  it('rejects an invalid signature', async () => {
    const { svc } = build([]);
    await expect(svc.handleWebhook('{}', 'nope')).rejects.toThrow(/signature/);
  });

  it('activates on the initial charge, storing a reusable authorization, once', async () => {
    const { svc, prisma, txs } = build([]);
    prisma.subscription.findUnique.mockResolvedValue(null);
    txs.set('qmova_sub_1', {
      id: 'tx1',
      transactionRef: 'qmova_sub_1',
      tenantId: 't1',
      planId: 'p1',
      amount: 49900,
      currency: 'ZAR',
      billingInterval: 'monthly',
      status: 'PENDING',
    });
    const body = JSON.stringify({
      event: 'charge.success',
      data: {
        id: 5,
        reference: 'qmova_sub_1',
        amount: 49900,
        currency: 'ZAR',
        customer: { email: 'a@b.co' },
        authorization: {
          reusable: true,
          authorization_code: 'AUTH_new',
          last4: '4081',
          brand: 'visa',
        },
      },
    });
    await svc.handleWebhook(body, sign(body));
    const create = prisma.subscription.upsert.mock.calls[0][0].create;
    expect(create.status).toBe('ACTIVE');
    expect(create.metadata.paystack.authorizationCode).toBe('AUTH_new');
    expect(create.metadata.recurring).toBe(true);
    await svc.applyChargeSuccess(JSON.parse(body).data);
    expect(prisma.subscription.upsert).toHaveBeenCalledTimes(1);
  });

  it('rejects when the paid amount differs from the transaction', async () => {
    const { svc, txs } = build([]);
    txs.set('qmova_sub_2', {
      id: 'tx2',
      transactionRef: 'qmova_sub_2',
      tenantId: 't1',
      planId: 'p1',
      amount: 49900,
      currency: 'ZAR',
      status: 'PENDING',
    });
    await expect(
      svc.applyChargeSuccess({
        reference: 'qmova_sub_2',
        amount: 100,
        currency: 'ZAR',
      }),
    ).rejects.toThrow(/Amount mismatch/);
  });
});
