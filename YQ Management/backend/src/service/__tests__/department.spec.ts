import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { VisitQueryService } from '../../visit/visit-query.service';
import { UpdateServiceDto } from '../dto/service.dto';

describe('service departments', () => {
  it('treats spacing variants as one department', () => {
    const dto = plainToInstance(UpdateServiceDto, {
      department: '  Out  Patients ',
    });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.department).toBe('Out Patients');
  });

  it('narrows the queue without widening what a restricted user may see', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      visit: { findMany, count: jest.fn().mockResolvedValue(0) },
      extendedClient: {
        visit: { findMany, count: jest.fn().mockResolvedValue(0) },
      },
      tenant: { findUnique: jest.fn().mockResolvedValue(null) },
      location: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const filters = Array<undefined>(14).fill(undefined) as [];
    await new VisitQueryService(prisma as never).findAll(
      { tenantId: 't1', role: 'STAFF', allowedServiceIds: ['s1'] },
      ...([...filters, 'Radiology'] as []),
    );
    const calls = findMany.mock.calls as [{ where: object }][];
    expect(calls[0][0].where).toMatchObject({
      tenantId: 't1',
      serviceId: { in: ['s1'] },
      service: { department: 'Radiology' },
    });
  });
});
