import {
  contactKey,
  getPhoneVariants,
  isSamePhoneNumber,
  provesPhone,
} from '../phone.util';

describe('getPhoneVariants', () => {
  it('should return empty variants if phone is empty', () => {
    const { variants, digits } = getPhoneVariants('');
    expect(variants).toEqual([]);
    expect(digits).toBe('');
  });

  it('should generate robust variants for international E.164 phone (+919747808461)', () => {
    const { variants, digits } = getPhoneVariants('+919747808461');
    expect(digits).toBe('919747808461');
    expect(variants).toContain('+919747808461');
    expect(variants).toContain('919747808461');
    expect(variants).toContain('9747808461');
    expect(variants).toContain('09747808461');
  });

  it('should generate robust variants for 10-digit national format (9747808461)', () => {
    const { variants, digits } = getPhoneVariants('9747808461');
    expect(digits).toBe('9747808461');
    expect(variants).toContain('9747808461');
    expect(variants).toContain('+9747808461');
    expect(variants).toContain('+919747808461');
    expect(variants).toContain('919747808461');
    expect(variants).toContain('09747808461');
  });

  it('should handle formatted phone numbers with spaces and dashes', () => {
    const { variants, digits } = getPhoneVariants('+91 97478-08461');
    expect(digits).toBe('919747808461');
    expect(variants).toContain('+919747808461');
    expect(variants).toContain('9747808461');
  });
});

describe('isSamePhoneNumber', () => {
  it('matches identical digits and national vs international forms', () => {
    expect(isSamePhoneNumber('+27 82 000 0001', '27820000001')).toBe(true);
    expect(isSamePhoneNumber('082 000 0001', '+27820000001')).toBe(true);
  });

  it('rejects different country codes sharing the national number', () => {
    expect(isSamePhoneNumber('+44820000001', '+27820000001')).toBe(false);
    // national form must not match a foreign number with the same national part
    expect(isSamePhoneNumber('+44820000001', '0820000001')).toBe(false);
    expect(isSamePhoneNumber('820000001', '820000001')).toBe(false);
    expect(isSamePhoneNumber('', '+27820000001')).toBe(false);
  });
});

describe('provesPhone', () => {
  it.each([
    ['+27821234567', '0821234567'],
    ['+27821234567', '27 82 123 4567'],
    ['+919876543210', '9876543210'],
    ['+919876543210', '09876543210'],
    ['0821234567', '+27821234567'],
  ])('%s opens what is saved as %s', (proved, saved) => {
    expect(provesPhone(proved, saved)).toBe(true);
  });

  it.each([
    ['+19876543210', '+919876543210'],
    ['+919876543210', '19876543210'],
    ['+27821234567', '+27821234568'],
    ['+27821234567', '4567'],
    ['+27821234567', null],
    ['', ''],
  ])('%s does not open what is saved as %s', (proved, saved) => {
    expect(provesPhone(proved, saved)).toBe(false);
  });
});

it('contactKey is one for every way to write a contact', () => {
  const keys = ['+27 82 123 4567', '0821234567', '27821234567', '082-123-4567'];
  expect(new Set(keys.map(contactKey)).size).toBe(1);
  expect(contactKey(' Rita@X.co ')).toBe('rita@x.co');
  expect(contactKey('12345')).toBe('12345');
});
