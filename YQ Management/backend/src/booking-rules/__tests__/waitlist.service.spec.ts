import { BadRequestException, ConflictException } from '@nestjs/common';
import { WaitlistService } from '../waitlist.service';

const owned = () => jest.fn().mockResolvedValue({ id: 'x' });

function build() {
  const prisma: any = {
    customer: { findFirst: owned() },
    location: { findFirst: owned() },
    service: { findFirst: owned() },
    staff: { findFirst: owned() },
    waitlistEntry: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'e1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    waitlistOffer: {
      findFirst: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const appointments: any = {
    create: jest.fn().mockResolvedValue({ id: 'appt1' }),
  };
  const offers: any = {
    list: jest.fn(),
    decline: jest.fn(),
    cancelOffersForEntry: jest.fn(),
  };
  return {
    prisma,
    appointments,
    offers,
    service: new WaitlistService(prisma, appointments, offers),
  };
}

const future = (h: number) =>
  new Date(Date.now() + h * 3_600_000).toISOString();

describe('WaitlistService.createEntry', () => {
  const base = { serviceId: 's1', locationId: 'l1', customerId: 'c1' };

  it('creates a WAITING entry scoped to the tenant', async () => {
    const { service, prisma } = build();
    await service.createEntry('t1', 'u1', {
      ...base,
      windowStart: future(1),
      windowEnd: future(48),
      notes: ' prefers mornings ',
    });
    expect(prisma.customer.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'c1', tenantId: 't1' } }),
    );
    expect(prisma.waitlistEntry.create.mock.calls[0][0].data).toMatchObject({
      tenantId: 't1',
      customerId: 'c1',
      createdBy: 'u1',
      notes: 'prefers mornings',
    });
  });

  it('rejects references from another business', async () => {
    const { service, prisma } = build();
    prisma.service.findFirst.mockResolvedValue(null);
    await expect(service.createEntry('t1', 'u1', base)).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.waitlistEntry.create).not.toHaveBeenCalled();
  });

  it('rejects an inverted or already-finished window', async () => {
    const { service } = build();
    await expect(
      service.createEntry('t1', 'u1', {
        ...base,
        windowStart: future(5),
        windowEnd: future(2),
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.createEntry('t1', 'u1', { ...base, windowEnd: future(-2) }),
    ).rejects.toThrow('already passed');
  });

  it('does not add the same customer twice for a service and location', async () => {
    const { service, prisma } = build();
    prisma.waitlistEntry.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(service.createEntry('t1', 'u1', base)).rejects.toThrow(
      ConflictException,
    );
  });
});

describe('WaitlistService.acceptOffer', () => {
  const open = (over: Record<string, unknown> = {}) => ({
    id: 'o1',
    entryId: 'e1',
    status: 'PENDING',
    expiresAt: new Date(Date.now() + 30 * 60_000),
    serviceId: 's1',
    locationId: 'l1',
    staffId: 'st1',
    slotStart: new Date('2026-03-10T14:00:00Z'),
    slotEnd: new Date('2026-03-10T14:30:00Z'),
    entry: { customerId: 'c1' },
    ...over,
  });

  it('claims the offer, books through AppointmentService.create and marks the entry BOOKED', async () => {
    const { service, prisma, appointments } = build();
    prisma.waitlistOffer.findFirst.mockResolvedValue(open());

    const r = await service.acceptOffer('t1', 'o1');

    expect(r).toEqual({ offerId: 'o1', appointmentId: 'appt1' });
    expect(prisma.waitlistOffer.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'o1', tenantId: 't1' } }),
    );
    // claimed before booking, conditional on still being PENDING and unexpired
    expect(prisma.waitlistOffer.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 'o1', tenantId: 't1', status: 'PENDING' },
      data: { status: 'ACCEPTED' },
    });
    expect(appointments.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 't1',
        customerId: 'c1',
        serviceId: 's1',
        locationId: 'l1',
        staffId: 'st1',
        scheduledStart: new Date('2026-03-10T14:00:00Z'),
        scheduledEnd: new Date('2026-03-10T14:30:00Z'),
      }),
    );
    expect(prisma.waitlistEntry.updateMany).toHaveBeenCalledWith({
      where: { id: 'e1', tenantId: 't1' },
      data: { status: 'BOOKED', bookedAppointmentId: 'appt1' },
    });
  });

  it.each(['ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED'])(
    'refuses a %s offer',
    async (status) => {
      const { service, prisma, appointments } = build();
      prisma.waitlistOffer.findFirst.mockResolvedValue(open({ status }));
      await expect(service.acceptOffer('t1', 'o1')).rejects.toThrow(
        ConflictException,
      );
      expect(appointments.create).not.toHaveBeenCalled();
    },
  );

  it('refuses an offer past its expiry even if the sweep has not run yet', async () => {
    const { service, prisma, appointments } = build();
    prisma.waitlistOffer.findFirst.mockResolvedValue(
      open({ expiresAt: new Date(Date.now() - 1000) }),
    );
    await expect(service.acceptOffer('t1', 'o1')).rejects.toThrow('expired');
    expect(appointments.create).not.toHaveBeenCalled();
  });

  it('only one of two simultaneous accepts can book', async () => {
    const { service, prisma, appointments } = build();
    prisma.waitlistOffer.findFirst.mockResolvedValue(open());
    prisma.waitlistOffer.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.acceptOffer('t1', 'o1')).rejects.toThrow(
      ConflictException,
    );
    expect(appointments.create).not.toHaveBeenCalled();
  });

  it('reopens the entry and rethrows when the slot was taken in the meantime', async () => {
    const { service, prisma, appointments } = build();
    prisma.waitlistOffer.findFirst.mockResolvedValue(open());
    appointments.create.mockRejectedValue(
      new ConflictException('The selected time slot is no longer available'),
    );

    await expect(service.acceptOffer('t1', 'o1')).rejects.toThrow(
      'no longer available',
    );

    expect(prisma.waitlistOffer.updateMany).toHaveBeenCalledWith({
      where: { id: 'o1', tenantId: 't1' },
      data: { status: 'CANCELLED' },
    });
    expect(prisma.waitlistEntry.updateMany).toHaveBeenCalledWith({
      where: { id: 'e1', tenantId: 't1', status: 'OFFERED' },
      data: { status: 'WAITING' },
    });
    expect(prisma.waitlistEntry.updateMany).not.toHaveBeenCalledWith({
      where: { id: 'e1', tenantId: 't1' },
      data: expect.objectContaining({ status: 'BOOKED' }),
    });
  });
});

