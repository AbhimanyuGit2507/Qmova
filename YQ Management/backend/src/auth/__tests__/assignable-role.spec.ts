import {
  assertMayManage,
  resolveInvitePages,
  resolveInviteLocations,
  resolveInviteRole,
} from '../assignable-role.util';

describe('resolveInviteRole', () => {
  it.each(['SUPER_ADMIN', 'OWNER', 'root', '__proto__'])(
    'refuses %s even from an owner',
    (role) => expect(() => resolveInviteRole(role, 'OWNER')).toThrow(),
  );

  it('refuses a manager handing out admin', () => {
    expect(() => resolveInviteRole('ADMIN', 'MANAGER')).toThrow(/more access/);
  });

  it('refuses when the caller has no known role', () => {
    expect(() => resolveInviteRole('STAFF', undefined)).toThrow();
  });

  it('allows the normal cases', () => {
    expect(resolveInviteRole('ADMIN', 'OWNER')).toBe('ADMIN');
    expect(resolveInviteRole('STAFF', 'MANAGER')).toBe('STAFF');
    expect(resolveInviteRole(undefined, 'MANAGER')).toBe('MANAGER');
  });
});

describe('resolveInviteLocations', () => {
  it('gives a branch manager their own branches by default', () => {
    expect(resolveInviteLocations([], ['a'], 'MANAGER')).toEqual(['a']);
  });
  it('refuses a branch the manager does not hold', () => {
    expect(() => resolveInviteLocations(['b'], ['a'], 'MANAGER')).toThrow();
  });
  it('leaves an owner unrestricted', () => {
    expect(resolveInviteLocations(['b'], [], 'OWNER')).toEqual(['b']);
  });
});

describe('access that may be passed on', () => {
  const manager = { role: 'MANAGER', allowedPages: ['calendar'] };

  it('a manager cannot hand out patient access or pages they lack', () => {
    expect(resolveInvitePages(['calendar'], manager)).toEqual(['calendar']);
    expect(() => resolveInvitePages(['clinical:write'], manager)).toThrow();
    expect(resolveInvitePages(['clinical:write'], { role: 'OWNER' })).toEqual([
      'clinical:write',
    ]);
  });

  it('someone invited without a page list can still do their job', () => {
    const owner = { role: 'OWNER' };
    const desk = resolveInvitePages(undefined, owner, 'MANAGER');
    expect(desk).toEqual(
      expect.arrayContaining(['service-desk', 'appointments', 'people']),
    );
    expect(desk).toContain('flow:advance');
    expect(resolveInvitePages(undefined, owner, 'STAFF')).toEqual(
      expect.arrayContaining(['my-desk', 'flow:advance']),
    );
    expect(resolveInvitePages(undefined, owner, 'ADMIN')).toEqual([]);
  });

  it('the starting access never includes taking money or patient records', () => {
    for (const role of ['STAFF', 'MANAGER']) {
      const pages = resolveInvitePages(undefined, { role: 'OWNER' }, role);
      expect(pages.filter((p) => /payments|clinical|settings/.test(p))).toEqual(
        [],
      );
    }
  });

  it('an owner who unticks everything is respected', () => {
    expect(resolveInvitePages([], { role: 'OWNER' }, 'MANAGER')).toEqual([]);
  });

  it('the starting access a manager gives stays within their own', () => {
    const deskOnly = { role: 'MANAGER', allowedPages: ['service-desk'] };
    expect(resolveInvitePages(undefined, deskOnly, 'MANAGER')).toEqual([
      'service-desk',
    ]);
  });

  it('nobody can change someone above them', () => {
    expect(() => assertMayManage('MANAGER', 'ADMIN')).toThrow();
    expect(() => assertMayManage('ADMIN', 'OWNER')).toThrow();
    expect(() => assertMayManage(undefined, 'STAFF')).toThrow();
    expect(() => assertMayManage('MANAGER', 'STAFF')).not.toThrow();
  });
});
