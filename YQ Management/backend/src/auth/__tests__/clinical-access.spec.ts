import { hasClinicalAccess } from '../clinical-access.util';

describe('hasClinicalAccess', () => {
  it.each([
    'Doctor',
    'Dr.',
    'Senior Nurse',
    'General Practitioner',
    'Dental Hygienist',
  ])('lets staff titled %s read and write', (jobTitle) => {
    expect(hasClinicalAccess({ role: 'STAFF', jobTitle }, 'write')).toBe(true);
  });

  // The old pattern matched fragments: "dr" in driver, "lab" in labourer.
  it.each([
    'Driver',
    'Labourer',
    'Collaboration lead',
    'Receptionist',
    'Hair Physio-chic Stylist',
  ])('does not let a %s in', (jobTitle) => {
    expect(hasClinicalAccess({ role: 'STAFF', jobTitle })).toBe(false);
  });

  it('a read grant does not allow writing', () => {
    const user = { role: 'STAFF', allowedPages: ['clinical:read'] };
    expect(hasClinicalAccess(user, 'read')).toBe(true);
    expect(hasClinicalAccess(user, 'write')).toBe(false);
  });
});
