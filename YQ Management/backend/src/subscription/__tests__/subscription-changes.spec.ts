import { SubscriptionCron } from '../subscription.cron';
import { SubscriptionProviderGateway } from '../subscription-provider.gateway';
import { SubscriptionService } from '../subscription.service';
import {
  activatePaidSubscription,
  applyDuePlanChange,
} from '../subscription-lifecycle';
import { graceEndsAt, retryWindowDays } from '../../payments/dunning';

const DAY = 86_400_000;
const plans: Record<string, any> = {
  basic: { id: 'basic', name: 'Basic', type: 'BASIC', price: 100 },
  growth: { id: 'growth', name: 'Growth', type: 'GROWTH', price: 200 },
  plus: { id: 'plus', name: 'Plus', type: 'PLUS', price: 400 },
};
for (const p of Object.values(plans)) {
  Object.assign(p, {
    active: true,
    currency: 'ZAR',
    annualPrice: 0,
    features: {},
    limits: {},
  });
}

function build(over: Record<string, any> = {}) {
  let sub: any = {
    id: 's1',
    tenantId: 't1',
    planId: 'growth',
    status: 'ACTIVE',
    billingInterval: 'monthly',
    currentPeriodStart: new Date(Date.now() - 20 * DAY),
    currentPeriodEnd: new Date(Date.now() + 10 * DAY),
    cancelAtPeriodEnd: false,
    metadata: { provider: 'STRIPE', stripeSubscriptionId: 'sub_x' },
    ...over,
  };
  const queued: any[] = [];
  const read = () => (sub ? { ...sub, plan: plans[sub.planId] } : null);
  const write = ({ data }: any) => {
    sub = { ...sub, ...data };
    return Promise.resolve(read());
  };
  const prisma: any = {
    subscription: {
      findUnique: jest.fn(() => Promise.resolve(read())),
      update: jest.fn(write),
      updateMany: jest.fn(async (a: any) => {
        await write(a);
        return { count: 1 };
      }),
      upsert: jest.fn(({ update, create }: any) =>
        write({ data: sub ? update : create }),
      ),
    },
    providerCancellation: {
      createMany: jest.fn(({ data }: any) => {
        queued.push(...data);
        return Promise.resolve({ count: data.length });
      }),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({}),
    },
    plan: {
      findUnique: jest.fn(({ where }: any) =>
        Promise.resolve(plans[where.id] ?? null),
      ),
    },
    planPrice: { findUnique: jest.fn().mockResolvedValue(null) },
    transaction: { findFirst: jest.fn().mockResolvedValue(null) },
    visit: { count: jest.fn().mockResolvedValue(0) },
    location: { findFirst: jest.fn().mockResolvedValue(null) },
    user: { findFirst: jest.fn().mockResolvedValue({ email: 'o@x.co' }) },
  };
  const email: any = {
    sendSubscriptionCancelledEmail: jest.fn().mockResolvedValue(undefined),
  };
  const stripe: any = {
    cancelAtPeriodEnd: jest.fn().mockResolvedValue(undefined),
    cancelNow: jest.fn().mockResolvedValue(undefined),
    undoCancelAtPeriodEnd: jest.fn().mockResolvedValue(undefined),
    changePriceAtRenewal: jest
      .fn()
      .mockResolvedValue({ previousPriceId: 'price_old' }),
    restorePrice: jest.fn().mockResolvedValue(undefined),
  };
  const razorpay: any = {
    cancelSubscription: jest.fn().mockResolvedValue(undefined),
  };
  const gateway = new SubscriptionProviderGateway(prisma, stripe, razorpay);
  const service = new SubscriptionService(prisma, email, gateway);
  return {
    prisma,
    email,
    stripe,
    razorpay,
    gateway,
    service,
    queued,
    current: () => sub,
  };
}

