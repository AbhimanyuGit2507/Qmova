import { onBranchDay, publicCalledList } from './waiting-today';

describe('onBranchDay', () => {
  // 21:00 UTC on the 16th is already 23:00 on the 16th in Johannesburg.
  const now = new Date('2026-12-16T21:00:00Z');
  const location = { timezone: 'Africa/Johannesburg' };
  const booked = (iso: string) => ({
    currentState: 'SCHEDULED',
    scheduledTime: new Date(iso),
    location,
  });

  it("keeps the branch's bookings for today and drops tomorrow's", () => {
    const today = booked('2026-12-16T08:00:00Z');
    const tomorrow = booked('2026-12-17T10:00:00Z');
    expect(onBranchDay([today, tomorrow], now)).toEqual([today]);
  });

  it('always keeps people who have already arrived', () => {
    const arrived = { currentState: 'WAITING', scheduledTime: null };
    expect(onBranchDay([arrived], now)).toEqual([arrived]);
  });
});

describe('publicCalledList', () => {
  const now = new Date('2026-12-16T10:00:00Z');
  const visit = (id: string, over: Record<string, unknown>) => ({
    id,
    displayId: id,
    currentState: 'IN_SERVICE',
    serviceStart: new Date('2026-12-16T09:00:00Z'),
    metadata: null,
    customer: { name: 'Lerato Mokoena' },
    ...over,
  });
  const list = (rows: unknown[], privacy = 'FULL_NAME') =>
    publicCalledList(
      { visit: { findMany: jest.fn().mockResolvedValue(rows) } } as never,
      { tenantId: 't1' },
      privacy,
      now,
    );

  it('shows open calls first, with where to go', async () => {
    const calls = await list([
      visit('A1', {}),
      visit('A2', {
        currentState: 'WAITING',
        serviceStart: null,
        metadata: {
          lastAnnouncedAt: '2026-12-16T09:58:00Z',
          calledTo: 'Sipho (Room 2)',
        },
      }),
    ]);
    expect(calls.map((c) => [c.displayId, c.currentState])).toEqual([
      ['A2', 'CALLED'],
      ['A1', 'IN_SERVICE'],
    ]);
    expect(calls[0]).toMatchObject({
      calledTo: 'Sipho (Room 2)',
      calledAt: '2026-12-16T09:58:00Z',
    });
  });

  it('masks names and never sends what is stored with the visit', async () => {
    const [call] = await list(
      [visit('A1', { metadata: { note: 'private', calledTo: null } })],
      'MASKED_NAME',
    );
    expect(call.customer?.name).toBe('L****o M*****a');
    expect(JSON.stringify(call)).not.toContain('private');
  });

  it('does not show a finished visit as called again', async () => {
    const [done] = await list([
      visit('A1', {
        currentState: 'COMPLETED',
        metadata: { lastAnnouncedAt: '2026-12-16T09:58:00Z' },
      }),
    ]);
    expect(done).toMatchObject({ currentState: 'COMPLETED', calledAt: null });
  });
});
