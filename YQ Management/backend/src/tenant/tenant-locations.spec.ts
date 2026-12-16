import { TenantService } from './tenant.service';

describe('getTenantById', () => {
  it('returns each branch timezone, which the dashboard needs for branch time', async () => {
    const findUnique = jest.fn().mockResolvedValue(null);
    const service = Object.create(TenantService.prototype);
    service.prisma = { tenant: { findUnique } };

    await expect(service.getTenantById('t1')).rejects.toThrow();

    expect(findUnique.mock.calls[0][0].include.locations.select.timezone).toBe(
      true,
    );
  });
});
