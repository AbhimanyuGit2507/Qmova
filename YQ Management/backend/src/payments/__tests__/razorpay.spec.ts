import * as crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { RazorpayService } from '../razorpay.service';
import {
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../providers/razorpay-signature.util';

const SECRET = 'whsec_test';
const sign = (body: string, secret = SECRET) =>
  crypto.createHmac('sha256', secret).update(body).digest('hex');

function build() {
  const claimed = new Set<string>();
  const prisma: any = {
    plan: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'p1',
        name: 'Growth',
        price: 0,
        currency: 'ZAR',
        annualPrice: 0,
      }),
    },
    tenant: {
      findUnique: jest.fn().mockResolvedValue({ id: 't1', name: 'T' }),
    },
    planPrice: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ monthlyPrice: 99900, annualPrice: 999000 }),
    },
    transaction: {
      create: jest.fn().mockResolvedValue({}),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    subscription: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    processedWebhook: {
      create: jest.fn().mockImplementation(({ data }: any) => {
        const k = `${data.provider}:${data.eventId}`;
        if (claimed.has(k)) {
          throw new Prisma.PrismaClientKnownRequestError('dup', {
            code: 'P2002',
            clientVersion: 'x',
          });
        }
        claimed.add(k);
        return Promise.resolve({});
      }),
      deleteMany: jest.fn().mockImplementation(({ where }: any) => {
        claimed.delete(`${where.provider}:${where.eventId}`);
        return Promise.resolve({});
      }),
    },
  };
  prisma.$transaction = jest.fn((fn: (db: any) => unknown) => fn(prisma));
  const http = { request: jest.fn() };
  const svc = new RazorpayService(prisma, http);
  return { svc, prisma, http };
}

describe('razorpay signatures', () => {
  it('verifies webhook HMAC-SHA256 and rejects tampering', () => {
    const body = '{"event":"order.paid"}';
    expect(verifyRazorpayWebhookSignature(body, sign(body), SECRET)).toBe(true);
    expect(verifyRazorpayWebhookSignature(body + ' ', sign(body), SECRET)).toBe(
      false,
    );
    expect(verifyRazorpayWebhookSignature(body, undefined, SECRET)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, sign(body), '')).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, 'short', SECRET)).toBe(false);
  });

  it('verifies the checkout return signature', () => {
    const sig = crypto
      .createHmac('sha256', 'ks')
      .update('order_1|pay_1')
      .digest('hex');
    expect(verifyRazorpayCheckoutSignature('order_1', 'pay_1', sig, 'ks')).toBe(
      true,
    );
    expect(verifyRazorpayCheckoutSignature('order_1', 'pay_2', sig, 'ks')).toBe(
      false,
    );
  });
});

