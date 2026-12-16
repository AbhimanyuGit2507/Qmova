import { cleanPhone } from '../phone-input';

const ZA = 'Africa/Johannesburg';

describe('cleanPhone', () => {
  it.each(['+123', '+276000001000', '+1234567890123456'])(
    'rejects %s',
    (raw) => {
      expect(() => cleanPhone(raw, ZA)).toThrow('valid phone number');
    },
  );

  it.each([
    ['082 123 4567', ZA, '+27821234567'],
    ['27821234567', ZA, '+27821234567'],
    ['+14155550123', ZA, '+14155550123'],
    ['0027 82 123 4567', ZA, '+27821234567'],
    ['9112345678', 'Asia/Kolkata', '+919112345678'],
    ['(415) 555-0123', 'America/Chicago', '+14155550123'],
    ['07700 900123', 'Europe/London', '+447700900123'],
    ['0712 345678', 'Africa/Nairobi', '+254712345678'],
  ])('reads %s at a branch in %s', (raw, zone, expected) => {
    expect(cleanPhone(raw, zone)).toBe(expected);
  });

  it.each([undefined, 'UTC', 'Asia/Dubai'])(
    'keeps a national number as typed when the branch zone is %s',
    (zone) => {
      expect(cleanPhone('050 123 4567', zone)).toBe('0501234567');
    },
  );
});
