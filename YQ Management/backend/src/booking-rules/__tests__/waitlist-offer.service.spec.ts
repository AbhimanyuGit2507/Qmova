import { ConflictException } from '@nestjs/common';
import { WaitlistOfferService } from '../waitlist-offer.service';

jest.mock('../slot-availability', () => ({
  slotHasCapacity: jest.fn().mockResolvedValue(true),
}));
import { slotHasCapacity } from '../slot-availability';

const now = new Date('2026-03-10T08:00:00Z');
const slot = {
  tenantId: 't1',
  sourceAppointmentId: 'a-cancelled',
  serviceId: 's1',
  locationId: 'l1',
  staffId: 'st1',
  start: new Date('2026-03-10T14:00:00Z'),
  end: new Date('2026-03-10T14:30:00Z'),
  cancelledCustomerId: 'c-cancelled',
};

const entry = (
  id: string,
  customerId: string,
  createdAt: string,
  over = {},
) => ({
  id,
  tenantId: 't1',
  customerId,
  serviceId: 's1',
  locationId: 'l1',
  staffId: null,
  windowStart: null,
  windowEnd: null,
  status: 'WAITING',
  createdAt: new Date(createdAt),
  ...over,
});

const customer = (id: string, over = {}) => ({
  id,
  name: `Name ${id}`,
  phone: '+27123',
  email: `${id}@example.com`,
  isBlocked: false,
  ...over,
});

