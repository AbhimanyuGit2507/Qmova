import { filterTeamForViewer } from '../users.service';

const rows = [
  {
    id: 'o',
    name: 'Olu',
    email: 'o@example.com',
    role: 'OWNER',
    allowedLocationIds: [],
    deskToken: 'x',
  },
  {
    id: 'n',
    name: 'Nia',
    email: 'n@example.com',
    role: 'STAFF',
    allowedLocationIds: ['north'],
    deskToken: 'y',
  },
  {
    id: 's',
    name: 'Sam',
    email: 's@example.com',
    role: 'STAFF',
    allowedLocationIds: ['south'],
    deskToken: 'z',
  },
  {
    id: 'i',
    email: 'inv@example.com',
    role: 'STAFF',
    isInvite: true,
    code: 'ABC12345',
  },
];
const scope = (ids: string[], all = false) => ({
  all,
  locationIds: ids,
  serviceIds: [],
  source: 'membership',
});

describe('filterTeamForViewer', () => {
  it('owner and admin see everything', () => {
    expect(
      filterTeamForViewer(rows, {
        role: 'OWNER',
        branchScope: scope([], true),
      } as any),
    ).toHaveLength(4);
    expect(
      filterTeamForViewer(rows, {
        role: 'ADMIN',
        branchScope: scope([], true),
      } as any),
    ).toHaveLength(4);
  });
  it('manager sees overlapping members, no invites', () => {
    const out = filterTeamForViewer(rows, {
      role: 'MANAGER',
      branchScope: scope(['north']),
    } as any);
    expect(out.map((r) => r.id).sort()).toEqual(['n', 'o']);
    expect(out[0].email).toBeDefined();
  });
  it('staff get id, name, role only', () => {
    const out = filterTeamForViewer(rows, {
      role: 'STAFF',
      branchScope: scope(['north']),
    } as any);
    expect(out.map((r) => r.id).sort()).toEqual(['n', 'o']);
    for (const r of out)
      expect(Object.keys(r).sort()).toEqual(['id', 'name', 'role']);
  });
});