describe('Stripe hears about every change before we say it is done', () => {
  it('cancels at period end', async () => {
    const w = build();
    await w.service.cancelSubscription('t1', { reason: 'too dear' });
    expect(w.stripe.cancelAtPeriodEnd).toHaveBeenCalledWith('sub_x');
    expect(w.current()).toMatchObject({
      status: 'ACTIVE',
      cancelAtPeriodEnd: true,
    });
    expect(w.email.sendSubscriptionCancelledEmail).toHaveBeenCalled();
  });

  it('cancels at once', async () => {
    const w = build();
    await w.service.cancelSubscription('t1', { immediate: true });
    expect(w.stripe.cancelNow).toHaveBeenCalledWith('sub_x');
    expect(w.current().status).toBe('CANCELLED');
  });

  it.each([{ immediate: true }, {}])(
    'saves nothing and sends no email when Stripe refuses %j',
    async (dto) => {
      const w = build();
      w.stripe.cancelNow.mockRejectedValue(new Error('stripe down'));
      w.stripe.cancelAtPeriodEnd.mockRejectedValue(new Error('stripe down'));
      const before = w.current();
      await expect(w.service.cancelSubscription('t1', dto)).rejects.toThrow(
        'stripe down',
      );
      expect(w.current()).toEqual(before);
      expect(w.email.sendSubscriptionCancelledEmail).not.toHaveBeenCalled();
    },
  );

  it('resumes a pending cancellation without moving the period', async () => {
    const w = build({ cancelAtPeriodEnd: true, cancellationDate: new Date() });
    const end = w.current().currentPeriodEnd;
    await w.service.resumeSubscription('t1');
    expect(w.stripe.undoCancelAtPeriodEnd).toHaveBeenCalledWith('sub_x');
    expect(w.current()).toMatchObject({
      cancelAtPeriodEnd: false,
      cancellationDate: null,
      currentPeriodEnd: end,
    });
  });

  it('stays cancelled when Stripe refuses to resume', async () => {
    const w = build({ cancelAtPeriodEnd: true });
    w.stripe.undoCancelAtPeriodEnd.mockRejectedValue(new Error('no'));
    await expect(w.service.resumeSubscription('t1')).rejects.toThrow('no');
    expect(w.current().cancelAtPeriodEnd).toBe(true);
  });
});

describe('downgrade', () => {
  it('books the cheaper plan for the end of the paid period', async () => {
    const w = build();
    const end = w.current().currentPeriodEnd;
    await w.service.downgradeSubscription('t1', { planId: 'basic' });
    expect(w.stripe.changePriceAtRenewal).toHaveBeenCalledWith(
      'sub_x',
      expect.objectContaining({ id: 'basic' }),
      'monthly',
      'ZAR',
      100,
    );
    expect(w.current()).toMatchObject({
      planId: 'growth',
      currentPeriodEnd: end,
      metadata: {
        scheduledPlanChange: {
          planId: 'basic',
          fromPlanId: 'growth',
          effectiveAt: end.toISOString(),
          previousPriceId: 'price_old',
        },
      },
    });

    expect(
      await applyDuePlanChange(w.prisma, w.current(), new Date()),
    ).toBeNull();
    expect(w.current().planId).toBe('growth');

    const later = new Date(end.getTime() + 1000);
    await applyDuePlanChange(w.prisma, w.current(), later);
    expect(w.current()).toMatchObject({
      planId: 'basic',
      currentPeriodEnd: end,
    });
    expect(w.current().metadata.scheduledPlanChange).toBeUndefined();
  });

  it.each(['growth', 'plus', 'missing'])(
    'refuses %s, which is not cheaper',
    async (planId) => {
      const w = build();
      await expect(
        w.service.downgradeSubscription('t1', { planId }),
      ).rejects.toThrow();
      expect(w.stripe.changePriceAtRenewal).not.toHaveBeenCalled();
    },
  );

  it('books nothing when Stripe refuses the new price', async () => {
    const w = build();
    w.stripe.changePriceAtRenewal.mockRejectedValue(new Error('no'));
    await expect(
      w.service.downgradeSubscription('t1', { planId: 'basic' }),
    ).rejects.toThrow('no');
    expect(w.current().metadata.scheduledPlanChange).toBeUndefined();
  });

  it('can be undone, putting the old price back', async () => {
    const w = build();
    await w.service.downgradeSubscription('t1', { planId: 'basic' });
    await w.service.keepCurrentPlan('t1');
    expect(w.stripe.restorePrice).toHaveBeenCalledWith('sub_x', 'price_old');
    expect(w.current().metadata.scheduledPlanChange).toBeUndefined();
  });
});

