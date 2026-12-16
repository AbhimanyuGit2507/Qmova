import { VisitPublicService } from './visit-public.service';

describe('findMultiplePublic', () => {
  it('returns the branch timezone so passes are not shown in the viewer zone', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = Object.create(VisitPublicService.prototype);
    service.prisma = { visit: { findMany } };

    await service.findMultiplePublic(['token']);

    expect(findMany.mock.calls[0][0].select.location.select.timezone).toBe(
      true,
    );
  });
});
