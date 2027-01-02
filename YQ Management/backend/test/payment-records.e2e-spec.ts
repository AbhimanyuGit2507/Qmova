import { randomUUID } from 'crypto';
import { taxWithin } from '../src/invoice/visit-bill';
import { CustomerService } from '../src/customer/customer.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { ONLINE, ONLINE_METHODS } from '../src/tenant-payments/payment-records';
import { TenantPaymentsService } from '../src/tenant-payments/tenant-payments.service';
import { closeVisit } from '../src/visit/close-visit';

/**
 * The database adds up the totals of the Payments and Customers pages. Here the
 * same numbers are counted one payment at a time, and both must agree.
 */
const url =
  process.env.BILLING_DATABASE_URL || process.env.CONCURRENCY_DATABASE_URL;
const maybe = url ? describe : describe.skip;

/** The same "random" numbers on every run. */
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <T>(list: readonly T[]) =>
  list[Math.floor(random() * list.length)];

maybe('payment and customer totals on a real database', () => {
  let prisma: PrismaService;
  let service: any;
  let owner: any;
  let tenantId: string;
  let branches: string[];
  let services: { id: string; name: string }[];

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    prisma = new PrismaService();
    await prisma.$connect();
    const quiet = { publish: () => Promise.resolve(1) };
    service = Object.assign(Object.create(TenantPaymentsService.prototype), {
      prisma,
      logger: { warn: jest.fn(), error: jest.fn(), log: jest.fn() },
      redisService: { client: quiet },
      realtime: { visitPaid: jest.fn(), broadcastTenantUpdate: jest.fn() },
      invoiceService: {
        assertVisitInScope: jest.fn(),
        refreshBill: jest.fn(),
      },
      sendReceipt: jest.fn(),
    });
    tenantId = randomUUID();
    owner = { id: 'u1', tenantId, role: 'OWNER' };
    await prisma.tenant.create({
      data: {
        id: tenantId,
        name: 'Totals',
        subdomain: `totals-${tenantId}`,
        taxConfig: { defaultTaxRatePercent: 15 },
      },
    });
    const branch = async (name: string) =>
      (await prisma.location.create({ data: { tenantId, name } })).id;
    branches = [await branch('North'), await branch('South')];
    services = [];
    for (const name of ['Cut', 'Colour', 'Wash'])
      services.push(
        await prisma.service.create({
          data: {
            tenantId,
            name,
            locationId: branches[0],
            expectedDuration: 30,
            basePrice: 30000,
            priceCurrency: 'ZAR',
          },
        }),
      );
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  const visitOf = (customerId: string, over: object = {}) =>
    prisma.visit.create({
      data: {
        tenantId,
        customerId,
        locationId: branches[0],
        serviceId: services[0].id,
        currentState: 'WAITING',
        ...over,
      },
    });
  const person = (name: string, phone?: string) =>
    prisma.customer.create({ data: { tenantId, name, phone } });

  it('adds up what the filters show', async () => {
    const people = [
      await person('Thandi 100%', '+27821110000'),
      await person('Sipho_b'),
    ];
    for (let n = 0; n < 260; n++) {
      const place = {
        locationId: pick(branches),
        serviceId: pick(services).id,
      };
      const customerId = pick(people).id;
      const cancelled = random() < 0.15;
      const visit =
        random() < 0.8
          ? await visitOf(customerId, {
              ...place,
              displayId: `Q${n}`,
              currentState: cancelled ? 'CANCELLED' : 'COMPLETED',
              metadata: cancelled
                ? { cancellation: { refundRequested: random() < 0.5 } }
                : {},
            })
          : null;
      const booking = visit
        ? null
        : random() < 0.9
          ? await prisma.appointment.create({
              data: {
                tenantId,
                customerId,
                ...place,
                scheduledStart: new Date(),
                scheduledEnd: new Date(Date.now() + 1_800_000),
              },
            })
          : null;
      const amount = Math.floor(random() * 50_000);
      if (visit && random() < 0.4)
        await prisma.visitInvoice.create({
          data: {
            tenantId,
            visitId: visit.id,
            invoiceNumber: `INV-${n}`,
            subtotal: amount,
            totalTax: Math.floor(amount * 0.15),
            total: amount + Math.floor(amount * 0.15),
          },
        });
      const status = pick([
        'SUCCEEDED',
        'SUCCEEDED',
        'SUCCEEDED',
        'PARTIALLY_REFUNDED',
        'REFUNDED',
        'PENDING',
        'FAILED',
        'CANCELLED',
      ] as const);
      await prisma.bookingPayment.create({
        data: {
          tenantId,
          visitId: visit?.id,
          appointmentId: booking?.id,
          amount,
          platformFeeAmount: 0,
          tenantNetAmount: amount,
          status,
          refundedAmount:
            status === 'PARTIALLY_REFUNDED'
              ? pick([amount, Math.floor(amount / 3)])
              : status === 'REFUNDED'
                ? pick([0, amount])
                : 0,
          method: pick([null, 'CASH', 'EFT', 'STRIPE_QR'] as const),
          description: pick(['Deposit', null, 'Wash, Q1']),
          createdAt: new Date(
            Date.now() - Math.floor(random() * 50) * 86_400_000,
          ),
        },
      });
    }

    const rows = await prisma.bookingPayment.findMany({
      where: { tenantId },
      include: {
        visit: {
          include: {
            customer: true,
            service: true,
            location: true,
            visitInvoice: true,
          },
        },
        appointment: {
          include: { customer: true, service: true, location: true },
        },
      },
    });
    type Row = (typeof rows)[number];
    const countByHand = (found: Row[]) => {
      const sum = { revenue: 0, tax: 0, paid: 0, refunds: 0, back: 0, open: 0 };
      const parts = { place: {}, service: {}, method: {} } as Record<
        string,
        Record<string, [number, number]>
      >;
      for (const p of found) {
        const back =
          p.status === 'REFUNDED' && p.refundedAmount === 0
            ? p.amount
            : p.refundedAmount;
        if (back > 0) sum.refunds++;
        sum.back += back;
        if (p.status === 'PENDING') sum.open++;
        const kept = p.amount - back;
        if (!['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(p.status)) continue;
        if (kept <= 0 && back > 0) continue;
        sum.paid++;
        sum.revenue += kept;
        sum.tax += taxWithin(kept, p.visit?.visitInvoice, 15);
        const at = p.visit ?? p.appointment;
        for (const [kind, name] of [
          ['place', at?.location?.name ?? 'Unassigned Location'],
          ['service', at?.service?.name ?? 'General Service'],
          [
            'method',
            !p.method || ONLINE_METHODS.includes(p.method) ? ONLINE : p.method,
          ],
        ]) {
          const part = (parts[kind][name] ??= [0, 0]);
          part[0] += kept;
          part[1]++;
        }
      }
      return { sum, parts };
    };
    const check = async (query: object, rule: (p: Row) => boolean) => {
      const found = rows.filter(
        (p) => ('status' in query || p.status !== 'CANCELLED') && rule(p),
      );
      const { sum, parts } = countByHand(found);
      const seen = await service.listPayments(owner, { limit: 500, ...query });
      expect(seen.summary).toMatchObject({
        totalRevenue: sum.revenue,
        totalTaxAmount: sum.tax,
        successfulCount: sum.paid,
        refundedCount: sum.refunds,
        refundedAmount: sum.back,
        pendingCount: sum.open,
      });
      expect(seen.pagination.total).toBe(found.length);
      expect(seen.payments.map((p: Row) => p.id).sort()).toEqual(
        found.map((p) => p.id).sort(),
      );
      const shown = (list: any[], name: string) =>
        Object.fromEntries(list.map((x) => [x[name], [x.revenue, x.count]]));
      expect(shown(seen.summary.locationBreakdown, 'name')).toEqual(
        parts.place,
      );
      expect(shown(seen.summary.serviceBreakdown, 'name')).toEqual(
        parts.service,
      );
      expect(shown(seen.summary.methodBreakdown, 'method')).toEqual(
        parts.method,
      );
      return found.length;
    };
    const at = (p: Row) => p.visit ?? p.appointment;

    expect(await check({}, () => true)).toBeGreaterThan(150);
    await check({ status: 'REFUNDED' }, (p) => p.status === 'REFUNDED');
    await check(
      { locationId: branches[1] },
      (p) => at(p)?.locationId === branches[1],
    );
    await check(
      { serviceId: services[2].id, method: 'CASH' },
      (p) => at(p)?.serviceId === services[2].id && p.method === 'CASH',
    );
    await check(
      { method: ONLINE },
      (p) => !p.method || ONLINE_METHODS.includes(p.method),
    );
    // A percent sign and an underscore are only themselves.
    await check(
      { search: '100%' },
      (p) => at(p)?.customer?.name === 'Thandi 100%',
    );
    await check({ search: 'O_B' }, (p) => at(p)?.customer?.name === 'Sipho_b');
    await check({ search: "x' OR 1=1" }, () => false);
    const week = new Date();
    week.setUTCHours(0, 0, 0, 0);
    week.setUTCDate(week.getUTCDate() - 6);
    await check({ timeframe: '7d', tz: 'UTC' }, (p) => p.createdAt >= week);
    const waiting = await service.listPayments(owner, { status: 'TO_DECIDE' });
    expect(waiting.pagination.total).toBe(waiting.summary.toDecide);
    expect(waiting.summary.toDecide).toBeGreaterThan(0);

    // Somebody limited to one branch sees the sums of that branch.
    const manager = {
      ...owner,
      role: 'MANAGER',
      allowedLocationIds: [branches[0]],
    };
    const own = await service.listPayments(manager, { limit: 500 });
    expect(own.summary.locationBreakdown.map((l: any) => l.name)).toEqual([
      'North',
    ]);
    // Page by page gives every payment once.
    const pages = [];
    for (let offset = 0; offset < own.pagination.total; offset += 40)
      pages.push(
        ...(await service.listPayments(manager, { limit: 40, offset }))
          .payments,
      );
    expect(new Set(pages.map((p: Row) => p.id)).size).toBe(
      own.pagination.total,
    );
  }, 60_000);

  it('adds up the visits of a customer', async () => {
    const regular = await person('Regular');
    const never = await person('Never came');
    const start = Date.now() - 3 * 86_400_000;
    for (const minutes of [10, 20, null])
      await visitOf(regular.id, {
        createdAt: new Date(start),
        completedAt: minutes && new Date(start + minutes * 60_000),
      });
    await visitOf(regular.id, {
      locationId: branches[1],
      createdAt: new Date(start - 86_400_000),
    });
    const list = async (at?: string[]) =>
      Object.fromEntries(
        (
          await new CustomerService(prisma).findAll(tenantId, undefined, 50, at)
        ).items.map((c: any) => [c.name, c]),
      );
    const all = await list();
    expect(all.Regular).toMatchObject({
      totalVisits: 4,
      avgWaitMinutes: '15 min',
      lastVisitLabel: '3d ago',
    });
    expect(all['Never came']).toMatchObject({
      id: never.id,
      totalVisits: 0,
      avgWaitMinutes: '—',
      lastVisitLabel: '—',
    });
    expect((await list([branches[1]])).Regular.totalVisits).toBe(1);
  });

  describe('asking for a payment', () => {
    const asked = async () =>
      (await service.listRequests(owner)) as { id: string; amount: number }[];

    it('stays open until it is paid, and is not a payment itself', async () => {
      const visit = await visitOf((await person('Asked')).id);
      const before = (await service.listPayments(owner, {})).pagination.total;
      const link = await service.payLink(owner, visit.id);
      const again = await service.payLink(owner, visit.id);
      expect(again.url).toBe(link.url);
      expect((await service.listPayments(owner, {})).pagination.total).toBe(
        before,
      );
      const id = link.url.split('/').pop();
      expect(await asked()).toEqual([
        expect.objectContaining({ id, amount: 34500, url: link.url }),
      ]);
      expect(await service.getPublicPayment(id)).toMatchObject({
        id,
        visitId: visit.id,
        amount: 34500,
        isPayable: true,
        isSettled: false,
        customer: { name: 'Asked' },
      });

      await service.recordManualPayment(tenantId, visit.id, 10000, 'CASH');
      expect(await asked()).toEqual([
        expect.objectContaining({ id, amount: 24500 }),
      ]);
      expect((await service.getPublicPayment(id)).amount).toBe(24500);

      await service.recordManualPayment(tenantId, visit.id, 24500, 'EFT');
      expect(await asked()).toEqual([]);
      expect(await service.getPublicPayment(id)).toMatchObject({
        isPayable: false,
        isSettled: true,
      });
      const row = await prisma.paymentRequest.findUniqueOrThrow({
        where: { id },
      });
      expect(row).toMatchObject({ askedById: 'u1', paidAt: expect.any(Date) });
    });

    it('takes no money once it is withdrawn or the visit is called off', async () => {
      const visit = await visitOf((await person('Changed')).id);
      const first = (await service.payLink(owner, visit.id)).url
        .split('/')
        .pop();
      await service.withdrawRequest(tenantId, first);
      expect((await service.getPublicPayment(first)).isPayable).toBe(false);
      await expect(service.withdrawRequest(tenantId, first)).rejects.toThrow();
      await expect(
        service.withdrawRequest('another-business', first),
      ).rejects.toThrow();

      const second = (await service.payLink(owner, visit.id)).url
        .split('/')
        .pop();
      expect(second).not.toBe(first);
      await prisma.$transaction((tx) => closeVisit(tx, visit, 'CANCELLED'));
      expect((await service.getPublicPayment(second)).isPayable).toBe(false);
      expect(await asked()).toEqual([]);
    });

    it('believes only a payment that really came in', async () => {
      const visit = await visitOf((await person('Card')).id);
      const id = (await service.payLink(owner, visit.id)).url.split('/').pop();
      await expect(service.completePaymentPublic(id)).rejects.toThrow();
      await expect(
        service.completePaymentPublic(id, { settledByPaymentId: randomUUID() }),
      ).rejects.toThrow('not verified');
    });
  });
});
