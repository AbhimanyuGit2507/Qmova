import { VisitIntakeService } from '../visit-intake.service';

const service = (id: string, communicationConfig: object = {}) => ({
  id,
  name: id,
  expectedDuration: 15,
  communicationConfig,
});

function build(services: object[]) {
  const create = jest.fn().mockResolvedValue({
    id: 'v1',
    currentState: 'WAITING',
  });
  const tx: any = {
    customer: {
      findFirst: jest.fn().mockResolvedValue({ id: 'c1', email: null }),
      create: jest.fn().mockResolvedValue({ id: 'c1' }),
      update: jest.fn(),
    },
    visit: { create },
    outboxEvent: { create: jest.fn() },
  };
  const prisma: any = {
    queue: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'q1',
        tenantId: 't1',
        status: 'ACTIVE',
        locationId: 'l1',
        location: { timezone: 'UTC' },
        tokenDisplayConfig: {},
        services,
      }),
    },
    visit: { count: jest.fn().mockResolvedValue(0) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const svc = new VisitIntakeService(
    prisma,
    { client: { incr: jest.fn().mockResolvedValue(2) } } as any,
    { checkLimit: jest.fn() } as any,
    {} as any,
    {} as any,
    { isTimeBlocked: jest.fn().mockResolvedValue({ blocked: false }) } as any,
    { instantiateStepsForVisit: jest.fn() } as any,
    {} as any,
  );
  jest
    .spyOn(svc as any, 'assertWalkInBeforeClose')
    .mockResolvedValue(undefined);
  return { svc, create };
}

const off = { walkInEnabled: false };

describe('self-serve walk-in join', () => {
  it('records the kiosk as the source', async () => {
    const { svc, create } = build([service('s1')]);
    await svc.joinQueue('q1', { name: 'A', source: 'KIOSK' });
    expect(create.mock.calls[0][0].data.source).toBe('KIOSK');
  });

  it('ignores any other source from the public', async () => {
    const { svc, create } = build([service('s1')]);
    await svc.joinQueue('q1', { name: 'A', source: 'API' });
    expect(create.mock.calls[0][0].data.source).toBeUndefined();
  });

  it('refuses an appointment-only service', async () => {
    const { svc, create } = build([service('s1', off)]);
    await expect(
      svc.joinQueue('q1', { name: 'A', serviceId: 's1' }),
    ).rejects.toThrow('scheduled appointments only');
    expect(create).not.toHaveBeenCalled();
  });

  it('picks a walk-in service when none was chosen', async () => {
    const { svc, create } = build([service('s1', off), service('s2')]);
    await svc.joinQueue('q1', { name: 'A' });
    expect(create.mock.calls[0][0].data.serviceId).toBe('s2');
  });

  it('lets staff add a walk-in to an appointment-only service', async () => {
    const { svc, create } = build([service('s1', off)]);
    await svc.joinQueue('q1', { name: 'A' }, { staff: true });
    expect(create).toHaveBeenCalled();
  });
});
