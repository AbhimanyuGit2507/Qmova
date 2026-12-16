import { cleanPhone } from '../phone-input';

describe('cleanPhone', () => {
  it.each(['+123', '+276000001000', '+1234567890123456'])(
    'rejects %s',
    (raw) => {
      expect(() => cleanPhone(raw, 'ZAR')).toThrow('valid phone number');
    },
  );

  it.each([
    ['082 123 4567', 'ZAR', '+27821234567'],
    ['27821234567', 'ZAR', '+27821234567'],
    ['+14155550123', 'ZAR', '+14155550123'],
    ['0027 82 123 4567', 'ZAR', '+27821234567'],
    ['9112345678', 'INR', '+919112345678'],
    ['(415) 555-0123', 'usd', '+14155550123'],
  ])('reads %s for %s', (raw, currency, expected) => {
    expect(cleanPhone(raw, currency)).toBe(expected);
  });

  it('keeps a national number as typed when the currency is unknown', () => {
    expect(cleanPhone('082 123 4567')).toBe('0821234567');
  });
});