function build() {
  const prisma: any = {
    service: {
      findFirst: jest.fn().mockResolvedValue({ id: 's1', name: 'Consult' }),
    },
    waitlistEntry: {
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    waitlistOffer: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    customer: { findMany: jest.fn().mockResolvedValue([]) },
    appointment: { findFirst: jest.fn().mockResolvedValue(null) },
    location: {
      findFirst: jest.fn().mockResolvedValue({
        name: 'Main',
        address: null,
        timezone: 'Africa/Johannesburg',
      }),
    },
  };
  prisma.$executeRaw = jest.fn();
  prisma.$transaction = jest.fn((fn: any) => fn(prisma));
  const orchestrator: any = { dispatch: jest.fn().mockResolvedValue({}) };
  const service = new WaitlistOfferService(prisma, orchestrator);
  return { prisma, orchestrator, service };
}

beforeEach(() => {
  (slotHasCapacity as jest.Mock).mockResolvedValue(true);
});

const flush = () => new Promise((r) => setImmediate(r));

describe('WaitlistOfferService.offerFreedSlot', () => {
  it('offers the slot to the customer who has waited longest and notifies them', async () => {
    const { service, prisma, orchestrator } = build();
    prisma.waitlistEntry.findMany.mockResolvedValue([
      entry('late', 'c2', '2026-03-05T10:00:00Z'),
      entry('early', 'c1', '2026-03-01T10:00:00Z'),
    ]);
    prisma.customer.findMany.mockResolvedValue([
      customer('c1'),
      customer('c2'),
    ]);
    prisma.waitlistOffer.create.mockImplementation(async ({ data }: any) => ({
      id: 'o1',
      ...data,
      slotStart: data.slotStart,
    }));

    const offer = await service.offerFreedSlot(slot, now);
    await flush();

    expect(offer?.entryId).toBe('early');
    // entry is claimed WAITING -> OFFERED, scoped to the tenant
    expect(prisma.waitlistEntry.updateMany).toHaveBeenCalledWith({
      where: { id: 'early', tenantId: 't1', status: 'WAITING' },
      data: { status: 'OFFERED' },
    });
    const data = prisma.waitlistOffer.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      tenantId: 't1',
      sourceAppointmentId: 'a-cancelled',
      slotStart: slot.start,
    });
    // expires an hour from now (the slot is far enough away)
    expect(data.expiresAt.toISOString()).toBe('2026-03-10T09:00:00.000Z');
    expect(orchestrator.dispatch).toHaveBeenCalledWith(
      't1',
      'WAITLIST_OFFER',
      expect.objectContaining({
        id: 'o1',
        customerEmail: 'c1@example.com',
        serviceName: 'Consult',
      }),
      expect.objectContaining({
        message: expect.stringContaining('16:00'), // 14:00Z in Johannesburg
      }),
    );
  });

  it('only looks at waiting entries for the same tenant, service and location', async () => {
    const { service, prisma } = build();
    await service.offerFreedSlot(slot, now);
    expect(prisma.waitlistEntry.findMany.mock.calls[0][0].where).toEqual({
      tenantId: 't1',
      status: 'WAITING',
      serviceId: 's1',
      locationId: 'l1',
    });
  });

  it('never offers the slot back to the customer who cancelled it', async () => {
    const { service, prisma } = build();
    prisma.waitlistEntry.findMany.mockResolvedValue([
      entry('self', 'c-cancelled', '2026-03-01T10:00:00Z'),
    ]);
    prisma.customer.findMany.mockResolvedValue([customer('c-cancelled')]);
    expect(await service.offerFreedSlot(slot, now)).toBeNull();
    expect(prisma.waitlistOffer.create).not.toHaveBeenCalled();
  });

  it('skips blocked customers and takes the next one', async () => {
    const { service, prisma } = build();
    prisma.waitlistEntry.findMany.mockResolvedValue([
      entry('blocked', 'c1', '2026-03-01T10:00:00Z'),
      entry('ok', 'c2', '2026-03-02T10:00:00Z'),
    ]);
    prisma.customer.findMany.mockResolvedValue([
      customer('c1', { isBlocked: true }),
      customer('c2'),
    ]);
    prisma.waitlistOffer.create.mockImplementation(async ({ data }: any) => ({
      id: 'o1',
      ...data,
    }));
    const offer = await service.offerFreedSlot(slot, now);
    expect(offer?.entryId).toBe('ok');
  });

  it('makes no offer when the slot has already been taken', async () => {
    const { service, prisma } = build();
    (slotHasCapacity as jest.Mock).mockResolvedValue(false);
    expect(await service.offerFreedSlot(slot, now)).toBeNull();
    expect(prisma.waitlistEntry.findMany).not.toHaveBeenCalled();
  });

  it('makes no offer for a slot that is too soon or in the past, without touching the database', async () => {
    const { service, prisma } = build();
    const soon = {
      ...slot,
      start: new Date(now.getTime() + 5 * 60_000),
      end: new Date(now.getTime() + 35 * 60_000),
    };
    expect(await service.offerFreedSlot(soon, now)).toBeNull();
    expect(prisma.service.findFirst).not.toHaveBeenCalled();
  });

  it('does not offer twice to an entry that already had this slot', async () => {
    const { service, prisma } = build();
    prisma.waitlistEntry.findMany.mockResolvedValue([
      entry('e1', 'c1', '2026-03-01T10:00:00Z'),
    ]);
    prisma.customer.findMany.mockResolvedValue([customer('c1')]);
    prisma.waitlistOffer.findMany.mockResolvedValue([{ entryId: 'e1' }]);
    expect(await service.offerFreedSlot(slot, now)).toBeNull();
  });

  it('moves on when another request claimed the entry first', async () => {
    const { service, prisma } = build();
    prisma.waitlistEntry.findMany.mockResolvedValue([
      entry('e1', 'c1', '2026-03-01T10:00:00Z'),
      entry('e2', 'c2', '2026-03-02T10:00:00Z'),
    ]);
    prisma.customer.findMany.mockResolvedValue([
      customer('c1'),
      customer('c2'),
    ]);
    prisma.waitlistEntry.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });
    prisma.waitlistOffer.create.mockImplementation(async ({ data }: any) => ({
      id: 'o1',
      ...data,
    }));
    const offer = await service.offerFreedSlot(slot, now);
    expect(offer?.entryId).toBe('e2');
  });

  it('returns the offer even if sending the notification fails', async () => {
    const { service, prisma, orchestrator } = build();
    orchestrator.dispatch.mockRejectedValue(new Error('smtp down'));
    prisma.waitlistEntry.findMany.mockResolvedValue([
      entry('e1', 'c1', '2026-03-01T10:00:00Z'),
    ]);
    prisma.customer.findMany.mockResolvedValue([customer('c1')]);
    prisma.waitlistOffer.create.mockImplementation(async ({ data }: any) => ({
      id: 'o1',
      ...data,
    }));
    const offer = await service.offerFreedSlot(slot, now);
    await flush();
    expect(offer?.id).toBe('o1');
  });

  it('does not notify a customer with no contact details', async () => {
    const { service, prisma, orchestrator } = build();
    prisma.waitlistEntry.findMany.mockResolvedValue([
      entry('e1', 'c1', '2026-03-01T10:00:00Z'),
    ]);
    prisma.customer.findMany.mockResolvedValue([
      customer('c1', { phone: null, email: null }),
    ]);
    prisma.waitlistOffer.create.mockImplementation(async ({ data }: any) => ({
      id: 'o1',
      ...data,
    }));
    await service.offerFreedSlot(slot, now);
    await flush();
    expect(orchestrator.dispatch).not.toHaveBeenCalled();
  });
});

