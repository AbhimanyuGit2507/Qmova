import { BookingRulesHooksService } from '../booking-rules-hooks.service';

const start = new Date('2026-03-10T10:00:00Z');
const hoursBefore = (h: number) => new Date(start.getTime() - h * 3_600_000);

const appt = (over: Record<string, unknown> = {}) => ({
  id: 'a1',
  tenantId: 't1',
  customerId: 'c1',
  serviceId: 's1',
  locationId: 'l1',
  staffId: 'st1',
  scheduledStart: start,
  scheduledEnd: new Date(start.getTime() + 30 * 60_000),
  status: 'CANCELLED',
  ...over,
});

const policyRow = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  serviceId: null,
  freeCancelWindowHours: 24,
  lateCancelFeeType: 'PERCENT',
  lateCancelFeeValue: 50,
  noShowFeeType: 'FIXED',
  noShowFeeValue: 3000,
  depositPercent: 0,
  isActive: true,
  updatedAt: new Date(),
  ...over,
});

function build() {
  const prisma: any = {
    service: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ basePrice: 10_000, priceCurrency: 'ZAR' }),
    },
    appointment: { findMany: jest.fn().mockResolvedValue([]) },
    cancellationPolicy: { findMany: jest.fn().mockResolvedValue([]) },
    waitlistEntry: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const policies: any = { resolve: jest.fn().mockResolvedValue(policyRow()) };
  const charges: any = {
    recordSystemFee: jest
      .fn()
      .mockResolvedValue({ charge: { id: 'ch1' }, created: true }),
  };
  const offers: any = { offerFreedSlot: jest.fn().mockResolvedValue(null) };
  const hooks = new BookingRulesHooksService(prisma, policies, charges, offers);
  return { prisma, policies, charges, offers, hooks };
}

describe('BookingRulesHooksService.onAppointmentClosed', () => {
  it('ignores statuses other than CANCELLED and NO_SHOW', async () => {
    const { hooks, charges, offers } = build();
    const r = await hooks.onAppointmentClosed(appt({ status: 'COMPLETED' }));
    expect(r).toEqual({ feeRecorded: false, offered: false });
    expect(charges.recordSystemFee).not.toHaveBeenCalled();
    expect(offers.offerFreedSlot).not.toHaveBeenCalled();
  });

  it('records a PENDING late-cancellation fee inside the window', async () => {
    const { hooks, charges } = build();
    const r = await hooks.onAppointmentClosed(appt(), {
      previousStatus: 'SCHEDULED',
      occurredAt: hoursBefore(2),
    });
    expect(r.feeRecorded).toBe(true);
    expect(charges.recordSystemFee).toHaveBeenCalledWith('t1', {
      appointmentId: 'a1',
      customerId: 'c1',
      kind: 'CANCELLATION_FEE',
      amount: 5000,
      currency: 'ZAR',
      reason: expect.stringContaining('Late cancellation'),
    });
  });

  it('records nothing when cancelled inside the free window', async () => {
    const { hooks, charges } = build();
    const r = await hooks.onAppointmentClosed(appt(), {
      occurredAt: hoursBefore(48),
    });
    expect(r.feeRecorded).toBe(false);
    expect(charges.recordSystemFee).not.toHaveBeenCalled();
  });

  it('records the no-show fee', async () => {
    const { hooks, charges } = build();
    await hooks.onAppointmentClosed(appt({ status: 'NO_SHOW' }), {
      previousStatus: 'CONFIRMED',
      occurredAt: new Date(start.getTime() + 20 * 60_000),
    });
    expect(charges.recordSystemFee).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({ kind: 'NO_SHOW_FEE', amount: 3000 }),
    );
  });

  it('owes no fee for a booking that was never confirmed', async () => {
    const { hooks, charges } = build();
    await hooks.onAppointmentClosed(appt(), {
      previousStatus: 'PENDING_APPROVAL',
      occurredAt: hoursBefore(1),
    });
    expect(charges.recordSystemFee).not.toHaveBeenCalled();
  });

  it('records nothing when the business has no active policy', async () => {
    const { hooks, policies, charges } = build();
    policies.resolve.mockResolvedValue(null);
    const r = await hooks.onAppointmentClosed(appt(), {
      occurredAt: hoursBefore(1),
    });
    expect(r.feeRecorded).toBe(false);
    expect(charges.recordSystemFee).not.toHaveBeenCalled();
  });

  it('does not report a fee that already existed', async () => {
    const { hooks, charges } = build();
    charges.recordSystemFee.mockResolvedValue({
      charge: { id: 'old' },
      created: false,
    });
    const r = await hooks.onAppointmentClosed(appt(), {
      occurredAt: hoursBefore(1),
    });
    expect(r.feeRecorded).toBe(false);
  });

  it('still offers the slot when fee evaluation throws, and never throws itself', async () => {
    const { hooks, charges, offers } = build();
    charges.recordSystemFee.mockRejectedValue(new Error('db down'));
    offers.offerFreedSlot.mockResolvedValue({ id: 'o1' });
    const r = await hooks.onAppointmentClosed(appt(), {
      occurredAt: hoursBefore(1),
    });
    expect(r).toEqual({ feeRecorded: false, offered: true });
  });

  it('survives a waitlist failure', async () => {
    const { hooks, offers } = build();
    offers.offerFreedSlot.mockRejectedValue(new Error('boom'));
    await expect(
      hooks.onAppointmentClosed(appt(), { occurredAt: hoursBefore(1) }),
    ).resolves.toEqual({ feeRecorded: true, offered: false });
  });

  it('offers the freed slot with the cancelling customer excluded and the real current time', async () => {
    const { hooks, offers } = build();
    const now = new Date('2026-03-09T09:00:00Z');
    await hooks.onAppointmentClosed(appt(), {
      now,
      occurredAt: new Date('2026-03-09T08:00:00Z'),
    });
    expect(offers.offerFreedSlot).toHaveBeenCalledWith(
      {
        tenantId: 't1',
        sourceAppointmentId: 'a1',
        serviceId: 's1',
        locationId: 'l1',
        staffId: 'st1',
        start,
        end: new Date(start.getTime() + 30 * 60_000),
        cancelledCustomerId: 'c1',
      },
      now,
    );
  });
});

describe('BookingRulesHooksService.reconcileRecentlyClosed', () => {
  it('does nothing when no business uses policies or waitlists', async () => {
    const { hooks, prisma } = build();
    expect(await hooks.reconcileRecentlyClosed()).toBe(0);
    expect(prisma.appointment.findMany).not.toHaveBeenCalled();
  });

  it('only looks at opted-in businesses and uses updatedAt as the cancel time', async () => {
    const { hooks, prisma, charges } = build();
    prisma.cancellationPolicy.findMany.mockResolvedValue([{ tenantId: 't1' }]);
    prisma.waitlistEntry.findMany.mockResolvedValue([{ tenantId: 't1' }]);
    prisma.appointment.findMany.mockResolvedValue([
      { ...appt(), updatedAt: hoursBefore(1), visits: [] },
    ]);
    const acted = await hooks.reconcileRecentlyClosed(new Date());
    expect(acted).toBe(1);
    expect(prisma.appointment.findMany.mock.calls[0][0].where).toMatchObject({
      tenantId: { in: ['t1'] },
      status: { in: ['CANCELLED', 'NO_SHOW'] },
      visits: { some: {} },
    });
    expect(charges.recordSystemFee).toHaveBeenCalledTimes(1);
  });
});
