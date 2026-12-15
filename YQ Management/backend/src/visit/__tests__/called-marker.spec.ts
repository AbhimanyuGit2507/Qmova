import { isCalledNow, markVisitCalled } from '../called-marker';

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
    expect(sql.values).toEqual([at, 'v1', 't1']);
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
