import { kioskKey } from '../../common/kiosk-key';
import { VisitIntakeService } from '../visit-intake.service';

const service = (id: string, communicationConfig: object = {}) => ({
  id,
  name: id,
  expectedDuration: 15,
  priceCurrency: 'ZAR',
  communicationConfig,
});

function build(
  services: object[],
  existing: object | null = { id: 'c1' },
  timezone = 'Africa/Johannesburg',
) {
  const create = jest.fn().mockResolvedValue({
    id: 'v1',
    currentState: 'WAITING',
  });
  const tx: any = {
    customer: {
      findMany: jest.fn().mockResolvedValue(existing ? [existing] : []),
      create: jest.fn().mockResolvedValue({ id: 'c1' }),
      update: jest.fn(),
    },
    visit: { create, update: jest.fn(), findMany: () => Promise.resolve([]) },
    location: { findMany: jest.fn().mockResolvedValue([]) },
    outboxEvent: { create: jest.fn() },
  };
  const prisma: any = {
    queue: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'q1',
        tenantId: 't1',
        status: 'ACTIVE',
        locationId: 'l1',
        location: { timezone },
        tokenDisplayConfig: {},
        services,
      }),
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'q1',
          tenantId: 't1',
          status: 'ACTIVE',
          locationId: 'l1',
          maxCapacity: null,
          location: { timezone },
        },
      ]),
    },
    blockOff: { findMany: jest.fn().mockResolvedValue([]) },
    visit: { count: jest.fn().mockResolvedValue(0) },
    customer: { findFirst: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const svc = new VisitIntakeService(
    prisma,
    { client: { incr: jest.fn().mockResolvedValue(2) } } as any,
    { checkTickets: jest.fn() } as any,
    {} as any,
    {} as any,
    { instantiateStepsForVisit: jest.fn() } as any,
    {} as any,
  );
  jest
    .spyOn(svc as any, 'assertWalkInBeforeClose')
    .mockResolvedValue(undefined);
  return { svc, create, tx, prisma };
}

const off = { walkInEnabled: false };

describe('self-serve walk-in join', () => {
  it('records the kiosk as the source when it shows the kiosk key', async () => {
    const { svc, create } = build([service('s1')]);
    await svc.joinQueue('q1', { name: 'A' }, { kioskKey: kioskKey('t1') });
    expect(create.mock.calls[0][0].data.source).toBe('KIOSK');
  });

  it('gives no ticket without the key of this business', async () => {
    const { svc, create } = build([service('s1')]);
    for (const key of [undefined, 'made-up', kioskKey('t2')]) {
      await expect(
        svc.joinQueue(
          'q1',
          { name: 'A' },
          { publicPhone: true, kioskKey: key },
        ),
      ).rejects.toThrow('not set up yet');
    }
    expect(create).not.toHaveBeenCalled();
  });

  it('lets a connected system in without a kiosk key', async () => {
    const { svc, create } = build([service('s1')]);
    await svc.joinQueue(
      'q1',
      { name: 'A' },
      { staff: true, publicPhone: true },
    );
    expect(create.mock.calls[0][0].data.source).not.toBe('KIOSK');
  });

  it('refuses an appointment-only service', async () => {
    const { svc, create } = build([service('s1', off)]);
    await expect(
      svc.joinQueue('q1', { name: 'A', serviceId: 's1' }),
    ).rejects.toThrow('by appointment only');
    expect(create).not.toHaveBeenCalled();
  });

  it('picks a walk-in service when none was chosen', async () => {
    const { svc, create } = build([service('s1', off), service('s2')]);
    await svc.joinQueue('q1', { name: 'A' });
    expect(create.mock.calls[0][0].data.serviceId).toBe('s2');
  });

  it('lets a booked customer check in to an appointment-only service', async () => {
    const { svc, create } = build([service('s1', off)]);
    await svc.joinQueue(
      'q1',
      { name: 'A', serviceId: 's1' },
      { appointment: true },
    );
    expect(create).toHaveBeenCalled();
  });

  it('lets staff add a walk-in to an appointment-only service', async () => {
    const { svc, create } = build([service('s1', off)]);
    await svc.joinQueue('q1', { name: 'A' }, { staff: true });
    expect(create).toHaveBeenCalled();
  });

  it('is off during a break, except for the team', async () => {
    const { svc, create, prisma } = build([service('s1')]);
    prisma.blockOff.findMany.mockResolvedValue([
      {
        tenantId: 't1',
        locationId: 'l1',
        queueId: 'q1',
        endTime: new Date('2026-12-24T11:00:00Z'),
      },
    ]);
    await expect(svc.joinQueue('q1', { name: 'A' })).rejects.toThrow(
      'on a break until 13:00',
    );
    expect(create).not.toHaveBeenCalled();
    await svc.joinQueue('q1', { name: 'A' }, { staff: true });
    expect(create).toHaveBeenCalled();
  });
});

describe('public join phone numbers', () => {
  it('stores a national number in international form', async () => {
    const { svc, tx } = build([service('s1')], null);
    await svc.joinQueue(
      'q1',
      { name: 'A', phone: '082 123 4567' },
      { publicPhone: true, kioskKey: kioskKey('t1') },
    );
    expect(tx.customer.create.mock.calls[0][0].data.phone).toBe('+27821234567');
  });

  it('does not guess a country from the default service currency', async () => {
    const { svc, tx } = build([service('s1')], null, 'Asia/Dubai');
    await svc.joinQueue(
      'q1',
      { name: 'A', phone: '050 123 4567' },
      { publicPhone: true, kioskKey: kioskKey('t1') },
    );
    expect(tx.customer.create.mock.calls[0][0].data.phone).toBe('0501234567');
  });

  it('refuses junk before anything is written', async () => {
    const { svc, create } = build([service('s1')]);
    await expect(
      svc.joinQueue(
        'q1',
        { name: 'A', phone: '+123' },
        { publicPhone: true, kioskKey: kioskKey('t1') },
      ),
    ).rejects.toThrow('valid phone number');
    expect(create).not.toHaveBeenCalled();
  });

  it('leaves numbers from other callers as they are', async () => {
    const { svc, tx } = build([service('s1')], null);
    await svc.joinQueue('q1', { name: 'A', phone: '447700900123' });
    expect(tx.customer.create.mock.calls[0][0].data.phone).toBe('447700900123');
  });
});
