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

  const row = (over: Record<string, unknown>) => ({
    id: 'v1',
    queueId: 'q1',
    currentState: 'SCHEDULED',
    createdAt: new Date(),
    scheduledTime: null,
    service: null,
    metadata: null,
    bookingPayments: [],
    ...over,
  });

  it('tells the customer when a desk has called them, without exposing metadata', async () => {
    const calledAt = '2027-01-04T08:00:00.000Z';
    const service = Object.create(VisitPublicService.prototype);
    service.prisma = {
      visit: {
        findMany: jest.fn().mockResolvedValue([
          row({ metadata: { lastAnnouncedAt: calledAt, note: 'private' } }),
          row({ id: 'v2' }),
          row({
            id: 'v3',
            currentState: 'IN_SERVICE',
            metadata: { lastAnnouncedAt: calledAt },
          }),
        ]),
      },
    };

    const visits = await service.findMultiplePublic(['token']);

    expect(visits.map((v: { calledAt: unknown }) => v.calledAt)).toEqual([
      calledAt,
      null,
      null,
    ]);
    expect(JSON.stringify(visits)).not.toContain('private');
  });
});
