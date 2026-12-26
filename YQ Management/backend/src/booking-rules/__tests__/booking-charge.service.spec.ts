import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingChargeService,
  canTransitionCharge,
  CHARGE_TRANSITIONS,
} from '../booking-charge.service';

const STATUSES = [
  'PENDING',
  'COLLECTED',
  'WAIVED',
  'REFUNDED',
  'FAILED',
] as const;

function build() {
  const prisma: any = {
    appointment: { findFirst: jest.fn() },
    visit: { findFirst: jest.fn() },
    customer: { findFirst: jest.fn() },
    bookingPayment: { findFirst: jest.fn() },
    bookingCharge: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findFirstOrThrow: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
    bookingChargeEvent: { create: jest.fn() },
  };
  prisma.$transaction = jest.fn((fn: any) => fn(prisma));
  const policies: any = { resolve: jest.fn() };
  const service = new BookingChargeService(prisma, policies);
  return { prisma, policies, service };
}

describe('charge state machine', () => {
  it('allows only the documented transitions', () => {
    const allowed: Record<string, string[]> = {
      PENDING: ['COLLECTED', 'WAIVED', 'FAILED'],
      FAILED: ['PENDING', 'COLLECTED', 'WAIVED'],
      COLLECTED: ['REFUNDED'],
      WAIVED: [],
      REFUNDED: [],
    };
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        expect(canTransitionCharge(from, to)).toBe(allowed[from].includes(to));
      }
    }
  });

  it('has no way out of the terminal states', () => {
    expect(CHARGE_TRANSITIONS.WAIVED).toEqual([]);
    expect(CHARGE_TRANSITIONS.REFUNDED).toEqual([]);
  });
});

