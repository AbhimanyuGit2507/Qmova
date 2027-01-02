import { dayRange } from '../day-range';

const now = new Date('2026-03-10T22:30:00Z'); // 00:30 on the 11th in Johannesburg
const iso = (r: { start?: Date; end?: Date }) => [
  r.start?.toISOString(),
  r.end?.toISOString(),
];

describe('dayRange', () => {
  it('starts today at the midnight of the branch', () => {
    expect(
      iso(dayRange({ timeframe: 'today' }, 'Africa/Johannesburg', now)),
    ).toEqual(['2026-03-10T22:00:00.000Z', '2026-03-11T21:59:59.999Z']);
  });

  it('covers the last day of a chosen period to its end', () => {
    expect(
      iso(
        dayRange(
          {
            startDate: '2026-03-01T10:00:00Z',
            endDate: '2026-03-02T10:00:00Z',
          },
          'America/New_York',
        ),
      ),
    ).toEqual(['2026-03-01T05:00:00.000Z', '2026-03-03T04:59:59.999Z']);
  });

  it('counts whole days back and goes on without an end', () => {
    expect(iso(dayRange({ timeframe: '7d' }, 'UTC', now))).toEqual([
      '2026-03-04T00:00:00.000Z',
      undefined,
    ]);
    expect(iso(dayRange({ timeframe: 'year' }, 'UTC', now))[0]).toBe(
      '2025-04-01T00:00:00.000Z',
    );
  });

  it('survives an unknown zone, period or date', () => {
    expect(iso(dayRange({ timeframe: 'today' }, 'Nope/Zone', now))[0]).toBe(
      '2026-03-10T00:00:00.000Z',
    );
    expect(dayRange({ timeframe: 'all' }, 'UTC')).toEqual({});
    expect(dayRange({ startDate: 'x' }, 'UTC')).toEqual({});
  });
});
