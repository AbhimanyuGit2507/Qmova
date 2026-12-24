import { StripeSubscriptionService } from '../stripe-subscription.service';

const END = 1_900_000_000;

function build(sub: Record<string, any> | null = null, txOver = {}) {
  const tx = {
    transactionRef: 'STRIPE-1',
    tenantId: 't1',
    amount: 9900,
    currency: 'USD',
    status: 'PENDING',
    ...txOver,
  };
  const refs = new Set<string>();
  const prisma: any = {
    transaction: {
      findUnique: jest.fn().mockResolvedValue(tx),
      updateMany: jest.fn(() => {
        const count = tx.status === 'COMPLETE' ? 0 : 1;
        tx.status = 'COMPLETE';
        return Promise.resolve({ count });
      }),
      createMany: jest.fn(({ data }: any) => {
        const fresh = !refs.has(data[0].transactionRef);
        refs.add(data[0].transactionRef);
        return Promise.resolve({ count: fresh ? 1 : 0 });
      }),
    },
    subscription: {
      findUnique: jest.fn().mockResolvedValue(sub),
      findUniqueOrThrow: jest.fn().mockResolvedValue(sub),
      findFirst: jest.fn(({ where }: any) =>
        Promise.resolve(
          sub?.metadata.stripeSubscriptionId === where.metadata.equals
            ? sub
            : null,
        ),
      ),
      upsert: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    providerCancellation: { createMany: jest.fn().mockResolvedValue({}) },
    plan: { findUnique: jest.fn().mockResolvedValue({ name: 'Growth' }) },
    tenant: { findUnique: jest.fn().mockResolvedValue(null) },
    processedWebhook: {
      create: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({}),
    },
  };
  prisma.$transaction = jest.fn((fn: any) => fn(prisma));
  const svc = new StripeSubscriptionService(prisma, {} as any);
  const api = {
    subscriptions: {
      retrieve: jest.fn().mockResolvedValue({
        status: 'active',
        current_period_start: END - 2_592_000,
        current_period_end: END,
        items: { data: [{ id: 'si_1', price: { id: 'price_old' } }] },
      }),
      update: jest.fn().mockResolvedValue({ status: 'active' }),
      cancel: jest.fn().mockResolvedValue({}),
    },
    prices: { create: jest.fn().mockResolvedValue({ id: 'price_new' }) },
  };
  (svc as any).stripe = api;
  let n = 0;
  const send = (type: string, object: object) =>
    svc.handleWebhook(
      JSON.stringify({ id: `evt_${++n}`, type, data: { object } }),
      '',
    );
  return { svc, prisma, api, send };
}

const session = (over = {}) => ({
  id: 'cs_1',
  mode: 'subscription',
  payment_status: 'paid',
  amount_total: 9900,
  currency: 'usd',
  subscription: 'sub_1',
  customer: 'cus_1',
  metadata: {
    tenantId: 't1',
    planId: 'growth',
    billingInterval: 'monthly',
    transactionRef: 'STRIPE-1',
  },
  ...over,
});

const active = (over = {}) => ({
  id: 's1',
  tenantId: 't1',
  planId: 'growth',
  status: 'ACTIVE',
  billingInterval: 'monthly',
  cancelAtPeriodEnd: false,
  currentPeriodStart: new Date(),
  currentPeriodEnd: new Date(),
  metadata: { provider: 'STRIPE', stripeSubscriptionId: 'sub_1' },
  ...over,
});

describe('Stripe checkout webhook', () => {
  it("activates once, for Stripe's own period", async () => {
    const w = build();
    await w.send('checkout.session.completed', session());
    await w.send('checkout.session.completed', session());
    expect(w.prisma.subscription.upsert).toHaveBeenCalledTimes(1);
    expect(w.prisma.subscription.upsert.mock.calls[0][0].create).toMatchObject({
      status: 'ACTIVE',
      planId: 'growth',
      currentPeriodEnd: new Date(END * 1000),
    });
  });

  it('waits when the money has not arrived, then activates', async () => {
    const w = build();
    await w.send(
      'checkout.session.completed',
      session({ payment_status: 'unpaid' }),
    );
    expect(w.prisma.subscription.upsert).not.toHaveBeenCalled();
    await w.send('checkout.session.async_payment_succeeded', session());
    expect(w.prisma.subscription.upsert).toHaveBeenCalledTimes(1);
  });

  it.each([{ amount_total: 1 }, { currency: 'inr' }])(
    'refuses a different amount or currency %j',
    async (over) => {
      const w = build();
      await expect(
        w.send('checkout.session.completed', session(over)),
      ).rejects.toThrow('Amount mismatch');
      expect(w.prisma.subscription.upsert).not.toHaveBeenCalled();
    },
  );

  it("ignores another workspace's payment reference", async () => {
    const w = build(null, { tenantId: 'other' });
    await w.send('checkout.session.completed', session());
    expect(w.prisma.subscription.upsert).not.toHaveBeenCalled();
  });
});

describe('Stripe renewals', () => {
  const invoice = (over = {}) => ({
    id: 'in_1',
    subscription: 'sub_1',
    billing_reason: 'subscription_cycle',
    amount_paid: 9900,
    currency: 'usd',
    ...over,
  });

  it('records each invoice once', async () => {
    const w = build(active());
    await w.send('invoice.payment_succeeded', invoice());
    await w.send('invoice.payment_succeeded', invoice());
    expect(w.prisma.subscription.upsert).toHaveBeenCalledTimes(1);
  });

  it('leaves the first invoice to the checkout', async () => {
    const w = build(active());
    await w.send(
      'invoice.payment_succeeded',
      invoice({ billing_reason: 'subscription_create' }),
    );
    expect(w.prisma.transaction.createMany).not.toHaveBeenCalled();
  });

  it('does not let a replaced subscription touch the current plan', async () => {
    const w = build(active());
    await w.send(
      'invoice.payment_succeeded',
      invoice({ subscription: 'sub_old', customer: 'cus_1' }),
    );
    await w.send('customer.subscription.deleted', { id: 'sub_old' });
    expect(w.prisma.subscription.upsert).not.toHaveBeenCalled();
    expect(w.prisma.subscription.updateMany).not.toHaveBeenCalled();
  });

  it('ends access on a failed payment, unless it was paid since', async () => {
    const { prisma, api, send } = build(active());
    const invoice = { id: 'in_1', subscription: 'sub_1' };
    await send('invoice.payment_failed', invoice);
    expect(prisma.subscription.updateMany).not.toHaveBeenCalled();
    api.subscriptions.retrieve.mockResolvedValue({ status: 'past_due' });
    await send('invoice.payment_failed', invoice);
    expect(prisma.subscription.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'PAST_DUE' } }),
    );
  });

  it('stops a card that is still charged after the plan ended', async () => {
    const w = build(active({ status: 'CANCELLED' }));
    await w.send('invoice.payment_succeeded', invoice());
    expect(w.prisma.subscription.upsert).not.toHaveBeenCalled();
    expect(w.prisma.providerCancellation.createMany).toHaveBeenCalled();
  });

  it('follows a cancellation made in Stripe itself', async () => {
    const w = build(active());
    await w.send('customer.subscription.updated', {
      id: 'sub_1',
      cancel_at_period_end: true,
    });
    expect(
      w.prisma.subscription.update.mock.calls[0][0].data.cancelAtPeriodEnd,
    ).toBe(true);
  });
});

