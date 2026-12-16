import { onBranchDay } from './waiting-today';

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
