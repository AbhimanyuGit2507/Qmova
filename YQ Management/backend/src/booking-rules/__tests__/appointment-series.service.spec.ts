import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentSeriesService } from '../appointment-series.service';

jest.mock('../slot-availability', () => ({
  slotHasCapacity: jest.fn().mockResolvedValue(true),
}));
import { slotHasCapacity } from '../slot-availability';

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);

function build() {
  const prisma: any = {
    service: {
      findFirst: jest.fn().mockResolvedValue({
        id: 's1',
        name: 'Therapy',
        expectedDuration: 45,
      }),
    },
    location: {
      findFirst: jest.fn().mockResolvedValue({ id: 'l1', timezone: 'UTC' }),
    },
    customer: { findFirst: jest.fn().mockResolvedValue({ id: 'c1' }) },
    staff: { findFirst: jest.fn().mockResolvedValue({ id: 'st1' }) },
    appointmentSeries: {
      create: jest.fn().mockResolvedValue({ id: 'ser1' }),
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    appointmentSeriesItem: {
      create: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    appointment: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
  };
  let n = 0;
  const appointments: any = {
    create: jest.fn(async () => ({ id: `appt${++n}` })),
    update: jest.fn().mockResolvedValue({}),
  };
  const service = new AppointmentSeriesService(prisma, appointments);
  return { prisma, appointments, service };
}

const input = (over: Record<string, unknown> = {}) => ({
  serviceId: 's1',
  locationId: 'l1',
  customerId: 'c1',
  firstStart: inDays(7).toISOString(),
  frequency: 'WEEKLY' as const,
  occurrences: 3,
  ...over,
});

beforeEach(() => {
  (slotHasCapacity as jest.Mock).mockResolvedValue(true);
});

describe('AppointmentSeriesService.create', () => {
  it('books every occurrence through AppointmentService.create and links them to the series', async () => {
    const { service, prisma, appointments } = build();
    prisma.appointmentSeries.findFirst.mockResolvedValue({
      id: 'ser1',
      status: 'ACTIVE',
      items: [],
    });

    await service.create('t1', 'u1', input());

    expect(appointments.create).toHaveBeenCalledTimes(3);
    const [dto0, opts0] = appointments.create.mock.calls[0];
    expect(dto0).toMatchObject({
      tenantId: 't1',
      customerId: 'c1',
      serviceId: 's1',
      locationId: 'l1',
      formData: { seriesId: 'ser1', occurrenceIndex: 0 },
    });
    // 45 minutes: the service's expected duration
    expect(dto0.scheduledEnd.getTime() - dto0.scheduledStart.getTime()).toBe(
      45 * 60_000,
    );
    // a week apart
    expect(
      appointments.create.mock.calls[1][0].scheduledStart.getTime() -
        dto0.scheduledStart.getTime(),
    ).toBe(7 * DAY);
    // only the first confirmation is sent
    expect(opts0).toEqual({ suppressNotification: false });
    expect(appointments.create.mock.calls[1][1]).toEqual({
      suppressNotification: true,
    });
    expect(prisma.appointmentSeriesItem.create).toHaveBeenCalledTimes(3);
    expect(
      prisma.appointmentSeriesItem.create.mock.calls[2][0].data,
    ).toMatchObject({
      seriesId: 'ser1',
      occurrenceIndex: 2,
      appointmentId: 'appt3',
      status: 'CREATED',
    });
  });

  it('skips a conflicting date, reports it, and books the others', async () => {
    const { service, prisma, appointments } = build();
    appointments.create
      .mockResolvedValueOnce({ id: 'appt1' })
      .mockRejectedValueOnce(new ConflictException('slot is taken'))
      .mockResolvedValueOnce({ id: 'appt3' });
    prisma.appointmentSeries.findFirst.mockResolvedValue({
      id: 'ser1',
      status: 'ACTIVE',
      items: [],
    });

    await service.create('t1', 'u1', input());

    const created = prisma.appointmentSeriesItem.create.mock.calls.map(
      (c: any) => c[0].data,
    );
    expect(created).toHaveLength(3);
    expect(created[1]).toMatchObject({
      occurrenceIndex: 1,
      status: 'SKIPPED_CONFLICT',
      skipReason: 'slot is taken',
    });
    expect(created[1].appointmentId).toBeUndefined();
    expect(created[2]).toMatchObject({
      status: 'CREATED',
      appointmentId: 'appt3',
    });
    expect(prisma.appointmentSeries.updateMany).not.toHaveBeenCalled();
  });

  it('closes the series when every date conflicts', async () => {
    const { service, prisma, appointments } = build();
    appointments.create.mockRejectedValue(new ConflictException('taken'));
    prisma.appointmentSeries.findFirst.mockResolvedValue({
      id: 'ser1',
      status: 'CANCELLED',
      items: [],
    });
    await service.create('t1', 'u1', input());
    expect(prisma.appointmentSeries.updateMany).toHaveBeenCalledWith({
      where: { id: 'ser1', tenantId: 't1' },
      data: { status: 'CANCELLED' },
    });
  });

  it('stops on an unexpected error and leaves no empty series behind', async () => {
    const { service, prisma, appointments } = build();
    appointments.create.mockRejectedValue(new Error('db down'));
    await expect(service.create('t1', 'u1', input())).rejects.toThrow(
      'db down',
    );
    expect(appointments.create).toHaveBeenCalledTimes(1);
    expect(prisma.appointmentSeries.deleteMany).toHaveBeenCalledWith({
      where: { id: 'ser1', tenantId: 't1' },
    });
  });

  it('uses the location time zone for the expansion', async () => {
    const { service, prisma, appointments } = build();
    prisma.location.findFirst.mockResolvedValue({
      id: 'l1',
      timezone: 'America/New_York',
    });
    prisma.appointmentSeries.findFirst.mockResolvedValue({
      id: 'ser1',
      status: 'ACTIVE',
      items: [],
    });
    await service.create(
      't1',
      'u1',
      input({ frequency: 'DAILY', occurrences: 2 }),
    );
    expect(prisma.appointmentSeries.create.mock.calls[0][0].data.timezone).toBe(
      'America/New_York',
    );
    expect(appointments.create).toHaveBeenCalledTimes(2);
  });

  describe('validation', () => {
    it.each([
      ['an unknown service', { service: null }],
      ['an unknown location', { location: null }],
    ])('rejects %s', async (_label, missing) => {
      const { service, prisma } = build();
      if ('service' in missing)
        prisma.service.findFirst.mockResolvedValue(null);
      if ('location' in missing)
        prisma.location.findFirst.mockResolvedValue(null);
      await expect(service.create('t1', 'u1', input())).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.appointmentSeries.create).not.toHaveBeenCalled();
    });

    it('rejects a customer from another business', async () => {
      const { service, prisma } = build();
      prisma.customer.findFirst.mockResolvedValue(null);
      await expect(service.create('t1', 'u1', input())).rejects.toThrow(
        'Customer not found',
      );
      expect(prisma.customer.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'c1', tenantId: 't1' } }),
      );
    });

    it('needs occurrences or until', async () => {
      const { service } = build();
      await expect(
        service.create('t1', 'u1', input({ occurrences: undefined })),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects weekdays on a non-weekly series', async () => {
      const { service } = build();
      await expect(
        service.create(
          't1',
          'u1',
          input({ frequency: 'DAILY', weekdays: [1] }),
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects a first appointment in the past', async () => {
      const { service } = build();
      await expect(
        service.create(
          't1',
          'u1',
          input({ firstStart: inDays(-1).toISOString() }),
        ),
      ).rejects.toThrow('in the past');
    });

    it('rejects until before the first appointment', async () => {
      const { service } = build();
      await expect(
        service.create(
          't1',
          'u1',
          input({
            occurrences: undefined,
            until: inDays(1).toISOString(),
          }),
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('turns an oversized series into a 400', async () => {
      const { service } = build();
      await expect(
        service.create(
          't1',
          'u1',
          input({
            frequency: 'DAILY',
            occurrences: undefined,
            until: inDays(900).toISOString(),
          }),
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});

describe('AppointmentSeriesService.preview', () => {
  it('reports which dates look taken and writes nothing', async () => {
    const { service, prisma, appointments } = build();
    (slotHasCapacity as jest.Mock)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const r = await service.preview('t1', input());
    expect(r.total).toBe(3);
    expect(r.conflicts).toBe(1);
    expect(r.occurrences.map((o) => o.available)).toEqual([true, false, true]);
    expect(appointments.create).not.toHaveBeenCalled();
    expect(prisma.appointmentSeries.create).not.toHaveBeenCalled();
  });
});

describe('AppointmentSeriesService cancel', () => {
  it('cancelOne cancels only that appointment through the normal update path', async () => {
    const { service, prisma, appointments } = build();
    prisma.appointmentSeriesItem.findFirst.mockResolvedValue({
      appointmentId: 'appt2',
    });
    prisma.appointment.findFirst.mockResolvedValue({ status: 'SCHEDULED' });
    prisma.appointmentSeriesItem.findMany.mockResolvedValue([
      { appointmentId: 'appt1' },
      { appointmentId: 'appt3' },
    ]);
    prisma.appointment.count.mockResolvedValue(2); // others still open

    const r = await service.cancelOne('t1', 'ser1', 'appt2', 'Away that week');

    expect(r).toEqual({ cancelled: ['appt2'] });
    expect(appointments.update).toHaveBeenCalledTimes(1);
    expect(appointments.update).toHaveBeenCalledWith('appt2', 't1', {
      status: 'CANCELLED',
      cancelReason: 'Away that week',
    });
    expect(prisma.appointmentSeries.updateMany).not.toHaveBeenCalled();
  });

  it('cancelOne refuses an appointment that is not in the series', async () => {
    const { service, prisma, appointments } = build();
    prisma.appointmentSeriesItem.findFirst.mockResolvedValue(null);
    await expect(service.cancelOne('t1', 'ser1', 'appt-other')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.appointmentSeriesItem.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId: 't1',
          seriesId: 'ser1',
          appointmentId: 'appt-other',
        },
      }),
    );
    expect(appointments.update).not.toHaveBeenCalled();
  });

  it('cancelOne refuses an appointment that is already finished', async () => {
    const { service, prisma, appointments } = build();
    prisma.appointmentSeriesItem.findFirst.mockResolvedValue({
      appointmentId: 'appt1',
    });
    prisma.appointment.findFirst.mockResolvedValue({ status: 'COMPLETED' });
    await expect(service.cancelOne('t1', 'ser1', 'appt1')).rejects.toThrow(
      ConflictException,
    );
    expect(appointments.update).not.toHaveBeenCalled();
  });

  it('cancelOne closes the series when it was the last open appointment', async () => {
    const { service, prisma } = build();
    prisma.appointmentSeriesItem.findFirst.mockResolvedValue({
      appointmentId: 'appt1',
    });
    prisma.appointment.findFirst.mockResolvedValue({ status: 'SCHEDULED' });
    prisma.appointmentSeriesItem.findMany.mockResolvedValue([
      { appointmentId: 'appt1' },
    ]);
    prisma.appointment.count.mockResolvedValue(0);
    await service.cancelOne('t1', 'ser1', 'appt1');
    expect(prisma.appointmentSeries.updateMany).toHaveBeenCalledWith({
      where: { id: 'ser1', tenantId: 't1' },
      data: { status: 'CANCELLED' },
    });
  });

  it('cancelRest cancels from the chosen appointment onwards and leaves earlier ones', async () => {
    const { service, prisma, appointments } = build();
    const second = inDays(14);
    prisma.appointmentSeries.findFirst.mockResolvedValue({ id: 'ser1' });
    prisma.appointmentSeriesItem.findFirst.mockResolvedValue({
      scheduledStart: second,
    });
    prisma.appointmentSeriesItem.findMany
      .mockResolvedValueOnce([
        { appointmentId: 'appt2' },
        { appointmentId: 'appt3' },
      ])
      .mockResolvedValueOnce([
        { appointmentId: 'appt1' },
        { appointmentId: 'appt2' },
        { appointmentId: 'appt3' },
      ]);
    prisma.appointment.findMany.mockResolvedValue([
      { id: 'appt2' },
      { id: 'appt3' },
    ]);
    prisma.appointment.count.mockResolvedValue(1); // appt1 still open

    const r = await service.cancelRest('t1', 'ser1', {
      fromAppointmentId: 'appt2',
      reason: 'Moved away',
    });

    expect(r).toEqual({ cancelled: ['appt2', 'appt3'], failed: [] });
    expect(
      prisma.appointmentSeriesItem.findMany.mock.calls[0][0].where,
    ).toMatchObject({
      tenantId: 't1',
      seriesId: 'ser1',
      scheduledStart: { gte: second },
    });
    expect(appointments.update).toHaveBeenCalledTimes(2);
    expect(prisma.appointmentSeries.updateMany).not.toHaveBeenCalled();
  });

  it('cancelRest only touches appointments that can still be cancelled', async () => {
    const { service, prisma } = build();
    prisma.appointmentSeries.findFirst.mockResolvedValue({ id: 'ser1' });
    prisma.appointmentSeriesItem.findMany.mockResolvedValue([
      { appointmentId: 'appt1' },
    ]);
    await service.cancelRest('t1', 'ser1');
    const where = prisma.appointment.findMany.mock.calls[0][0].where;
    expect(where.tenantId).toBe('t1');
    for (const status of [
      'COMPLETED',
      'CHECKED_IN',
      'IN_PROGRESS',
      'CANCELLED',
      'NO_SHOW',
    ]) {
      expect(where.status.in).not.toContain(status);
    }
    expect(where.status.in).toContain('SCHEDULED');
  });

  it('cancelRest reports failures and carries on', async () => {
    const { service, prisma, appointments } = build();
    prisma.appointmentSeries.findFirst.mockResolvedValue({ id: 'ser1' });
    prisma.appointmentSeriesItem.findMany.mockResolvedValue([
      { appointmentId: 'a1' },
      { appointmentId: 'a2' },
    ]);
    prisma.appointment.findMany.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);
    appointments.update
      .mockRejectedValueOnce(new Error('nope'))
      .mockResolvedValueOnce({});
    const r = await service.cancelRest('t1', 'ser1');
    expect(r.cancelled).toEqual(['a2']);
    expect(r.failed).toEqual([{ appointmentId: 'a1', error: 'nope' }]);
  });

  it('cancelRest 404s for another business series', async () => {
    const { service, prisma } = build();
    prisma.appointmentSeries.findFirst.mockResolvedValue(null);
    await expect(service.cancelRest('t2', 'ser1')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.appointmentSeries.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'ser1', tenantId: 't2' } }),
    );
  });
});
