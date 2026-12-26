import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BlockOffService } from '../block-off.service';

function build(timezone = 'Africa/Johannesburg') {
  const prisma: any = {
    location: {
      findFirst: jest.fn().mockResolvedValue({ id: 'l1', timezone }),
    },
    queue: { findFirst: jest.fn().mockResolvedValue({ id: 'q1' }) },
    appointment: { findMany: jest.fn().mockResolvedValue([]) },
    blockOff: {
      createManyAndReturn: jest.fn(({ data }: any) =>
        Promise.resolve(
          data.map((d: any, i: number) => ({ id: `b${i}`, ...d })),
        ),
      ),
      findUnique: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const realtime: any = { broadcastTenantUpdate: jest.fn() };
  return { prisma, realtime, service: new BlockOffService(prisma, realtime) };
}

const lunch = {
  locationId: 'l1',
  startTime: '2027-01-04T10:00:00.000Z', // Monday 12:00 in Johannesburg
  endTime: '2027-01-04T11:00:00.000Z',
  reason: 'Lunch',
};
const saved = (prisma: any) =>
  prisma.blockOff.createManyAndReturn.mock.calls[0][0].data as {
    startTime: Date;
    endTime: Date;
    repeatId: string | null;
  }[];

describe('BlockOffService repeat', () => {
  it('blocks one time when it does not repeat', async () => {
    const { service, prisma } = build();
    const res = await service.createBlockOff('t1', lunch);
    expect(saved(prisma)).toHaveLength(1);
    expect(saved(prisma)[0].repeatId).toBeNull();
    expect(res).toMatchObject({ id: 'b0', count: 1, booked: 0 });
  });

  it('blocks every day up to and including the last day', async () => {
    const { service, prisma } = build();
    await service.createBlockOff('t1', {
      ...lunch,
      repeat: { every: 'DAY', until: '2027-01-10' },
    });
    const rows = saved(prisma);
    expect(rows).toHaveLength(7);
    expect(rows[6].startTime.toISOString()).toBe('2027-01-10T10:00:00.000Z');
    expect(new Set(rows.map((r) => r.repeatId)).size).toBe(1);
    expect(rows[0].repeatId).toBeTruthy();
  });

  it('leaves out the weekend, by the calendar of the branch', async () => {
    // Monday 08:00 in Auckland is still Sunday in UTC.
    const { service, prisma } = build('Pacific/Auckland');
    await service.createBlockOff('t1', {
      locationId: 'l1',
      startTime: '2027-01-03T19:00:00.000Z',
      endTime: '2027-01-03T20:00:00.000Z',
      repeat: { every: 'WEEKDAY', until: '2027-01-17' },
    });
    expect(saved(prisma)).toHaveLength(10);
    expect(saved(prisma)[5].startTime.toISOString()).toBe(
      '2027-01-10T19:00:00.000Z',
    );
  });

  it('keeps the clock time when the clocks change', async () => {
    const { service, prisma } = build('Europe/London');
    await service.createBlockOff('t1', {
      locationId: 'l1',
      startTime: '2027-03-22T12:00:00.000Z',
      endTime: '2027-03-22T13:00:00.000Z',
      repeat: { every: 'WEEK', until: '2027-04-05' },
    });
    expect(saved(prisma).map((r) => r.startTime.toISOString())).toEqual([
      '2027-03-22T12:00:00.000Z',
      '2027-03-29T11:00:00.000Z',
      '2027-04-05T11:00:00.000Z',
    ]);
  });

  it('keeps a block that runs past midnight whole', async () => {
    const { service, prisma } = build();
    await service.createBlockOff('t1', {
      locationId: 'l1',
      startTime: '2027-01-04T20:00:00.000Z', // 22:00
      endTime: '2027-01-05T00:00:00.000Z', // 02:00 the next day
      repeat: { every: 'DAY', until: '2027-01-05' },
    });
    expect(saved(prisma)[1].endTime.toISOString()).toBe(
      '2027-01-06T00:00:00.000Z',
    );
  });

  it.each([
    ['an end before the first day', '2027-01-03'],
    ['more than a year', '2028-02-01'],
    ['a date that does not exist', '2027-02-31'],
  ])('refuses %s', async (_what, until) => {
    const { service, prisma } = build();
    await expect(
      service.createBlockOff('t1', {
        ...lunch,
        repeat: { every: 'DAY', until },
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.blockOff.createManyAndReturn).not.toHaveBeenCalled();
  });

  it('refuses a repeat that would overlap itself', async () => {
    const { service } = build();
    await expect(
      service.createBlockOff('t1', {
        ...lunch,
        endTime: '2027-01-06T10:00:00.000Z',
        repeat: { every: 'DAY', until: '2027-01-10' },
      }),
    ).rejects.toThrow('longer than');
  });

  it('counts the bookings already in those times, each once', async () => {
    const { service, prisma } = build();
    prisma.appointment.findMany.mockResolvedValue([
      {
        scheduledStart: new Date('2027-01-05T10:30:00Z'),
        scheduledEnd: new Date('2027-01-05T11:30:00Z'),
      },
      {
        scheduledStart: new Date('2027-01-05T11:00:00Z'),
        scheduledEnd: new Date('2027-01-05T11:30:00Z'),
      },
    ]);
    const res = await service.createBlockOff('t1', {
      ...lunch,
      repeat: { every: 'DAY', until: '2027-01-10' },
    });
    expect(res).toMatchObject({ count: 7, booked: 1 });
  });
});

describe('BlockOffService remove', () => {
  const block = {
    id: 'b3',
    tenantId: 't1',
    source: 'MANUAL',
    repeatId: 'r1',
    startTime: new Date('2027-01-07T10:00:00Z'),
  };

  it('removes only the one', async () => {
    const { service, prisma } = build();
    prisma.blockOff.findUnique.mockResolvedValue(block);
    await service.deleteBlockOff('t1', 'b3');
    expect(prisma.blockOff.deleteMany).toHaveBeenCalledWith({
      where: { id: 'b3', tenantId: 't1' },
    });
  });

  it('removes this and the later ones, and keeps the earlier', async () => {
    const { service, prisma } = build();
    prisma.blockOff.findUnique.mockResolvedValue(block);
    await service.deleteBlockOff('t1', 'b3', true);
    expect(prisma.blockOff.deleteMany).toHaveBeenCalledWith({
      where: {
        tenantId: 't1',
        repeatId: 'r1',
        startTime: { gte: block.startTime },
      },
    });
  });

  it('leaves busy time from Google Calendar to Google Calendar', async () => {
    const { service, prisma } = build();
    prisma.blockOff.findUnique.mockResolvedValue({
      ...block,
      source: 'GOOGLE',
    });
    await expect(service.deleteBlockOff('t1', 'b3')).rejects.toThrow(
      'Google Calendar',
    );
  });

  it('does not touch the time of another business', async () => {
    const { service, prisma } = build();
    prisma.blockOff.findUnique.mockResolvedValue({ ...block, tenantId: 't2' });
    await expect(service.deleteBlockOff('t1', 'b3')).rejects.toThrow(
      NotFoundException,
    );
  });
});
