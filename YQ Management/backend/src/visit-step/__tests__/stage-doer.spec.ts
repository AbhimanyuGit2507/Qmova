import { ForbiddenException } from '@nestjs/common';
import { assertMayDo, mayDo, stageAt, stageFor } from '../stage-doer';

const nurse = { role: 'STAFF', jobTitle: 'Senior Nurse' };
const doctor = { role: 'STAFF', jobTitle: 'Doctor' };

describe('who does a stage', () => {
  it('goes by job title, whatever the capitals or the words around it', () => {
    expect(mayDo(nurse, ['nurse'])).toBe(true);
    expect(mayDo(doctor, ['Nurse'])).toBe(false);
    expect(mayDo({ role: 'STAFF', skills: ['x-ray'] }, ['X-ray'])).toBe(true);
  });

  it('is anyone when nobody on the team has the title', () => {
    expect(stageFor(['Nurse'], [doctor])).toEqual([]);
    expect(stageFor(['Nurse'], [doctor, nurse])).toEqual(['Nurse']);
    expect(mayDo(doctor, [])).toBe(true);
  });

  it('leaves owners and the front desk free to run the board', () => {
    expect(mayDo({ role: 'OWNER' }, ['Doctor'])).toBe(true);
    expect(mayDo({ role: 'MANAGER' }, ['Doctor'])).toBe(true);
  });

  it('finds the stage being done, or else the one waited for', () => {
    const done = { status: 'DONE' };
    const waiting = { status: 'QUEUED' };
    const active = { status: 'ACTIVE' };
    expect(stageAt([done, waiting])).toBe(waiting);
    expect(stageAt([done, waiting, active])).toBe(active);
    expect(stageAt(undefined)).toBeUndefined();
  });

  it('refuses a member of staff who has another job', async () => {
    const db = {
      staff: {
        findMany: jest.fn().mockResolvedValue([
          { title: 'Nurse', skills: [] },
          { title: 'Doctor', skills: [] },
        ]),
        findFirst: jest.fn().mockResolvedValue({ title: 'Nurse', skills: [] }),
      },
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ role: 'STAFF', skills: [], email: 'n@x.test' }),
      },
    } as any;
    await expect(assertMayDo(db, 't1', 'u1', ['Nurse'])).resolves.toBe(
      undefined,
    );
    await expect(assertMayDo(db, 't1', 'u1', ['Doctor'])).rejects.toThrow(
      ForbiddenException,
    );
    await expect(assertMayDo(db, 't1', 'SYSTEM', ['Doctor'])).resolves.toBe(
      undefined,
    );
  });
});
