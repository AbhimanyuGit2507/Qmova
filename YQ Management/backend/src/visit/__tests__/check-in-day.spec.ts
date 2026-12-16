import { assertCheckInDay } from '../check-in-day';

describe('assertCheckInDay', () => {
  const tomorrow = () => new Date(Date.now() + 2 * 86400000);

  it('falls back to UTC for a stored zone Intl does not know', () => {
    expect(() => assertCheckInDay(new Date(), 'Mars/Olympus')).not.toThrow();
    expect(() => assertCheckInDay(tomorrow(), 'Mars/Olympus')).toThrow(
      'later day',
    );
  });
});
