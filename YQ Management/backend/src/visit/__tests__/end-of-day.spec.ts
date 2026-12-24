import { isStaleVisit, unattendedSince } from '../end-of-day';

const at = (iso: string) => new Date(iso);
const base = { currentState: 'CHECKED_IN', createdAt: at('2026-12-01T08:00Z') };
const hours = { wednesday: { start: '08:00', end: '17:00' } };
const loc = (businessHours: unknown = null) => ({
  timezone: 'Africa/Johannesburg', // UTC+2
  businessHours,
});

describe('isStaleVisit', () => {
  it('keeps a visit booked weeks ago whose customer checked in today', () => {
    const visit = {
      ...base,
      scheduledTime: at('2026-12-23T08:00Z'),
      checkInTime: at('2026-12-23T07:50Z'),
    };
    expect(isStaleVisit(visit, loc(), at('2026-12-23T09:00Z'))).toBe(false);
  });

  it('keeps someone who joined at 23:30 and is still waiting after midnight', () => {
    const visit = { ...base, createdAt: at('2026-12-23T21:30Z') };
    expect(isStaleVisit(visit, loc(), at('2026-12-23T22:05Z'))).toBe(false);
  });

  it('keeps someone waiting at 23:05 when the branch is open around the clock', () => {
    const visit = { ...base, createdAt: at('2026-12-23T20:00Z') };
    const open24 = { wednesday: { start: '00:00', end: '23:59' } };
    expect(isStaleVisit(visit, loc(open24), at('2026-12-23T21:05Z'))).toBe(
      false,
    );
  });

  it('keeps someone waiting at 23:05 when the branch closes after midnight', () => {
    const visit = { ...base, createdAt: at('2026-12-23T20:00Z') };
    const late = { wednesday: { start: '18:00', end: '02:00' } };
    expect(isStaleVisit(visit, loc(late), at('2026-12-23T21:05Z'))).toBe(false);
  });

  it('clears a visit left open at 23:00 after the branch closed at 17:00', () => {
    const visit = { ...base, createdAt: at('2026-12-23T12:00Z') };
    expect(isStaleVisit(visit, loc(hours), at('2026-12-23T21:05Z'))).toBe(true);
  });

  it('does not clear it earlier in the evening', () => {
    const visit = { ...base, createdAt: at('2026-12-23T12:00Z') };
    expect(isStaleVisit(visit, loc(hours), at('2026-12-23T17:00Z'))).toBe(
      false,
    );
  });

  it("clears yesterday's forgotten visit", () => {
    const visit = { ...base, createdAt: at('2026-12-22T10:00Z') };
    expect(isStaleVisit(visit, loc(), at('2026-12-23T04:00Z'))).toBe(true);
  });

  it('leaves a long treatment running past midnight', () => {
    const visit = {
      currentState: 'IN_SERVICE',
      createdAt: at('2026-12-23T10:00Z'),
      serviceStart: at('2026-12-23T14:00Z'),
    };
    expect(isStaleVisit(visit, loc(hours), at('2026-12-23T23:00Z'))).toBe(
      false,
    );
    expect(isStaleVisit(visit, loc(hours), at('2026-12-24T03:00Z'))).toBe(true);
  });

  it.each([
    ['in the workshop', { tenant: { businessType: 'auto_repair_shop' } }],
    [
      'between two stages in the workshop',
      {
        tenant: { businessType: 'auto_repair_shop' },
        currentState: 'WAITING',
      },
    ],
    ['with money still to pay', { metadata: { awaitingPayment: { at: 1 } } }],
  ])('keeps a job %s until it is done', (_, extra) => {
    const visit = {
      ...base,
      currentState: 'IN_SERVICE',
      createdAt: at('2026-12-21T07:00Z'),
      serviceStart: at('2026-12-21T07:30Z'),
      ...extra,
    };
    expect(isStaleVisit(visit, loc(hours), at('2026-12-23T21:05Z'))).toBe(
      false,
    );
    expect(isStaleVisit(visit, loc(hours), at('2027-01-06T07:00Z'))).toBe(true);
  });

  it('never clears an appointment that is still ahead', () => {
    const visit = { ...base, scheduledTime: at('2026-12-24T08:00Z') };
    expect(isStaleVisit(visit, loc(hours), at('2026-12-23T21:05Z'))).toBe(
      false,
    );
  });

  it('falls back to UTC for an unknown timezone', () => {
    const visit = { ...base, createdAt: at('2026-12-22T10:00Z') };
    expect(
      isStaleVisit(
        visit,
        { timezone: 'Nowhere/City', businessHours: null },
        at('2026-12-23T04:00Z'),
      ),
    ).toBe(true);
  });
});

describe('unattendedSince', () => {
  const createdAt = at('2026-12-23T08:00Z');

  it.each(['WAITING', 'CHECKED_IN', 'ON_HOLD', 'IN_SERVICE'])(
    'never treats a %s customer as a no-show, however long the wait',
    (currentState) => {
      expect(
        unattendedSince({
          currentState,
          createdAt,
          scheduledTime: at('2026-12-23T08:00Z'),
        }),
      ).toBeNull();
    },
  );

  it('counts a booking from its booked time', () => {
    const scheduledTime = at('2026-12-23T10:00Z');
    expect(
      unattendedSince({ currentState: 'SCHEDULED', createdAt, scheduledTime }),
    ).toEqual(scheduledTime);
  });

  it('counts a called customer from the call, not from when they arrived', () => {
    const lastAnnouncedAt = '2026-12-23T11:00:00.000Z';
    expect(
      unattendedSince({
        currentState: 'CALLED',
        createdAt,
        metadata: { lastAnnouncedAt },
      }),
    ).toEqual(new Date(lastAnnouncedAt));
  });
});
