import { BadRequestException } from '@nestjs/common';
import { ServiceService } from '../service.service';

function setup(owned: { staff: number; resources: number }) {
  const update = jest.fn().mockResolvedValue({ id: 's1', queues: [] });
  const prisma: any = {
    staff: { count: jest.fn().mockResolvedValue(owned.staff) },
    resource: { count: jest.fn().mockResolvedValue(owned.resources) },
    queue: { count: jest.fn() },
    service: { count: jest.fn() },
    extendedClient: {
      service: {
        update,
        findFirst: jest.fn().mockResolvedValue({
          id: 's1',
          basePrice: null,
          priceCurrency: 'ZAR',
          serviceFlow: null,
        }),
      },
    },
    serviceFlow: { updateMany: jest.fn() },
  };
  return {
    svc: new ServiceService(prisma, {} as any, {} as any),
    prisma,
    update,
  };
}

describe('Service staff and resource assignment', () => {
  it('replaces the staff and resource lists', async () => {
    const { svc, update, prisma } = setup({ staff: 2, resources: 1 });
    await svc.update('s1', 't1', {
      staffIds: ['st1', 'st2'],
      resourceIds: ['r1'],
    });
    expect(prisma.staff.count).toHaveBeenCalledWith({
      where: { id: { in: ['st1', 'st2'] }, tenantId: 't1' },
    });
    expect(update.mock.calls[0][0].data).toMatchObject({
      staff: { set: [{ id: 'st1' }, { id: 'st2' }] },
      resources: { set: [{ id: 'r1' }] },
    });
  });

  it('clears the list when an empty array is sent', async () => {
    const { svc, update } = setup({ staff: 0, resources: 0 });
    await svc.update('s1', 't1', { staffIds: [] });
    expect(update.mock.calls[0][0].data.staff).toEqual({ set: [] });
    expect(update.mock.calls[0][0].data.resources).toBeUndefined();
  });

  it('refuses staff from another workspace and writes nothing', async () => {
    const { svc, update } = setup({ staff: 1, resources: 0 });
    await expect(
      svc.update('s1', 't1', { staffIds: ['mine', 'foreign'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(update).not.toHaveBeenCalled();
  });
});
