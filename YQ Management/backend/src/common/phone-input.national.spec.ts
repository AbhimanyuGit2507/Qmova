import { cleanPhone } from './phone-input';

describe('cleanPhone only adds a dial code to a national number', () => {
  const us = 'America/New_York';

  it('prefixes a US number of the right shape', () => {
    expect(cleanPhone('(212) 555-0147', us)).toBe('+12125550147');
    expect(cleanPhone('1 212 555 0147', us)).toBe('+12125550147');
  });

  it('keeps an unprefixed foreign number as typed on a US branch', () => {
    expect(cleanPhone('919747808461', us)).toBe('919747808461');
    expect(cleanPhone('09747808461', us)).toBe('09747808461');
    expect(cleanPhone('27821234567', us)).toBe('27821234567');
  });

  it('still handles national numbers elsewhere', () => {
    expect(cleanPhone('082 123 4567', 'Africa/Johannesburg')).toBe(
      '+27821234567',
    );
    expect(cleanPhone('27821234567', 'Africa/Johannesburg')).toBe(
      '+27821234567',
    );
    expect(cleanPhone('9198765432', 'Asia/Kolkata')).toBe('+919198765432');
  });
});