describe('RazorpayService', () => {
  beforeEach(() => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_id';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_secret';
    process.env.RAZORPAY_WEBHOOK_SECRET = SECRET;
  });
  afterEach(() => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
  });

  it('creates an order priced from the INR price book', async () => {
    const { svc, prisma, http } = build();
    http.request.mockResolvedValue({ status: 200, json: { id: 'order_9' } });
    const out = await svc.createCheckout('t1', 'p1', 'monthly', 'INR', 'order');
    const req = http.request.mock.calls[0][0];
    expect(req.url).toBe('https://api.razorpay.com/v1/orders');
    expect(req.headers.Authorization).toBe(
      'Basic ' + Buffer.from('rzp_test_id:rzp_secret').toString('base64'),
    );
    expect(req.body).toMatchObject({ amount: 99900, currency: 'INR' });
    expect(req.body.notes).toMatchObject({ tenantId: 't1', planId: 'p1' });
    expect(out).toMatchObject({
      orderId: 'order_9',
      amount: 99900,
      recurring: false,
    });
    expect(prisma.transaction.create).toHaveBeenCalled();
  });

  it('creates a Razorpay plan then a subscription for recurring', async () => {
    const { svc, http } = build();
    http.request
      .mockResolvedValueOnce({ status: 200, json: { id: 'plan_1' } })
      .mockResolvedValueOnce({ status: 200, json: { id: 'sub_1' } });
    const out = await svc.createCheckout(
      't1',
      'p1',
      'yearly',
      'INR',
      'subscription',
    );
    expect(http.request.mock.calls[0][0].body.period).toBe('yearly');
    expect(http.request.mock.calls[0][0].body.item.amount).toBe(999000);
    expect(http.request.mock.calls[1][0].body.plan_id).toBe('plan_1');
    expect(out).toMatchObject({ subscriptionId: 'sub_1', recurring: true });
  });

  it('surfaces provider errors', async () => {
    const { svc, http } = build();
    http.request.mockResolvedValue({
      status: 400,
      json: { error: { description: 'bad' } },
    });
    await expect(
      svc.createCheckout('t1', 'p1', 'monthly', 'INR', 'order'),
    ).rejects.toThrow(/bad/);
  });

  it('fails when there is no INR price', async () => {
    const { svc, prisma } = build();
    prisma.planPrice.findUnique.mockResolvedValue(null);
    await expect(
      svc.createCheckout('t1', 'p1', 'monthly', 'INR'),
    ).rejects.toThrow(/no price in INR/);
  });

  const orderPaid = (amount = 99900) =>
    JSON.stringify({
      event: 'order.paid',
      payload: {
        order: {
          entity: {
            id: 'order_9',
            amount_paid: amount,
            notes: {
              tenantId: 't1',
              planId: 'p1',
              billingInterval: 'monthly',
              transactionRef: 'RZP-1',
            },
          },
        },
        payment: { entity: { id: 'pay_1', amount } },
      },
    });

  it('rejects bad signature and missing secret', async () => {
    const { svc } = build();
    await expect(svc.handleWebhook(orderPaid(), 'bad', 'e1')).rejects.toThrow(
      /signature/,
    );
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    await expect(
      svc.handleWebhook(orderPaid(), sign(orderPaid()), 'e1'),
    ).rejects.toThrow(/not configured/);
  });

  it('activates the subscription on order.paid and ignores a redelivery', async () => {
    const { svc, prisma } = build();
    prisma.transaction.findUnique.mockResolvedValue({
      id: 'x',
      tenantId: 't1',
      amount: 99900,
      status: 'PENDING',
      billingInterval: 'monthly',
      currency: 'INR',
    });
    const body = orderPaid();
    const r1 = await svc.handleWebhook(body, sign(body), 'evt_1');
    expect(r1).toEqual({ received: true });
    expect(prisma.transaction.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETE' }),
      }),
    );
    const call = prisma.subscription.upsert.mock.calls[0][0];
    expect(call.update).toMatchObject({
      planId: 'p1',
      status: 'ACTIVE',
      trialEndDate: null,
    });
    expect(call.update.metadata.provider).toBe('RAZORPAY');

    const r2 = await svc.handleWebhook(body, sign(body), 'evt_1');
    expect(r2).toEqual({ received: true, duplicate: true });
    expect(prisma.subscription.upsert).toHaveBeenCalledTimes(1);
  });

  it('rejects an amount mismatch and releases the claim for retry', async () => {
    const { svc, prisma } = build();
    prisma.transaction.findUnique.mockResolvedValue({
      id: 'x',
      tenantId: 't1',
      amount: 99900,
      status: 'PENDING',
    });
    const body = orderPaid(100);
    await expect(svc.handleWebhook(body, sign(body), 'evt_2')).rejects.toThrow(
      /Amount mismatch/,
    );
    expect(prisma.processedWebhook.deleteMany).toHaveBeenCalled();
    expect(prisma.subscription.upsert).not.toHaveBeenCalled();
  });

  it('marks past due on halted and cancelled on cancellation', async () => {
    const { svc, prisma, http } = build();
    http.request.mockResolvedValueOnce({
      status: 200,
      json: { status: 'active' },
    });
    http.request.mockResolvedValue({ status: 200, json: { status: 'halted' } });
    prisma.subscription.findUnique.mockResolvedValue({
      status: 'ACTIVE',
      cancelAtPeriodEnd: false,
      metadata: { razorpaySubscriptionId: 'sub_1' },
    });
    const mk = (event: string) =>
      JSON.stringify({
        event,
        payload: {
          subscription: { entity: { id: 'sub_1', notes: { tenantId: 't1' } } },
        },
      });
    const late = mk('subscription.pending');
    await svc.handleWebhook(late, sign(late), 'e_late');
    expect(prisma.subscription.updateMany).not.toHaveBeenCalled(); // paid since
    const h = mk('subscription.halted');
    await svc.handleWebhook(h, sign(h), 'e_h');
    expect(prisma.subscription.updateMany).toHaveBeenCalledWith({
      where: { tenantId: 't1', status: 'ACTIVE' },
      data: { status: 'PAST_DUE' },
    });
    const c = mk('subscription.cancelled');
    await svc.handleWebhook(c, sign(c), 'e_c');
    expect(prisma.subscription.updateMany).toHaveBeenLastCalledWith({
      where: { tenantId: 't1', status: { not: 'CANCELLED' } },
      data: {
        status: 'CANCELLED',
        endedAt: expect.any(Date),
        nextBillingDate: null,
      },
    });
  });

  it('ignores the end of a subscription that a newer payment replaced', async () => {
    const { svc, prisma } = build();
    prisma.subscription.findUnique.mockResolvedValue({
      status: 'ACTIVE',
      metadata: { razorpaySubscriptionId: 'sub_new' },
    });
    const body = JSON.stringify({
      event: 'subscription.cancelled',
      payload: {
        subscription: { entity: { id: 'sub_old', notes: { tenantId: 't1' } } },
      },
    });
    await svc.handleWebhook(body, sign(body), 'e_old');
    expect(prisma.subscription.updateMany).not.toHaveBeenCalled();
  });

  it('renews on a later subscription.charged without double-applying the first', async () => {
    const { svc, prisma } = build();
    const ev = (id: string, paid_count?: number) =>
      JSON.stringify({
        event: 'subscription.charged',
        payload: {
          subscription: {
            entity: {
              id: 'sub_1',
              paid_count,
              notes: {
                tenantId: 't1',
                planId: 'p1',
                billingInterval: 'monthly',
                transactionRef: 'RZP-1',
              },
            },
          },
          payment: { entity: { id, amount: 99900, currency: 'INR' } },
        },
      });
    const b1 = ev('pay_a');
    await svc.handleWebhook(b1, sign(b1), 'c1');
    expect(prisma.transaction.createMany).not.toHaveBeenCalled();
    prisma.subscription.findUnique.mockResolvedValue({
      planId: 'p1',
      status: 'ACTIVE',
      billingInterval: 'monthly',
      currentPeriodEnd: new Date(),
      metadata: { razorpaySubscriptionId: 'sub_1' },
    });
    // The notice of the first charge can also come second.
    const again = ev('pay_a', 1);
    await svc.handleWebhook(again, sign(again), 'c1b');
    expect(prisma.transaction.createMany).not.toHaveBeenCalled();
    const b2 = ev('pay_b', 2);
    await svc.handleWebhook(b2, sign(b2), 'c2');
    expect(prisma.transaction.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          transactionRef: 'RZP-RENEW-pay_b',
          status: 'COMPLETE',
          amount: 99900,
        }),
      ],
      skipDuplicates: true,
    });
  });
});
