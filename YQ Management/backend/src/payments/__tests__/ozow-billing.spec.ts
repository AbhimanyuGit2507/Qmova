import { computeOzowNotificationHash } from '../providers/ozow-hash.util';

const KEY = 'ozow-private-key';

function build(status = 'PENDING') {
  process.env.OZOW_PRIVATE_KEY = KEY;
  process.env.OZOW_SITE_CODE = 'SITE';
  // Read when the class is created, so load it after setting the key.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PaymentsService } = require('../payments.service');
  const tx = {
    id: 'tx1',
    transactionRef: 'TXN-1',
    tenantId: 't1',
    planId: 'growth',
    billingInterval: 'monthly',
    amount: 149900,
    currency: 'ZAR',
    status,
  };
  const plan = {
    id: 'growth',
    name: 'Growth',
    type: 'GROWTH',
    active: true,
    price: 149900,
    annualPrice: 0,
    currency: 'ZAR',
  };
  const prisma: any = {
    transaction: {
      findUnique: jest.fn().mockResolvedValue(tx),
      create: jest.fn(({ data }: any) => Promise.resolve(data)),
      updateMany: jest.fn(({ where, data }: any) => {
        const wanted = where.status;
        const match =
          typeof wanted === 'string'
            ? tx.status === wanted
            : tx.status !== wanted.not;
        if (match) tx.status = data.status;
        return Promise.resolve({ count: match ? 1 : 0 });
      }),
    },
    subscription: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockResolvedValue({}),
    },
    providerCancellation: { createMany: jest.fn() },
    plan: { findUnique: jest.fn().mockResolvedValue(plan) },
    planPrice: { findUnique: jest.fn().mockResolvedValue(null) },
  };
  prisma.$transaction = jest.fn((fn: any) => fn(prisma));
  const svc = new PaymentsService(prisma, {}, {}, {});
  const notify = (over = {}) => {
    const body: Record<string, string> = {
      SiteCode: 'SITE',
      TransactionReference: 'TXN-1',
      Amount: '1499.00',
      Status: 'Complete',
      CurrencyCode: 'ZAR',
      ...over,
    };
    body.HashCheck = computeOzowNotificationHash(body, KEY);
    return svc.handleWebhook(body, {});
  };
  return { svc, prisma, tx, plan, notify };
}

describe('Ozow notifications', () => {
  it('activates a plan once', async () => {
    const w = build();
    await w.notify();
    await w.notify();
    expect(w.prisma.subscription.upsert).toHaveBeenCalledTimes(1);
    expect(w.tx.status).toBe('COMPLETE');
  });

  it.each(['EXPIRED', 'CANCELLED', 'FAILED'])(
    'still honours money that arrives after the payment was %s',
    async (status) => {
      const w = build(status);
      await w.notify();
      expect(w.prisma.subscription.upsert).toHaveBeenCalledTimes(1);
    },
  );

  it('rejects a forged or changed notification', async () => {
    const w = build();
    await expect(
      w.svc.handleWebhook(
        { TransactionReference: 'TXN-1', Status: 'Complete', HashCheck: 'x' },
        {},
      ),
    ).rejects.toThrow('Invalid HashCheck');
    await expect(w.notify({ Amount: '1.00' })).rejects.toThrow(
      'Amount mismatch',
    );
    expect(w.prisma.subscription.upsert).not.toHaveBeenCalled();
  });

  it('keeps waiting while Ozow is still checking the payment', async () => {
    const w = build();
    await w.notify({ Status: 'PendingInvestigation' });
    expect(w.tx.status).toBe('PENDING');
  });
});

describe('payment links', () => {
  it.each([
    ['a trial plan', { type: 'TRIAL' }, 'monthly'],
    ['a retired plan', { active: false }, 'monthly'],
    ['a free plan', { price: 0 }, 'monthly'],
    ['an unknown interval', {}, 'daily'],
  ])('are refused for %s', async (_n, over, interval) => {
    const w = build();
    Object.assign(w.plan, over);
    await expect(
      w.svc.generatePaymentLink('t1', 'growth', interval, 'OZOW'),
    ).rejects.toThrow();
    expect(w.prisma.transaction.create).not.toHaveBeenCalled();
  });

  it('are refused for a plan that already renews by card', async () => {
    const w = build();
    w.prisma.subscription.findUnique.mockResolvedValue({
      status: 'ACTIVE',
      planId: 'growth',
      billingInterval: 'monthly',
      cancelAtPeriodEnd: false,
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
      metadata: { stripeSubscriptionId: 'sub_1' },
    });
    await expect(
      w.svc.generatePaymentLink('t1', 'growth', 'monthly', 'OZOW'),
    ).rejects.toThrow('renews automatically');
  });
});
