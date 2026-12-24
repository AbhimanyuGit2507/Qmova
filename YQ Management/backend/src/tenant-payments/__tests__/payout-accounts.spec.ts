import { TenantPaymentsService } from '../tenant-payments.service';

const PAYSTACK = { paystackSubaccountCode: 'ACCT_bank' };
const STRIPE = { connectedAccountId: 'acct_stripe', chargesEnabled: true };

function setUp(account: Record<string, unknown> | null, paid: object = {}) {
  let row: any = account && { id: 'a1', tenantId: 't1', ...account };
  const write = ({ data }: any) => Promise.resolve((row = { ...row, ...data }));
  const prisma = {
    tenant: { findUnique: async () => ({ id: 't1', name: 'Sunrise Clinic' }) },
    tenantPaymentAccount: {
      findUnique: async () => row,
      findFirst: async () => row,
      create: write,
      update: write,
      upsert: ({ update, create }: any) =>
        write({ data: row ? update : create }),
    },
    bookingPayment: {
      create: async ({ data }: any) => ({ id: 'p1', ...data }),
      updateMany: jest.fn(),
    },
    visit: {
      findUnique: async () => ({
        id: 'v1',
        tenantId: 't1',
        currentState: 'IN_SERVICE',
        service: { name: 'Check-up', basePrice: 5000, priceCurrency: 'USD' },
        ...paid,
      }),
    },
  };
  const paystack = {
    createSubaccount: async () => ({
      subaccountCode: 'ACCT_bank',
      accountName: 'Sunrise',
    }),
    initializeTransaction: jest.fn(),
  };
  const service = new TenantPaymentsService(
    prisma as any,
    {} as any,
    {} as any,
    {} as any,
    paystack as any,
    { feeFor: async () => ({ fee: 0, net: 0 }) } as any,
    {} as any,
    {} as any,
    {} as any,
  );
  const intents = {
    create: jest.fn(async (_params: any, _options: any) => ({
      id: 'pi_1',
      client_secret: 'x',
    })),
  };
  (service as any).stripe = { paymentIntents: intents };
  return { service, intents, account: () => row };
}

const bank = {
  bankCode: '250655',
  bankName: 'FNB',
  accountNumber: '62000000001',
  accountName: 'Sunrise',
};

describe('where the money goes', () => {
  it('keeps a connected Stripe account when a bank is added', async () => {
    const { service, account } = setUp({ provider: 'stripe', ...STRIPE });
    await service.connectPaystackBank('t1', bank);
    expect(account()).toMatchObject({ ...PAYSTACK, ...STRIPE });
  });

  it('does not call the bank account a Stripe account', async () => {
    const { service, account } = setUp(null);
    await service.connectPaystackBank('t1', bank);
    expect(account().connectedAccountId).toBeUndefined();
  });

  it('goes on with the other account when one is disconnected', async () => {
    const both = { ...PAYSTACK, ...STRIPE, accountStatus: 'ENABLED' };
    const one = setUp({ provider: 'paystack', ...both });
    await one.service.resetPaystackAccount('t1');
    expect(one.account()).toMatchObject({
      provider: 'stripe',
      accountStatus: 'ENABLED',
      connectedAccountId: 'acct_stripe',
    });
    await one.service.resetConnectAccount('t1');
    expect(one.account().accountStatus).toBe('NOT_CONNECTED');
  });

  it('cannot choose an account that is not connected', async () => {
    const { service } = setUp({ provider: 'paystack', ...PAYSTACK });
    await expect(service.setActiveProvider('t1', 'stripe')).rejects.toThrow(
      'Connect this account first',
    );
  });

  it.each([
    [{ provider: 'stripe', accountStatus: 'DISABLED' }, 'DISABLED'],
    [{ provider: 'paystack', accountStatus: 'ENABLED' }, 'ENABLED'],
    [{ provider: 'stripe', accountStatus: 'ENABLED' }, 'RESTRICTED'],
  ])('Stripe news changes only its own state: %j', async (before, after) => {
    const { service, account } = setUp({ ...PAYSTACK, ...STRIPE, ...before });
    await (service as any).handleAccountUpdated({
      id: 'acct_stripe',
      charges_enabled: false,
      payouts_enabled: false,
      details_submitted: true,
    });
    expect(account().accountStatus).toBe(after);
  });
});

describe('the money a price is in', () => {
  beforeAll(() => (process.env.STRIPE_PUBLISHABLE_KEY = 'pk_test'));

  it('charges dollars for a price in dollars', async () => {
    const { service, intents } = setUp({
      provider: 'stripe',
      accountStatus: 'ENABLED',
      currency: 'ZAR',
      ...STRIPE,
    });
    await service.createPaymentIntent('t1', 5000, { visitId: 'v1' });
    expect(intents.create.mock.calls[0][0]).toMatchObject({
      amount: 5000,
      currency: 'usd',
    });
  });

  it('does not turn dollars into rand at a South African bank', async () => {
    const { service } = setUp({
      provider: 'paystack',
      accountStatus: 'ENABLED',
      currency: 'ZAR',
      ...PAYSTACK,
    });
    await expect(
      service.createPaymentIntent('t1', 5000, { visitId: 'v1' }),
    ).rejects.toThrow('in rand only');
  });
});
