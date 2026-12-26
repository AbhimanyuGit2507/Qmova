import { deskScope } from '../desk-scope';

const profile = {
  tenantId: 't',
  userId: 'u',
  email: null,
  locationId: 'north' as string | null,
};
const scopeOf = (account: object | null, staff = profile) =>
  deskScope(
    { user: { findFirst: jest.fn().mockResolvedValue(account) } } as never,
    staff,
  );
const member = (more: object) => ({
  role: 'STAFF',
  allowedLocationIds: [],
  allowedServiceIds: [],
  memberships: [
    { status: 'ACTIVE', scope: 'SELECTED', locationIds: [], ...more },
  ],
});

describe('deskScope', () => {
  it('opens the branch of the profile', async () => {
    expect(await scopeOf(null)).toMatchObject({
      all: false,
      locationIds: ['north'],
    });
    expect(await scopeOf(member({ scope: 'ALL_BRANCHES' }))).toMatchObject({
      all: false,
      locationIds: ['north'],
    });
  });

  it('never opens more than the account may see', async () => {
    const everywhere = { ...profile, locationId: null };
    const southOnly = member({ locationIds: ['south'] });
    expect(await scopeOf(southOnly, everywhere)).toMatchObject({
      all: false,
      locationIds: ['south'],
    });
    expect((await scopeOf(southOnly))?.locationIds).toEqual(['south']);
    expect(await scopeOf(member({}), everywhere)).toMatchObject({
      all: false,
      locationIds: [],
    });
  });

  it('closes with a suspended account', async () => {
    expect(await scopeOf(member({ status: 'SUSPENDED' }))).toBeNull();
  });
});
