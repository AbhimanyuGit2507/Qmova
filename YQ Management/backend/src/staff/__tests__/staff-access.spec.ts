import { StaffService } from '../staff.service';
import { mayPassOnInvite } from '../../auth/assignable-role.util';
import {
  isHealthcareBusiness,
  resolveTvPrivacyMode,
} from '../../common/privacy.util';
import { BUSINESS_CATALOG } from '../../service-flow/business-catalog';
import { filterTeamForViewer } from '../../users/users.service';

const manager = { role: 'MANAGER', allowedPages: ['settings-team'] };
const owner = { role: 'OWNER' };

const make = (staff: Record<string, unknown>) => {
  const prisma = {
    staff: {
      count: jest.fn().mockResolvedValue(0),
      findFirst: jest.fn().mockResolvedValue(staff),
      findMany: jest.fn().mockResolvedValue([staff]),
      update: jest.fn().mockResolvedValue(staff),
      create: jest.fn().mockResolvedValue(staff),
    },
    user: {
      findMany: jest
        .fn()
        .mockImplementation(({ where }: any) =>
          Promise.resolve(
            where.role ? [] : [{ id: 'doc', allowedPages: ['clinical:write'] }],
          ),
        ),
    },
  };
  return {
    prisma,
    service: new StaffService(
      prisma as never,
      {} as never,
      { checkLimit: jest.fn() } as never,
    ),
  };
};

const doctor = {
  id: 's1',
  userId: 'doc',
  email: 'doc@x.test',
  title: 'Doctor',
  deskToken: 'secret',
  services: [],
};

describe('who can reach patient records through a staff profile', () => {
  it('stops a manager giving out a clinical job title', async () => {
    const { service, prisma } = make({ ...doctor, title: 'Host' });
    for (const dto of [{ title: 'Nurse' }, { skills: ['Doctor'] }]) {
      await expect(service.update('s1', 't', dto, manager)).rejects.toThrow(
        'patient records',
      );
      await expect(
        service.create('t', { name: 'A', ...dto }, manager),
      ).rejects.toThrow('patient records');
    }
    expect(prisma.staff.update).not.toHaveBeenCalled();
    await service.update('s1', 't', { title: 'Nurse' }, owner);
    expect(prisma.staff.update).toHaveBeenCalled();
  });

  it('stops a manager moving a doctor profile to another account', async () => {
    const { service } = make(doctor);
    await expect(
      service.update('s1', 't', { email: 'me@x.test' }, manager),
    ).rejects.toThrow('patient records');
    await expect(
      service.create('t', { name: 'A', userId: 'doc' }, manager),
    ).rejects.toThrow('patient records');
  });

  it("hides a doctor's desk link from a manager without access", async () => {
    const { service } = make(doctor);
    expect((await service.findAll('t', undefined, manager))[0].deskToken).toBe(
      null,
    );
    expect((await service.findAll('t', undefined, owner))[0].deskToken).toBe(
      'secret',
    );
    await expect(service.generateDeskToken('s1', 't', manager)).rejects.toThrow(
      'patient records',
    );
    const row = {
      id: 'u',
      allowedPages: ['clinical:read'],
      deskToken: 'secret',
    };
    expect(filterTeamForViewer([row], manager)[0].deskToken).toBe(null);
  });

  it('answers the public provider list with an explicit set of fields', async () => {
    const { service, prisma } = make(doctor);
    await service.findAvailableForService('t', 'svc');
    const { select } = prisma.staff.findMany.mock.calls[0][0];
    for (const field of ['deskToken', 'email', 'phone', 'userId'])
      expect(select[field]).toBeUndefined();
  });
});

it('a manager sees only the invites they could have made', () => {
  const actor = { ...manager, allowedLocationIds: ['a'] };
  const see = (i: object) =>
    mayPassOnInvite({ role: 'STAFF', ...i } as never, actor);
  expect(see({ allowedLocationIds: ['a'] })).toBe(true);
  expect(see({ allowedLocationIds: [] })).toBe(false);
  expect(see({ allowedLocationIds: ['a', 'b'] })).toBe(false);
  expect(see({ allowedLocationIds: ['a'], role: 'ADMIN' })).toBe(false);
  expect(
    see({ allowedLocationIds: ['a'], allowedPages: ['clinical:read'] }),
  ).toBe(false);
});

it.each([
  ['general_practice', true],
  ['gp_clinic', true],
  ['physio_allied', true],
  ['Physiotherapy', true],
  ['GP rooms', true],
  ['hair_salon', false],
  ['spa_wellness', false],
  ['car_wash', false],
  [null, false],
])('%s is healthcare: %s', (type, expected) => {
  expect(isHealthcareBusiness(type)).toBe(expected);
});

it('the dashboard hides names on the TV for the same businesses', () => {
  const file = '../../../../frontend/src/lib/tv-privacy';
  const { tvPrivacyModeFor } = jest.requireActual<{
    tvPrivacyModeFor: (t: { businessType: string }) => string;
  }>(file);
  const types = BUSINESS_CATALOG.flatMap((i) => [
    i.key,
    ...i.subTypes.map((s) => s.key),
  ]);
  for (const businessType of [...types, 'GP rooms', 'Physio studio', 'Garage'])
    expect([businessType, tvPrivacyModeFor({ businessType })]).toEqual([
      businessType,
      resolveTvPrivacyMode({ businessType }),
    ]);
});

describe('listing the staff of one branch', () => {
  it('does not make a second record for someone at another branch', async () => {
    const { service, prisma } = make(doctor);
    const nurse = { id: 'u2', email: 'nurse@x.test', name: 'Nurse' };
    prisma.staff.findMany.mockImplementation(({ where }: any) =>
      Promise.resolve(
        where.OR ? [doctor] : [doctor, { userId: 'u2', email: nurse.email }],
      ),
    );
    prisma.user.findMany.mockImplementation(({ where }: any) =>
      Promise.resolve(where.role ? [nurse] : []),
    );
    const list = await service.findAll('t', 'branch-1', owner);
    expect(list).toHaveLength(1);
    expect(prisma.staff.create).not.toHaveBeenCalled();
  });
});