describe('WaitlistService.cancelEntry', () => {
  it('withdraws the entry and cancels its open offers', async () => {
    const { service, prisma, offers } = build();
    await service.cancelEntry('t1', 'e1');
    expect(prisma.waitlistEntry.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'e1',
        tenantId: 't1',
        status: { in: ['WAITING', 'OFFERED'] },
      },
      data: { status: 'CANCELLED' },
    });
    expect(offers.cancelOffersForEntry).toHaveBeenCalledWith('t1', 'e1');
  });

  it('404s for an unknown entry and 409s for a closed one', async () => {
    const { service, prisma } = build();
    prisma.waitlistEntry.updateMany.mockResolvedValue({ count: 0 });
    prisma.waitlistEntry.findFirst.mockResolvedValueOnce(null);
    await expect(service.cancelEntry('t1', 'nope')).rejects.toThrow(
      'not found',
    );
    prisma.waitlistEntry.findFirst.mockResolvedValueOnce({ id: 'e1' });
    await expect(service.cancelEntry('t1', 'e1')).rejects.toThrow(
      ConflictException,
    );
  });
});

describe('WaitlistService.book', () => {
  const owner = { tenantId: 't1', role: 'OWNER' };
  const entry = {
    id: 'e1',
    status: 'WAITING',
    customerId: 'c1',
    serviceId: 's1',
    locationId: 'l1',
    staffId: null,
    notes: 'prefers mornings',
  };
  const slot = {
    scheduledStart: '2027-01-05T08:00:00.000Z',
    scheduledEnd: '2027-01-05T08:30:00.000Z',
    staffId: 'p1',
  };

  it('books the chosen time for the waiting customer and closes the entry', async () => {
    const { service, prisma, appointments, offers } = build();
    prisma.waitlistEntry.findFirst.mockResolvedValue(entry);
    const res = await service.book(owner, 'e1', slot);
    expect(appointments.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 't1',
        customerId: 'c1',
        serviceId: 's1',
        locationId: 'l1',
        staffId: 'p1',
        status: 'CONFIRMED',
      }),
    );
    expect(prisma.waitlistEntry.updateMany).toHaveBeenLastCalledWith({
      where: { id: 'e1', tenantId: 't1' },
      data: { bookedAppointmentId: 'appt1' },
    });
    expect(offers.cancelOffersForEntry).toHaveBeenCalledWith('t1', 'e1');
    expect(res).toMatchObject({ id: 'appt1' });
  });

  it('lets only one of two people book the same entry', async () => {
    const { service, prisma, appointments } = build();
    prisma.waitlistEntry.findFirst.mockResolvedValue(entry);
    prisma.waitlistEntry.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.book(owner, 'e1', slot)).rejects.toThrow(
      ConflictException,
    );
    expect(appointments.create).not.toHaveBeenCalled();
  });

  it('keeps the customer waiting when the time is taken', async () => {
    const { service, prisma, appointments, offers } = build();
    prisma.waitlistEntry.findFirst.mockResolvedValue(entry);
    appointments.create.mockRejectedValue(new ConflictException('taken'));
    await expect(service.book(owner, 'e1', slot)).rejects.toThrow('taken');
    expect(prisma.waitlistEntry.updateMany).toHaveBeenLastCalledWith({
      where: { id: 'e1', tenantId: 't1', status: 'BOOKED' },
      data: { status: 'WAITING' },
    });
    expect(offers.cancelOffersForEntry).not.toHaveBeenCalled();
  });

  it('is closed to people of another branch', async () => {
    const { service, prisma, appointments } = build();
    prisma.waitlistEntry.findFirst.mockResolvedValue(entry);
    const manager = {
      tenantId: 't1',
      role: 'MANAGER',
      allowedLocationIds: ['l2'],
    };
    await expect(service.book(manager, 'e1', slot)).rejects.toThrow(
      'do not have access',
    );
    expect(appointments.create).not.toHaveBeenCalled();
  });
});

describe('WaitlistService.list', () => {
  it('names the customers, for the branches of the person looking', async () => {
    const { service, prisma } = build();
    prisma.waitlistEntry.findMany.mockResolvedValue([
      { id: 'e1', customerId: 'c1' },
      { id: 'e2', customerId: 'gone' },
    ]);
    prisma.customer.findMany = jest
      .fn()
      .mockResolvedValue([{ id: 'c1', name: 'Thabo', phone: '+27' }]);
    const res = await service.list({
      tenantId: 't1',
      role: 'MANAGER',
      allowedLocationIds: ['l2'],
    });
    expect(prisma.waitlistEntry.findMany.mock.calls[0][0].where).toMatchObject({
      tenantId: 't1',
      locationId: { in: ['l2'] },
    });
    expect(res.map((e) => e.customer?.name)).toEqual(['Thabo', undefined]);
  });
});