describe('WaitlistOfferService.expireDue / decline', () => {
  const pendingOffer = {
    id: 'o1',
    tenantId: 't1',
    entryId: 'e1',
    sourceAppointmentId: 'a-cancelled',
    serviceId: 's1',
    locationId: 'l1',
    staffId: 'st1',
    slotStart: slot.start,
    slotEnd: slot.end,
    status: 'PENDING',
    expiresAt: new Date('2026-03-10T07:00:00Z'),
  };

  it('expires an overdue offer, puts the customer back in line and passes the slot on', async () => {
    const { service, prisma } = build();
    prisma.waitlistOffer.findMany
      .mockResolvedValueOnce([{ id: 'o1', tenantId: 't1' }]) // due
      .mockResolvedValueOnce([{ entryId: 'e1' }]); // previous offers for the slot
    prisma.waitlistOffer.findFirst.mockResolvedValue(pendingOffer);
    prisma.appointment.findFirst.mockResolvedValue({
      customerId: 'c-cancelled',
    });
    prisma.waitlistEntry.findMany.mockResolvedValue([
      entry('e1', 'c1', '2026-03-01T10:00:00Z'),
      entry('e2', 'c2', '2026-03-02T10:00:00Z'),
    ]);
    prisma.customer.findMany.mockResolvedValue([
      customer('c1'),
      customer('c2'),
    ]);
    prisma.waitlistOffer.create.mockImplementation(async ({ data }: any) => ({
      id: 'o2',
      ...data,
    }));

    const expired = await service.expireDue(now);

    expect(expired).toBe(1);
    expect(prisma.waitlistOffer.updateMany).toHaveBeenCalledWith({
      where: { id: 'o1', tenantId: 't1', status: 'PENDING' },
      data: { status: 'EXPIRED', respondedAt: now },
    });
    expect(prisma.waitlistEntry.updateMany).toHaveBeenCalledWith({
      where: { id: 'e1', tenantId: 't1', status: 'OFFERED' },
      data: { status: 'WAITING' },
    });
    // the expired entry is not offered the same slot again; the next one is
    expect(prisma.waitlistOffer.create.mock.calls[0][0].data.entryId).toBe(
      'e2',
    );
  });

  it('does nothing for an offer that was answered in the meantime', async () => {
    const { service, prisma } = build();
    prisma.waitlistOffer.findMany.mockResolvedValue([
      { id: 'o1', tenantId: 't1' },
    ]);
    prisma.waitlistOffer.findFirst.mockResolvedValue(pendingOffer);
    prisma.waitlistOffer.updateMany.mockResolvedValue({ count: 0 });
    expect(await service.expireDue(now)).toBe(0);
    expect(prisma.waitlistOffer.create).not.toHaveBeenCalled();
  });

  it('marks waiting entries whose window is over as expired', async () => {
    const { service, prisma } = build();
    prisma.waitlistOffer.findMany.mockResolvedValue([]);
    await service.expireDue(now);
    expect(prisma.waitlistEntry.updateMany).toHaveBeenCalledWith({
      where: { status: 'WAITING', windowEnd: { lt: now } },
      data: { status: 'EXPIRED' },
    });
  });

  it('decline rejects an offer that is no longer open', async () => {
    const { service, prisma } = build();
    prisma.waitlistOffer.findFirst.mockResolvedValue(pendingOffer);
    prisma.waitlistOffer.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.decline('t1', 'o1', now)).rejects.toThrow(
      ConflictException,
    );
  });
});
