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

  it('nobody can change someone above them', () => {
    expect(() => assertMayManage('MANAGER', 'ADMIN')).toThrow();
    expect(() => assertMayManage('ADMIN', 'OWNER')).toThrow();
    expect(() => assertMayManage(undefined, 'STAFF')).toThrow();
    expect(() => assertMayManage('MANAGER', 'STAFF')).not.toThrow();
  });
});
