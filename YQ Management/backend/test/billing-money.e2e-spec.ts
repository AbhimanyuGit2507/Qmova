/**
 * Billing rules that only a real database can prove. Needs a throwaway
 * Postgres with all migrations applied:
 *   BILLING_DATABASE_URL=postgresql://... npx jest --config ./test/jest-e2e.json billing-money
 */
import { randomUUID } from 'crypto';
import { BillingInvoiceService } from '../src/billing/invoicing/billing-invoice.service';
import { PaymentsService } from '../src/payments/payments.service';
import { computeOzowNotificationHash } from '../src/payments/providers/ozow-hash.util';
import { PrismaService } from '../src/prisma/prisma.service';
import { SubscriptionService } from '../src/subscription/subscription.service';

const url = process.env.BILLING_DATABASE_URL;
const maybe = url ? describe : describe.skip;

maybe('billing on a real database', () => {
  let prisma: PrismaService;
  let tenantId: string;

  const seller = {
    BILLING_SELLER_LEGAL_NAME: 'Example Seller',
    BILLING_SELLER_ADDRESS: '1 Test Street',
    BILLING_SELLER_COUNTRY: 'ZA',
    BILLING_SELLER_TAX_NUMBER: '4000000000',
    BILLING_SELLER_TAX_RATE_PERCENT: '15',
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    prisma = new PrismaService();
    await prisma.$connect();
  });
  afterAll(() => prisma.$disconnect());

  beforeEach(async () => {
    Object.assign(process.env, seller);
    const id = randomUUID();
    await prisma.tenant.create({
      data: { id, name: 'Test shop', subdomain: `t-${id}` },
    });
    tenantId = id;
  });
  afterEach(() => {
    for (const key of Object.keys(seller)) delete process.env[key];
  });

  describe('invoices', () => {
    let invoices: BillingInvoiceService;
    beforeAll(() => {
      invoices = new BillingInvoiceService(prisma);
    });

    const pay = (over = {}) =>
      prisma.transaction.create({
        data: {
          tenantId,
          transactionRef: randomUUID(),
          amount: 11500,
          currency: 'ZAR',
          status: 'COMPLETE',
          billingInterval: 'monthly',
          ...over,
        },
      });

    it('numbers 40 invoices issued at once without a gap or a repeat', async () => {
      const payments = await Promise.all(
        Array.from({ length: 40 }, () => pay()),
      );
      const docs = await Promise.all(
        payments.map((p) => invoices.getDocument(tenantId, p.id)),
      );
      const seq = docs
        .map((d) => Number(d.number?.split('-')[2]))
        .sort((a, b) => a - b);
      expect(seq).toEqual(seq.map((_, i) => seq[0] + i));
    });

    it('gives one payment one number, however often it is opened at once', async () => {
      const p = await pay();
      const docs = await Promise.all(
        Array.from({ length: 10 }, () => invoices.getDocument(tenantId, p.id)),
      );
      expect(new Set(docs.map((d) => d.number)).size).toBe(1);
      const next = await invoices.getDocument(tenantId, (await pay()).id);
      expect(Number(next.number?.split('-')[2])).toBe(
        Number(docs[0].number?.split('-')[2]) + 1,
      );
    });

    it('keeps the details it was issued with', async () => {
      await invoices.saveProfile(tenantId, {
        legalName: 'Buyer One',
        taxNumber: '4111111111',
      });
      const p = await pay();
      await invoices.getDocument(tenantId, p.id);
      await invoices.saveProfile(tenantId, { legalName: 'Buyer Two' });
      const doc = await invoices.getDocument(tenantId, p.id);
      expect(doc.buyer).toMatchObject({
        name: 'Buyer One',
        taxNumber: '4111111111',
      });
      expect(doc).toMatchObject({
        documentType: 'Tax Invoice',
        subtotal: 10000,
        taxAmount: 1500,
        total: 11500,
      });
    });

    it('gives a plain receipt, and uses no number, without seller details', async () => {
      delete process.env.BILLING_SELLER_LEGAL_NAME;
      const p = await pay();
      const doc = await invoices.getDocument(tenantId, p.id);
      expect(doc).toMatchObject({
        documentType: 'Payment receipt',
        number: null,
        seller: null,
        taxAmount: 0,
      });
      expect(
        await prisma.billingInvoice.count({ where: { transactionId: p.id } }),
      ).toBe(0);
    });

    it("never shows another workspace's payment or an unpaid one", async () => {
      const p = await pay();
      await expect(invoices.getDocument('other', p.id)).rejects.toThrow();
      const open = await pay({ status: 'PENDING' });
      await expect(invoices.getDocument(tenantId, open.id)).rejects.toThrow();
    });

    it('issues by itself once the owner has had time to add details', async () => {
      const p = await pay();
      await invoices.issueMissing();
      const find = () =>
        prisma.billingInvoice.findUnique({ where: { transactionId: p.id } });
      expect(await find()).toBeNull();
      await invoices.issueMissing(new Date(Date.now() + 4 * 86_400_000));
      expect(await find()).not.toBeNull();
    });
  });

  describe('subscriptions', () => {
    const newPlan = (name: string, price: number) =>
      prisma.plan.create({
        data: { name: `${name}-${randomUUID()}`, price, currency: 'ZAR' },
      });

    it('finds and applies only the booked downgrades that are due', async () => {
      const service = new SubscriptionService(
        prisma,
        { sendPlanDowngradedEmail: jest.fn() } as never,
        { schedulePrice: () => Promise.resolve({}) } as never,
      );
      const [dear, cheap] = await Promise.all([
        newPlan('dear', 20000),
        newPlan('cheap', 10000),
      ]);
      const end = new Date(Date.now() + 5 * 86_400_000);
      await prisma.subscription.create({
        data: {
          tenantId,
          planId: dear.id,
          status: 'ACTIVE',
          billingInterval: 'monthly',
          currentPeriodStart: new Date(),
          currentPeriodEnd: end,
          nextBillingDate: end,
        },
      });
      await service.downgradeSubscription(tenantId, { planId: cheap.id });
      const read = () =>
        prisma.subscription.findUniqueOrThrow({ where: { tenantId } });

      await service.applyDuePlanChanges();
      expect((await read()).planId).toBe(dear.id);
      await service.applyDuePlanChanges(new Date(end.getTime() + 1000));
      const after = await read();
      expect(after.planId).toBe(cheap.id);
      expect(after.currentPeriodEnd).toEqual(end);
    });

    it('activates a paid plan once when the same notice arrives 10 times at once', async () => {
      process.env.OZOW_PRIVATE_KEY = 'key';
      const plan = await newPlan('p', 10000);
      const tx = await prisma.transaction.create({
        data: {
          tenantId,
          planId: plan.id,
          transactionRef: randomUUID(),
          amount: 10000,
          currency: 'ZAR',
          billingInterval: 'monthly',
        },
      });
      const service = new PaymentsService(
        prisma,
        {} as never,
        {} as never,
        {} as never,
      );
      const body: Record<string, string> = {
        TransactionReference: tx.transactionRef,
        Amount: '100.00',
        Status: 'Complete',
      };
      body.HashCheck = computeOzowNotificationHash(body, 'key');
      await Promise.all(
        Array.from({ length: 10 }, () => service.handleWebhook(body, {})),
      );
      const sub = await prisma.subscription.findUniqueOrThrow({
        where: { tenantId },
      });
      const days = (sub.currentPeriodEnd.getTime() - Date.now()) / 86_400_000;
      expect(Math.round(days)).toBe(30);
    });
  });
});
