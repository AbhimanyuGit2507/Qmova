import { expect, test } from '@playwright/test';
import { worksAt, worksEverywhere } from '../../src/lib/access-scope';

const at = (...locationIds: string[]) => ({ all: false, locationIds });

test('someone given no branch sees none, not all of them', () => {
  const nobody = { role: 'MANAGER', allowedLocationIds: [], branchScope: at() };
  expect(worksEverywhere(nobody)).toBe(false);
  expect(worksAt(nobody, 'north')).toBe(false);
});

test('someone at one branch works there and nowhere else', () => {
  const person = { role: 'STAFF', allowedLocationIds: ['north'], branchScope: at('north') };
  expect(worksAt(person, 'north')).toBe(true);
  expect(worksAt(person, 'south')).toBe(false);
  expect(worksAt(person, null)).toBe(false);
});

test('owners and admins work everywhere', () => {
  for (const role of ['OWNER', 'ADMIN', 'SUPER_ADMIN']) expect(worksAt({ role }, 'south')).toBe(true);
});

test('a saved sign-in from before still counts', () => {
  expect(worksEverywhere({ role: 'STAFF', allowedLocationIds: [] })).toBe(true);
  expect(worksAt({ role: 'STAFF', allowedLocationIds: ['north'] }, 'south')).toBe(false);
});
