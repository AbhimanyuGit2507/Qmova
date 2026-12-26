import { QueueService } from '../queue.service';

const svc = (id: string, communicationConfig: object | null = null) => ({
  id,
  name: id,
  communicationConfig,
});

function list(queues: object[]) {
  const prisma: any = {
    queue: { findMany: jest.fn().mockResolvedValue(queues) },
    blockOff: { findMany: jest.fn().mockResolvedValue([]) },
    visit: {
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const service = Object.create(QueueService.prototype);
  service.prisma = prisma;
  return (service as QueueService).getPublicQueuesForTenant('t1') as any;
}

const off = { walkInEnabled: false };

describe('public queues for walk-ins', () => {
  it('drops appointment-only services and keeps the rest', async () => {
    const [q] = await list([{ id: 'q1', services: [svc('a', off), svc('b')] }]);
    expect(q.services.map((s: any) => s.id)).toEqual(['b']);
    expect(q.services[0]).not.toHaveProperty('communicationConfig');
  });

  it('omits a queue with no walk-in service left', async () => {
    expect(await list([{ id: 'q1', services: [svc('a', off)] }])).toEqual([]);
  });

  it('keeps a queue that never had services', async () => {
    expect(await list([{ id: 'q1', services: [] }])).toHaveLength(1);
  });
});