describe('changing a Stripe subscription', () => {
  it('changes the price from the next invoice, charging nothing now', async () => {
    const w = build();
    const out = await w.svc.changePriceAtRenewal(
      'sub_1',
      { name: 'Basic' },
      'monthly',
      'USD',
      4900,
    );
    expect(w.api.prices.create).toHaveBeenCalledWith(
      expect.objectContaining({ unit_amount: 4900, currency: 'usd' }),
    );
    expect(w.api.subscriptions.update).toHaveBeenCalledWith('sub_1', {
      items: [{ id: 'si_1', price: 'price_new' }],
      proration_behavior: 'none',
    });
    expect(out).toEqual({
      effectiveAt: new Date(END * 1000),
      previousPriceId: 'price_old',
    });
  });

  it('treats an already cancelled subscription as cancelled, other errors as failures', async () => {
    const w = build();
    w.api.subscriptions.cancel.mockRejectedValue(new Error('boom'));
    await expect(w.svc.cancelNow('sub_1')).rejects.toThrow('boom');
    w.api.subscriptions.retrieve.mockResolvedValue({ status: 'canceled' });
    await expect(w.svc.cancelNow('sub_1')).resolves.toBeUndefined();
  });

  it('refuses checkout in production without a Stripe key', async () => {
    const w = build();
    (w.svc as any).stripe = undefined;
    w.prisma.tenant.findUnique.mockResolvedValue({ id: 't1', users: [] });
    const env = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(
        w.svc.createSubscriptionSession('t1', 'growth'),
      ).rejects.toThrow('not available');
    } finally {
      process.env.NODE_ENV = env;
    }
  });
});
