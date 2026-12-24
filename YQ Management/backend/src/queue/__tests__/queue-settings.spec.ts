import { ValidationPipe } from '@nestjs/common';
import { UpdateQueueDto } from '../dto/queue.dto';
import { QueueService } from '../queue.service';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const check = (body: object) =>
  pipe.transform(body, { type: 'body', metatype: UpdateQueueDto });

describe('the settings of a line', () => {
  it('takes what the settings page sends', async () => {
    const body = {
      name: 'Consultations',
      maxCapacity: 0,
      tokenDisplayConfig: { prefix: 'GP', format: 'RANDOM' },
      serviceIds: ['s1'],
    };
    await expect(check(body)).resolves.toMatchObject(body);
  });

  it.each([
    { name: '' },
    { serviceIds: [] },
    { maxCapacity: -1 },
    { tokenDisplayConfig: { prefix: 'A-1<b>' } },
    { tenantId: 't2' },
    { status: 'CLOSED' },
  ])('refuses %j', async (body) => {
    await expect(check(body)).rejects.toThrow();
  });

  const build = () => {
    const update = jest.fn().mockResolvedValue({ id: 'q1' });
    const prisma = {
      queue: { findFirst: jest.fn().mockResolvedValue({ id: 'q1' }), update },
      service: { count: jest.fn().mockResolvedValue(0) },
    };
    const service = Object.create(QueueService.prototype) as QueueService;
    Object.assign(service, {
      prisma,
      redisService: { client: { hset: jest.fn() } },
    });
    return { service, update };
  };

  it('saves no limit as empty', async () => {
    const { service, update } = build();
    await service.updateQueueForTenant('q1', 't1', { maxCapacity: 0 });
    expect(update.mock.calls[0][0].data).toMatchObject({ maxCapacity: null });
  });

  it('keeps out services of another business', async () => {
    const { service, update } = build();
    await expect(
      service.updateQueueForTenant('q1', 't1', { serviceIds: ['theirs'] }),
    ).rejects.toThrow(/not found/);
    expect(update).not.toHaveBeenCalled();
  });
});