describe('a verified payment', () => {
  const now = new Date();

  it('stops the card subscription it replaces', async () => {
    const w = build();
    await activatePaidSubscription(w.prisma, {
      tenantId: 't1',
      planId: 'plus',
      billingInterval: 'monthly',
      provider: 'STRIPE',
      kind: 'purchase',
      metadata: { stripeSubscriptionId: 'sub_new' },
      now,
    });
    expect(w.queued).toEqual([
      expect.objectContaining({
        provider: 'STRIPE',
        providerSubscriptionId: 'sub_x',
      }),
    ]);
    expect(w.current().metadata.stripeSubscriptionId).toBe('sub_new');
  });

  it('does not stop the subscription that is renewing', async () => {
    const w = build();
    await activatePaidSubscription(w.prisma, {
      tenantId: 't1',
      planId: 'growth',
      billingInterval: 'monthly',
      provider: 'STRIPE',
      kind: 'renewal',
      metadata: { stripeSubscriptionId: 'sub_x' },
      now,
    });
    expect(w.queued).toEqual([]);
  });

  it('clears a pending cancellation and turns off Paystack renewals for Ozow', async () => {
    const w = build({
      cancelAtPeriodEnd: true,
      metadata: {
        provider: 'PAYSTACK',
        recurring: true,
        paystack: { authorizationCode: 'AUTH' },
      },
    });
    await activatePaidSubscription(w.prisma, {
      tenantId: 't1',
      planId: 'plus',
      billingInterval: 'monthly',
      provider: 'OZOW',
      kind: 'purchase',
      now,
    });
    expect(w.current().cancelAtPeriodEnd).toBe(false);
    expect(w.current().metadata).toMatchObject({
      provider: 'OZOW',
      recurring: false,
    });
    expect(w.current().metadata.paystack).toBeUndefined();
  });

  it('adds an early one-off renewal to the time already paid for', async () => {
    const w = build({ metadata: { provider: 'OZOW' } });
    const end = w.current().currentPeriodEnd.getTime();
    const pay = (planId: string) =>
      activatePaidSubscription(w.prisma, {
        tenantId: 't1',
        planId,
        billingInterval: 'monthly',
        provider: 'OZOW',
        kind: 'purchase',
        stackOnCurrentPeriod: true,
        now,
      });
    await pay('growth');
    expect(w.current().currentPeriodEnd.getTime()).toBe(end + 30 * DAY);
    await pay('plus');
    expect(w.current().currentPeriodEnd.getTime()).toBe(
      now.getTime() + 30 * DAY,
    );
  });
});

describe('replaced card subscriptions', () => {
  it('stay on the list until the provider confirms', async () => {
    const w = build();
    w.prisma.providerCancellation.findMany.mockResolvedValue([
      { id: 'a', provider: 'STRIPE', providerSubscriptionId: 'x', attempts: 0 },
      {
        id: 'b',
        provider: 'RAZORPAY',
        providerSubscriptionId: 'y',
        attempts: 2,
      },
    ]);
    w.razorpay.cancelSubscription.mockRejectedValue(new Error('timeout'));
    expect(await w.gateway.stopReplaced()).toEqual({ stopped: 1, failed: 1 });
    const updates = w.prisma.providerCancellation.update.mock.calls.map(
      (c: any) => c[0],
    );
    expect(updates[0].data.completedAt).toBeInstanceOf(Date);
    expect(updates[1].data.completedAt).toBeUndefined();
    expect(updates[1].data.lastError).toBe('timeout');
  });
});

describe('retries and cancellation agree', () => {
  const config = { maxAttempts: 4, retryDelaysDays: [1, 3, 5] };
  const dueAt = new Date('2026-03-01T00:00:00Z');
  const after = (days: number) => new Date(dueAt.getTime() + days * DAY);

  it('the last retry is on day 9, so a card has until day 10', () => {
    expect(retryWindowDays(config)).toBe(9);
    expect(graceEndsAt({ dueAt, renewsAutomatically: true }, config)).toEqual(
      after(10),
    );
  });

  it('waits a day past any retry still to come', () => {
    expect(
      graceEndsAt(
        { dueAt, renewsAutomatically: true, nextAttemptAt: after(12) },
        config,
      ),
    ).toEqual(after(13));
  });

  it('gives workspaces without a card 3 days', () => {
    expect(graceEndsAt({ dueAt, renewsAutomatically: false }, config)).toEqual(
      after(3),
    );
  });

  async function cancelledAfter(days: number, metadata: object) {
    const cancelSubscription = jest.fn().mockResolvedValue({});
    const prisma: any = {
      subscription: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            {
              id: 's',
              tenantId: 't1',
              nextBillingDate: new Date(Date.now() - days * DAY),
              metadata,
            },
          ]),
      },
      user: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const none: any = {};
    await new SubscriptionCron(
      prisma,
      { cancelSubscription } as any,
      none,
      none,
    ).cancelExpiredSubscriptions();
    return cancelSubscription.mock.calls.length === 1;
  }

  it.each([
    [
      'a stored card on day 4',
      4,
      { provider: 'PAYSTACK', recurring: true },
      false,
    ],
    [
      'a stored card on day 9.5',
      9.5,
      { provider: 'PAYSTACK', recurring: true },
      false,
    ],
    [
      'a stored card on day 11',
      11,
      { provider: 'PAYSTACK', recurring: true },
      true,
    ],
    ['Stripe on day 4', 4, { stripeSubscriptionId: 'x' }, false],
    ['a manual payer on day 2', 2, { provider: 'OZOW' }, false],
    ['a manual payer on day 4', 4, { provider: 'OZOW' }, true],
  ])('the job that ends plans: %s', async (_name, days, meta, ended) => {
    expect(await cancelledAfter(days, meta)).toBe(ended);
  });
});
