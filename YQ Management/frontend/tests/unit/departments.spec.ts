import { expect, test } from '@playwright/test';
import { patientRecordAccess, withPatientRecordAccess } from '../../src/lib/clinical-grant';
import { departmentsOf, groupByDepartment } from '../../src/lib/departments';

const s = (name: string, department?: string | null) => ({ name, department });

test('one department is not worth a heading', () => {
  const list = [s('X-ray', 'Radiology'), s('Consultation')];
  expect(groupByDepartment(list)).toEqual([{ name: null, services: list }]);
  expect(departmentsOf([s('a', ' '), s('b', null)])).toEqual([]);
});

test('groups by department and keeps services without one, last', () => {
  const groups = groupByDepartment([s('Consultation'), s('X-ray', 'Radiology'), s('Filling', 'Dental'), s('MRI', 'Radiology')]);
  expect(groups.map((g) => [g.name, g.services.map((x) => x.name)])).toEqual([
    ['Dental', ['Filling']],
    ['Radiology', ['X-ray', 'MRI']],
    [null, ['Consultation']],
  ]);
});

test('patient record access does not disturb the other permissions', () => {
  const pages = ['my-desk', 'settings-team', 'clinical:write'];
  expect(patientRecordAccess(pages)).toBe('edit');
  const view = withPatientRecordAccess(pages, 'view');
  expect(view).toEqual(['my-desk', 'settings-team', 'clinical:read']);
  expect(patientRecordAccess(view)).toBe('view');
  expect(withPatientRecordAccess(view, 'none')).toEqual(['my-desk', 'settings-team']);
});
