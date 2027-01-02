import { EventEmitter2 } from '@nestjs/event-emitter';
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
import { BookingRefundService } from '../src/tenant-payments/booking-refund.service';
import { PaystackService } from '../src/tenant-payments/paystack.service';
import { TenantPaymentsService } from '../src/tenant-payments/tenant-payments.service';
import { PAYMENT_ABANDONED } from '../src/tenant-payments/confirm-paid-visit';
import { SubscriptionService } from '../src/subscription/subscription.service';

const url =
  process.env.BILLING_DATABASE_URL || process.env.CONCURRENCY_DATABASE_URL;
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

  describe('booking refunds', () => {
    const paystack = {
      createRefund: jest.fn(),
      findRefund: jest.fn(),
    };
    let refunds: BookingRefundService;
    let n = 0;
    const key = () => `test-key-${++n}`;

    beforeEach(() => {
      paystack.createRefund
        .mockReset()
        .mockImplementation(() =>
          Promise.resolve({ state: 'completed', providerRefundId: `r${++n}` }),
        );
      paystack.findRefund.mockReset();
      refunds = new BookingRefundService(
        prisma,
        paystack as unknown as PaystackService,
        new EventEmitter2(),
      );
    });

    const paid = (over = {}) =>
      prisma.bookingPayment.create({
        data: {
          tenantId,
          amount: 10000,
          platformFeeAmount: 0,
          tenantNetAmount: 10000,
          currency: 'ZAR',
          status: 'SUCCEEDED',
          paystackReference: randomUUID(),
          ...over,
        },
      });
    const read = (id: string) =>
      prisma.bookingPayment.findUniqueOrThrow({ where: { id } });
    const settled = <T>(r: PromiseSettledResult<T>[]) =>
      r.filter((x) => x.status === 'fulfilled').length;

    it('never returns more than was paid when 10 part refunds race', async () => {
      const p = await paid();
      const results = await Promise.allSettled(
        Array.from({ length: 10 }, () =>
          refunds.refund(tenantId, p.id, {
            amount: 3000,
            idempotencyKey: key(),
          }),
        ),
      );
      expect(settled(results)).toBe(3);
      expect(paystack.createRefund).toHaveBeenCalledTimes(3);
      expect(await read(p.id)).toMatchObject({
        refundedAmount: 9000,
        status: 'SUCCEEDED',
      });
    });

    it('sends one refund when the same request arrives 10 times', async () => {
      const p = await paid();
      const same = { amount: 4000, idempotencyKey: key() };
      await Promise.allSettled(
        Array.from({ length: 10 }, () => refunds.refund(tenantId, p.id, same)),
      );
      expect(paystack.createRefund).toHaveBeenCalledTimes(1);
      expect((await read(p.id)).refundedAmount).toBe(4000);
      await expect(
        refunds.refund(tenantId, p.id, { ...same, amount: 1 }),
      ).rejects.toThrow('different amount');
    });

    it('sends one full refund on a double click', async () => {
      const p = await paid();
      await Promise.allSettled([
        refunds.refund(tenantId, p.id, {}),
        refunds.refund(tenantId, p.id, {}),
      ]);
      expect(paystack.createRefund).toHaveBeenCalledTimes(1);
      expect(await read(p.id)).toMatchObject({
        refundedAmount: 10000,
        status: 'REFUNDED',
      });
    });

    it('refunds only what is left after a part refund', async () => {
      const p = await paid();
      await refunds.refund(tenantId, p.id, {
        amount: 2500,
        idempotencyKey: key(),
      });
      await refunds.refund(tenantId, p.id, {});
      expect(paystack.createRefund).toHaveBeenLastCalledWith(
        expect.objectContaining({ amount: 7500 }),
      );
      expect((await read(p.id)).status).toBe('REFUNDED');
    });

    it('gives the amount back when the provider refuses, and can be retried', async () => {
      const p = await paid();
      paystack.createRefund.mockResolvedValueOnce({
        state: 'failed',
        message: 'no balance',
      });
      await expect(refunds.refund(tenantId, p.id, {})).rejects.toThrow(
        'no balance',
      );
      expect(await read(p.id)).toMatchObject({
        refundedAmount: 0,
        status: 'SUCCEEDED',
      });
      await refunds.refund(tenantId, p.id, {});
      expect((await read(p.id)).status).toBe('REFUNDED');
    });

    it('holds the amount while the outcome is unknown, then settles it', async () => {
      const p = await paid();
      paystack.createRefund.mockResolvedValueOnce({
        state: 'unknown',
        message: 'timeout',
      });
      await refunds.refund(tenantId, p.id, {});
      expect((await read(p.id)).refundedAmount).toBe(10000);
      const row = await prisma.bookingRefund.findFirstOrThrow({
        where: { bookingPaymentId: p.id },
      });
      expect(row.status).toBe('PENDING');

      // Not found yet: keep holding. Found: complete. Never sent again.
      paystack.findRefund.mockResolvedValueOnce(null);
      await refunds.reconcile(row);
      expect((await read(p.id)).refundedAmount).toBe(10000);
      paystack.findRefund.mockResolvedValueOnce({
        state: 'completed',
        providerRefundId: 'late',
      });
      await refunds.reconcile(row);
      expect((await read(p.id)).status).toBe('REFUNDED');
      expect(paystack.createRefund).toHaveBeenCalledTimes(1);

      // The bank can still send it back later.
      paystack.findRefund.mockResolvedValueOnce({
        state: 'failed',
        message: 'returned',
      });
      await refunds.onPaystackRefund(p.paystackReference as string);
      expect(await read(p.id)).toMatchObject({
        refundedAmount: 0,
        status: 'SUCCEEDED',
      });
    });

    it('frees the amount when the provider never received the refund', async () => {
      const p = await paid();
      paystack.createRefund.mockResolvedValueOnce({
        state: 'unknown',
        message: 'timeout',
      });
      await refunds.refund(tenantId, p.id, {});
      const row = await prisma.bookingRefund.findFirstOrThrow({
        where: { bookingPaymentId: p.id },
      });
      paystack.findRefund.mockResolvedValue(null);
      await refunds.reconcile(row, new Date(Date.now() + 2 * 3_600_000));
      expect((await read(p.id)).refundedAmount).toBe(0);
    });

    it('records cash refunds without calling a provider', async () => {
      const p = await paid({
        paystackReference: null,
        stripePaymentMethodType: 'CASH',
      });
      const out = await refunds.refund(tenantId, p.id, {});
      expect(out.refund).toMatchObject({
        provider: 'MANUAL',
        status: 'COMPLETED',
      });
      expect(paystack.createRefund).not.toHaveBeenCalled();
    });

    it("refuses another workspace's payment, unpaid ones and missing keys", async () => {
      const p = await paid();
      await expect(refunds.refund('other', p.id, {})).rejects.toThrow(
        'not found',
      );
      await expect(
        refunds.refund(tenantId, p.id, { amount: 100 }),
      ).rejects.toThrow('idempotencyKey');
      await expect(
        refunds.refund(tenantId, p.id, {
          amount: 10001,
          idempotencyKey: key(),
        }),
      ).rejects.toThrow('left to refund');
      const open = await paid({ status: 'PENDING' });
      await expect(refunds.refund(tenantId, open.id, {})).rejects.toThrow();
      expect(paystack.createRefund).not.toHaveBeenCalled();
    });
  });

  describe('a booking paid after its time was released', () => {
    const paystack = { createRefund: jest.fn(), verifyTransaction: jest.fn() };
    const tomorrow = new Date(Date.now() + 86_400_000);
    let payments: TenantPaymentsService;
    let ids: { serviceId: string; locationId: string; customerId: string };

    beforeEach(async () => {
      paystack.createRefund.mockReset().mockResolvedValue({
        state: 'completed',
        providerRefundId: randomUUID(),
      });
      paystack.verifyTransaction.mockReset().mockResolvedValue({
        isSuccessful: true,
        amount: 10000,
        currency: 'ZAR',
      });
      const provider = paystack as unknown as PaystackService;
      payments = new TenantPaymentsService(
        prisma,
        {} as never,
        { generateVisitInvoice: () => Promise.resolve(null) } as never,
        { client: { publish: () => Promise.resolve(1) } } as never,
        provider,
        {} as never,
        {
          broadcastTenantUpdate: jest.fn(),
          visitPaid: () => Promise.resolve(),
        } as never,
        new BookingRefundService(prisma, provider, new EventEmitter2()),
      );
      jest
        .spyOn(payments as never, 'sendReceipt')
        .mockResolvedValue(undefined as never);
      const location = await prisma.location.create({
        data: { tenantId, name: 'Main' },
      });
      const service = await prisma.service.create({
        data: {
          tenantId,
          locationId: location.id,
          name: 'Check-up',
          expectedDuration: 30,
        },
      });
      const customer = await prisma.customer.create({
        data: { tenantId, name: 'A', phone: '+27821234567' },
      });
      ids = {
        serviceId: service.id,
        locationId: location.id,
        customerId: customer.id,
      };
    });

    const book = async (over: object = {}, paid = true) => {
      const appointment = await prisma.appointment.create({
        data: {
          tenantId,
          ...ids,
          scheduledStart: tomorrow,
          scheduledEnd: new Date(tomorrow.getTime() + 1_800_000),
          status: 'CANCELLED',
        },
      });
      const visit = await prisma.visit.create({
        data: {
          tenantId,
          ...ids,
          appointmentId: appointment.id,
          displayId: randomUUID().slice(0, 8),
          source: 'APPOINTMENT',
          scheduledTime: tomorrow,
          currentState: 'CANCELLED',
          cancelReason: PAYMENT_ABANDONED,
          createdAt: new Date(Date.now() - 20 * 60_000),
          ...over,
        } as never,
      });
      const reference = randomUUID();
      if (paid)
        await prisma.bookingPayment.create({
          data: {
            tenantId,
            visitId: visit.id,
            amount: 10000,
            platformFeeAmount: 0,
            tenantNetAmount: 10000,
            currency: 'ZAR',
            status: 'CANCELLED',
            paystackReference: reference,
          },
        });
      const read = async () => ({
        visit: await prisma.visit.findUniqueOrThrow({
          where: { id: visit.id },
        }),
        appointment: await prisma.appointment.findUniqueOrThrow({
          where: { id: appointment.id },
        }),
        payment: await prisma.bookingPayment.findFirst({
          where: { visitId: visit.id },
        }),
      });
      return { reference, read };
    };

    it('is booked again when the time is still free, once', async () => {
      const b = await book();
      const second = await book(
        { scheduledTime: new Date(tomorrow.getTime() + 3_600_000) },
        false,
      );
      await Promise.all(
        Array.from({ length: 5 }, () =>
          payments.verifyPublicPaystackPayment(b.reference),
        ),
      );
      const { visit, appointment, payment } = await b.read();
      expect(['CREATED', 'SCHEDULED']).toContain(visit.currentState);
      expect(visit.cancelReason).toBeNull();
      expect(appointment.status).toBe('SCHEDULED');
      expect(payment?.status).toBe('SUCCEEDED');
      expect(['CREATED', 'SCHEDULED']).toContain(
        (await second.read()).visit.currentState,
      );
      const events = await prisma.outboxEvent.findMany({
        where: { type: 'VISIT_CREATED' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
      expect(
        events.filter(
          (e) => (e.payload as { visitId: string }).visitId === visit.id,
        ),
      ).toHaveLength(1);
      expect(paystack.createRefund).not.toHaveBeenCalled();
    });

    it.each([
      ['cancelled for not paying', 'CANCELLED', PAYMENT_ABANDONED],
      ['hold ran out', 'PENDING_PAYMENT', null],
    ])(
      'is refunded when someone else has the time (%s)',
      async (_name, currentState, cancelReason) => {
        const b = await book({ currentState, cancelReason });
        const other = await book(
          { currentState: 'SCHEDULED', cancelReason: null },
          false,
        );
        expect(
          await payments.verifyPublicPaystackPayment(b.reference),
        ).toMatchObject({ isSuccessful: false, status: 'REFUNDED' });
        const { visit, payment } = await b.read();
        expect(visit.currentState).toBe('CANCELLED');
        expect(payment).toMatchObject({
          status: 'REFUNDED',
          refundedAmount: 10000,
        });
        expect((await other.read()).visit.currentState).toBe('SCHEDULED');
        const alert = await prisma.message.findFirstOrThrow({
          where: { tenantId },
        });
        expect(alert.body).toContain('is being refunded');
        // A repeated notice changes nothing.
        await payments.verifyPublicPaystackPayment(b.reference);
        expect(paystack.createRefund).toHaveBeenCalledTimes(1);
      },
    );

    it('leaves a booking cancelled by hand alone', async () => {
      const b = await book({ cancelReason: 'Customer asked' });
      await payments.verifyPublicPaystackPayment(b.reference);
      expect((await b.read()).visit.currentState).toBe('CANCELLED');
      expect(paystack.createRefund).not.toHaveBeenCalled();
    });

    it('lets the team keep or refund the money of a cancelled visit, not both', async () => {
      const b = await book({ cancelReason: 'Customer asked' });
      await payments.verifyPublicPaystackPayment(b.reference);
      const { id } = (await b.read()).payment!;
      const results = await Promise.allSettled([
        payments.refundPayment(tenantId, id, {}),
        payments.keepPayment(tenantId, id),
        payments.keepPayment(tenantId, id),
      ]);
      expect(results.some((r) => r.status === 'fulfilled')).toBe(true);
      const { visit, payment } = await b.read();
      const kept = Boolean((visit.metadata as any)?.cancellation?.paymentKept);
      // Kept first and refunded after is a change of mind; the reverse is refused.
      if (!kept) expect(payment?.refundedAmount).toBe(10000);
      await payments.refundPayment(tenantId, id, {}).catch(() => undefined);
      await expect(payments.keepPayment(tenantId, id)).rejects.toThrow(
        'already refunded',
      );
      expect(paystack.createRefund).toHaveBeenCalledTimes(1);
    });
  });
});
