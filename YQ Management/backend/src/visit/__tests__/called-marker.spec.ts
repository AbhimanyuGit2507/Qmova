import {
  calledByColleague,
  isCalledNow,
  markVisitCalled,
  placeToGo,
} from '../called-marker';

describe('called marker', () => {
  it('stores the call time on the visit', async () => {
    const db = { $executeRaw: jest.fn().mockResolvedValue(1) };
    const at = await markVisitCalled(
      db,
      'v1',
      't1',
      new Date('2026-12-15T10:00:00Z'),
    );
    expect(at).toBe('2026-12-15T10:00:00.000Z');
    const sql = db.$executeRaw.mock.calls[0][0];
    expect(sql.sql).toContain("jsonb_build_object('lastAnnouncedAt'");
    expect(sql.values).toEqual([at, null, null, 'v1', 't1']);
  });
  it('leaves someone a colleague has just called to that colleague', () => {
    const now = Date.parse('2026-12-15T10:04:00Z');
    const called = { calledBy: 'u1', lastAnnouncedAt: '2026-12-15T10:00:00Z' };
    expect(calledByColleague(called, 'u2', now)).toBe(true);
    // My own call: pressing again repeats it.
    expect(calledByColleague(called, 'u1', now)).toBe(false);
    // Nobody came, so anyone may call again.
    expect(calledByColleague(called, 'u2', now + 60_000)).toBe(false);
    expect(calledByColleague(null, 'u2', now)).toBe(false);
  });

  const steps = (roomNumber?: string) =>
    [
      { status: 'DONE', templateStep: { type: 'SERVICE' } },
      { status: 'ACTIVE', templateStep: { type: 'SERVICE', roomNumber } },
    ] as unknown as Parameters<typeof placeToGo>[3];
  const caller = (role: string, name?: string) =>
    ({
      user: { findUnique: jest.fn().mockResolvedValue({ role, email: null }) },
      staff: { findFirst: jest.fn().mockResolvedValue(name ? { name } : null) },
    }) as unknown as Parameters<typeof placeToGo>[0];

  it('sends a called customer to the person who called, with the room', async () => {
    const doctor = caller('STAFF', 'Dr Zungu');
    expect(await placeToGo(doctor, 't1', 'u1', steps())).toBe('Dr Zungu');
    expect(await placeToGo(doctor, 't1', 'u1', steps('Room 2'))).toBe(
      'Dr Zungu (Room 2)',
    );
  });
  it('sends them to the front desk when the front desk calls', async () => {
    expect(
      await placeToGo(caller('MANAGER', 'Thandi'), 't1', 'u1', steps()),
    ).toBeNull();
    expect(
      await placeToGo(caller('MANAGER', 'Thandi'), 't1', 'u1', steps('Room 2')),
    ).toBe('Room 2');
  });
  it('reads as called only while the visit is still waiting', () => {
    const meta = { lastAnnouncedAt: '2026-12-15T10:00:00.000Z' };
    expect(isCalledNow('WAITING', meta)).toBe(true);
    expect(isCalledNow('CHECKED_IN', meta)).toBe(true);
    expect(isCalledNow('IN_SERVICE', meta)).toBe(false);
    expect(isCalledNow('WAITING', {})).toBe(false);
    expect(isCalledNow('WAITING', null)).toBe(false);
  });
});
