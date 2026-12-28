import { BookingRefundService, providerOf } from '../booking-refund.service';
import { PaystackService } from '../paystack.service';

describe('Paystack refund calls', () => {
  const realFetch = global.fetch;
  const fetchMock = jest.fn();
  beforeEach(() => {
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_123456';
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });
  afterEach(() => {
    delete process.env.PAYSTACK_SECRET_KEY;
    global.fetch = realFetch;
  });
  const answer = (status: number, body: unknown) =>
    fetchMock.mockResolvedValue({ status, json: () => Promise.resolve(body) });
  const ask = () =>
    new PaystackService().createRefund({
      reference: 'ref1',
      amount: 2500,
      currency: 'ZAR',
      refundId: 'row1',
    });

  it('posts the amount in cents with our id in the note', async () => {
    answer(200, { status: true, data: { id: 7, status: 'pending' } });
    expect(await ask()).toEqual({ state: 'pending', providerRefundId: '7' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.paystack.co/refund');
    expect(JSON.parse(init.body)).toEqual({
      transaction: 'ref1',
      amount: 2500,
      currency: 'ZAR',
      merchant_note: 'Qmova refund row1',
    });
  });

  it.each([
    [400, 'failed'],
    [429, 'unknown'],
    [502, 'unknown'],
  ])('reads HTTP %s as %s', async (status, state) => {
    answer(status, { status: false, message: 'x' });
    expect((await ask()).state).toBe(state);
  });

  it('does not assume failure when there was no answer', async () => {
    fetchMock.mockRejectedValue(new Error('timeout'));
    expect((await ask()).state).toBe('unknown');
  });

  it('finds an earlier attempt by its note', async () => {
    answer(200, {
      status: true,
      data: [
        { id: 1, status: 'processed', merchant_note: 'Qmova refund other' },
        { id: 2, status: 'processed', merchant_note: 'Qmova refund row1' },
      ],
    });
    const find = (refundId: string) =>
      new PaystackService().findRefund({
        reference: 'ref1',
        refundId,
        providerRefundId: null,
      });
    expect(await find('row1')).toEqual({
      state: 'completed',
      providerRefundId: '2',
    });
    expect(await find('row9')).toBeNull();
  });
});

describe('Stripe refund calls', () => {
  const payment: any = {
    stripePaymentIntentId: 'pi_1',
    paymentAccount: { connectedAccountId: 'acct_1' },
  };
  const row: any = { id: 'row1', amount: 2500, reason: 'came late' };
  const build = (create: jest.Mock) => {
    const svc = new BookingRefundService({} as any, {} as any, {} as any);
    (svc as any).stripe = { refunds: { create } };
    return (svc as any).sendToStripe(payment, row);
  };

  it('uses one idempotency key per refund and a reason Stripe accepts', async () => {
    const create = jest
      .fn()
      .mockResolvedValue({ id: 're_1', status: 'succeeded' });
    expect(await build(create)).toEqual({
      state: 'completed',
      providerRefundId: 're_1',
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        payment_intent: 'pi_1',
        amount: 2500,
        reason: 'requested_by_customer',
      }),
      { stripeAccount: 'acct_1', idempotencyKey: 'booking-refund-row1' },
    );
  });

  it.each([
    [400, 'failed'],
    [409, 'unknown'],
    [500, 'unknown'],
    [undefined, 'unknown'],
  ])('reads error %s as %s', async (statusCode, state) => {
    const create = jest.fn().mockRejectedValue({ statusCode, message: 'x' });
    expect((await build(create)).state).toBe(state);
  });
});

describe('where a refund goes', () => {
  const base = {
    stripePaymentIntentId: 'pi',
    stripePaymentMethodType: 'card',
    paystackReference: null,
    paymentAccount: { connectedAccountId: 'acct' },
  };
  it.each([
    ['STRIPE', base],
    ['MANUAL', { ...base, stripePaymentMethodType: 'CASH' }],
    [
      'PAYSTACK',
      { ...base, stripePaymentIntentId: null, paystackReference: 'r' },
    ],
    ['MANUAL', { ...base, stripePaymentIntentId: null }],
  ])('%s', (expected, payment) => {
    expect(providerOf(payment)).toBe(expected);
  });
});