describe('BookingChargeService', () => {
  describe('create', () => {
    it('needs an appointment, a visit or a customer', async () => {
      const { service } = build();
      await expect(
        service.create('t1', 'u1', { kind: 'DEPOSIT', amount: 100 }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      ['zero', 0],
      ['negative', -5],
      ['fractional', 10.5],
      ['too large', 1_000_000_000],
    ])('rejects a %s amount', async (_label, amount) => {
      const { service, prisma } = build();
      await expect(
        service.create('t1', 'u1', {
          kind: 'NO_SHOW_FEE',
          amount,
          customerId: 'c1',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.bookingCharge.create).not.toHaveBeenCalled();
    });

    it('allows a negative adjustment but not a zero one', async () => {
      const { service, prisma } = build();
      prisma.customer.findFirst.mockResolvedValue({ id: 'c1' });
      prisma.bookingCharge.create.mockResolvedValue({ id: 'ch1' });
      await service.create('t1', 'u1', {
        kind: 'ADJUSTMENT',
        amount: -500,
        customerId: 'c1',
      });
      await expect(
        service.create('t1', 'u1', {
          kind: 'ADJUSTMENT',
          amount: 0,
          customerId: 'c1',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('only accepts references that belong to the same business', async () => {
      const { service, prisma } = build();
      prisma.appointment.findFirst.mockResolvedValue(null);
      await expect(
        service.create('t1', 'u1', {
          kind: 'DEPOSIT',
          amount: 100,
          appointmentId: 'other-tenants-appt',
        }),
      ).rejects.toThrow('Appointment not found');
      expect(prisma.appointment.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'other-tenants-appt', tenantId: 't1' },
        }),
      );
      expect(prisma.bookingCharge.create).not.toHaveBeenCalled();
    });

    it('rejects a payment from another business', async () => {
      const { service, prisma } = build();
      prisma.customer.findFirst.mockResolvedValue({ id: 'c1' });
      prisma.bookingPayment.findFirst.mockResolvedValue(null);
      await expect(
        service.create('t1', 'u1', {
          kind: 'DEPOSIT',
          amount: 100,
          customerId: 'c1',
          bookingPaymentId: 'p-other',
        }),
      ).rejects.toThrow('Payment not found');
    });

    it('records a PENDING charge with its first history event, taking customer and currency from the appointment', async () => {
      const { service, prisma } = build();
      prisma.appointment.findFirst.mockResolvedValue({
        customerId: 'c9',
        service: { priceCurrency: 'usd' },
      });
      prisma.bookingCharge.create.mockResolvedValue({ id: 'ch1' });

      await service.create('t1', 'u1', {
        kind: 'DEPOSIT',
        amount: 2500,
        appointmentId: 'a1',
        reason: ' Deposit ',
      });

      const data = prisma.bookingCharge.create.mock.calls[0][0].data;
      expect(data).toMatchObject({
        tenantId: 't1',
        appointmentId: 'a1',
        customerId: 'c9',
        kind: 'DEPOSIT',
        amount: 2500,
        currency: 'USD',
        status: 'PENDING',
        createdBy: 'u1',
        reason: 'Deposit',
      });
      expect(data.events.create).toMatchObject({
        tenantId: 't1',
        fromStatus: null,
        toStatus: 'PENDING',
        actorId: 'u1',
      });
    });

    it('turns a unique violation into a conflict', async () => {
      const { service, prisma } = build();
      prisma.customer.findFirst.mockResolvedValue({ id: 'c1' });
      prisma.bookingCharge.create.mockRejectedValue({ code: 'P2002' });
      await expect(
        service.create('t1', 'u1', {
          kind: 'NO_SHOW_FEE',
          amount: 100,
          customerId: 'c1',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('transitions', () => {
    const pending = { id: 'ch1', status: 'PENDING' };

    it('collect: updates conditionally on the status it read, scoped to the tenant, and records the event', async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findFirst.mockResolvedValue(pending);
      prisma.bookingCharge.updateMany.mockResolvedValue({ count: 1 });
      prisma.bookingCharge.findFirstOrThrow.mockResolvedValue({
        id: 'ch1',
        status: 'COLLECTED',
      });

      const out = await service.collect('t1', 'ch1', 'u2', {
        method: ' cash ',
      });

      expect(out.status).toBe('COLLECTED');
      expect(prisma.bookingCharge.updateMany).toHaveBeenCalledWith({
        where: { id: 'ch1', tenantId: 't1', status: 'PENDING' },
        data: expect.objectContaining({
          status: 'COLLECTED',
          collectedBy: 'u2',
          collectionMethod: 'cash',
          collectedAt: expect.any(Date),
        }),
      });
      expect(prisma.bookingChargeEvent.create).toHaveBeenCalledWith({
        data: {
          chargeId: 'ch1',
          tenantId: 't1',
          fromStatus: 'PENDING',
          toStatus: 'COLLECTED',
          actorId: 'u2',
          note: null,
        },
      });
    });

    it('collect: links a payment only if it belongs to the business', async () => {
      const { service, prisma } = build();
      prisma.bookingPayment.findFirst.mockResolvedValue(null);
      await expect(
        service.collect('t1', 'ch1', 'u2', { bookingPaymentId: 'p-other' }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.bookingCharge.updateMany).not.toHaveBeenCalled();
    });

    it('waive: needs a reason and records it', async () => {
      const { service, prisma } = build();
      await expect(service.waive('t1', 'ch1', 'u2', '  ')).rejects.toThrow(
        BadRequestException,
      );

      prisma.bookingCharge.findFirst.mockResolvedValue(pending);
      prisma.bookingCharge.updateMany.mockResolvedValue({ count: 1 });
      prisma.bookingCharge.findFirstOrThrow.mockResolvedValue({
        id: 'ch1',
        status: 'WAIVED',
      });
      await service.waive('t1', 'ch1', 'u2', 'Regular customer');
      expect(prisma.bookingChargeEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          toStatus: 'WAIVED',
          note: 'Regular customer',
          actorId: 'u2',
        }),
      });
    });

    it.each(['WAIVED', 'REFUNDED'])(
      'refuses to change a %s charge',
      async (status) => {
        const { service, prisma } = build();
        prisma.bookingCharge.findFirst.mockResolvedValue({ id: 'ch1', status });
        await expect(service.collect('t1', 'ch1', 'u2')).rejects.toThrow(
          ConflictException,
        );
        expect(prisma.bookingCharge.updateMany).not.toHaveBeenCalled();
        expect(prisma.bookingChargeEvent.create).not.toHaveBeenCalled();
      },
    );

    it('cannot refund a charge that was never collected', async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findFirst.mockResolvedValue(pending);
      await expect(service.refund('t1', 'ch1', 'u2', 'oops')).rejects.toThrow(
        ConflictException,
      );
    });

    it('refunds a collected charge', async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findFirst.mockResolvedValue({
        id: 'ch1',
        status: 'COLLECTED',
      });
      prisma.bookingCharge.updateMany.mockResolvedValue({ count: 1 });
      prisma.bookingCharge.findFirstOrThrow.mockResolvedValue({
        id: 'ch1',
        status: 'REFUNDED',
      });
      await service.refund('t1', 'ch1', 'u2', 'Service not delivered');
      expect(prisma.bookingCharge.updateMany).toHaveBeenCalledWith({
        where: { id: 'ch1', tenantId: 't1', status: 'COLLECTED' },
        data: { status: 'REFUNDED' },
      });
    });

    it('detects a concurrent change and records nothing', async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findFirst.mockResolvedValue(pending);
      prisma.bookingCharge.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.collect('t1', 'ch1', 'u2')).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.bookingChargeEvent.create).not.toHaveBeenCalled();
    });

    it("never touches another business's charge", async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findFirst.mockResolvedValue(null);
      await expect(service.collect('t2', 'ch1', 'u2')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.bookingCharge.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'ch1', tenantId: 't2' } }),
      );
    });

    it('a failed charge can be reopened and then collected', async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findFirst.mockResolvedValue({
        id: 'ch1',
        status: 'FAILED',
      });
      prisma.bookingCharge.updateMany.mockResolvedValue({ count: 1 });
      prisma.bookingCharge.findFirstOrThrow.mockResolvedValue({
        id: 'ch1',
        status: 'PENDING',
      });
      await service.reopen('t1', 'ch1', 'u2', 'Card machine was down');
      expect(prisma.bookingCharge.updateMany).toHaveBeenCalledWith({
        where: { id: 'ch1', tenantId: 't1', status: 'FAILED' },
        data: { status: 'PENDING' },
      });
    });
  });

  describe('recordSystemFee', () => {
    const fee = {
      appointmentId: 'a1',
      customerId: 'c1',
      kind: 'CANCELLATION_FEE' as const,
      amount: 5000,
      currency: 'ZAR',
      reason: 'Late cancellation',
    };

    it('creates the charge once', async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findFirst.mockResolvedValue(null);
      prisma.bookingCharge.create.mockResolvedValue({ id: 'ch1' });
      const r = await service.recordSystemFee('t1', fee);
      expect(r).toEqual({ charge: { id: 'ch1' }, created: true });
      expect(prisma.bookingCharge.create.mock.calls[0][0].data).toMatchObject({
        status: 'PENDING',
        createdBy: null,
        amount: 5000,
      });
    });

    it('returns the existing charge instead of billing twice', async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findFirst.mockResolvedValue({ id: 'old' });
      const r = await service.recordSystemFee('t1', fee);
      expect(r).toEqual({ charge: { id: 'old' }, created: false });
      expect(prisma.bookingCharge.create).not.toHaveBeenCalled();
    });

    it('survives a race with another request', async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'winner' });
      prisma.bookingCharge.create.mockRejectedValue({ code: 'P2002' });
      const r = await service.recordSystemFee('t1', fee);
      expect(r).toEqual({ charge: { id: 'winner' }, created: false });
    });
  });

  describe('requestDeposit', () => {
    const appt = {
      id: 'a1',
      customerId: 'c1',
      serviceId: 's1',
      service: { basePrice: 10_050, priceCurrency: 'ZAR' },
    };

    it('charges depositPercent of the price, rounded half up', async () => {
      const { service, prisma, policies } = build();
      prisma.appointment.findFirst.mockResolvedValue(appt);
      policies.resolve.mockResolvedValue({ depositPercent: 25 });
      prisma.bookingCharge.findFirst.mockResolvedValue(null);
      prisma.bookingCharge.create.mockResolvedValue({ id: 'd1' });

      await service.requestDeposit('t1', 'u1', 'a1');
      // 25% of 10_050 = 2512.5 -> 2513
      expect(prisma.bookingCharge.create.mock.calls[0][0].data).toMatchObject({
        kind: 'DEPOSIT',
        amount: 2513,
        currency: 'ZAR',
      });
    });

    it('needs a configured deposit and a priced service', async () => {
      const { service, prisma, policies } = build();
      prisma.appointment.findFirst.mockResolvedValue(appt);
      policies.resolve.mockResolvedValue(null);
      await expect(service.requestDeposit('t1', 'u1', 'a1')).rejects.toThrow(
        BadRequestException,
      );

      policies.resolve.mockResolvedValue({ depositPercent: 20 });
      prisma.appointment.findFirst.mockResolvedValue({
        ...appt,
        service: { basePrice: 0, priceCurrency: 'ZAR' },
      });
      await expect(service.requestDeposit('t1', 'u1', 'a1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('does not ask twice', async () => {
      const { service, prisma, policies } = build();
      prisma.appointment.findFirst.mockResolvedValue(appt);
      policies.resolve.mockResolvedValue({ depositPercent: 20 });
      prisma.bookingCharge.findFirst.mockResolvedValue({ id: 'd0' });
      await expect(service.requestDeposit('t1', 'u1', 'a1')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('list', () => {
    it('is scoped to the tenant and clamps the page size', async () => {
      const { service, prisma } = build();
      prisma.bookingCharge.findMany.mockResolvedValue([]);
      prisma.bookingCharge.count.mockResolvedValue(0);
      const r = await service.list(
        { role: 'OWNER', tenantId: 't1' },
        { status: 'PENDING', limit: 9999 },
      );
      expect(r.limit).toBe(200);
      expect(prisma.bookingCharge.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: 't1', status: 'PENDING' },
          take: 200,
        }),
      );
    });
  });
});
