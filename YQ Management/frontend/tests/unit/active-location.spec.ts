import { test, expect } from '@playwright/test';
import { resolveActiveLocation } from '../../src/lib/active-location';

const ids = ['a', 'b'];

test('a valid choice wins over the saved one', () => {
  expect(resolveActiveLocation('b', 'a', ids, false)).toBe('b');
});

test('the saved branch is restored when it is still allowed', () => {
  expect(resolveActiveLocation(null, 'b', ids, false)).toBe('b');
});

test('a saved "all" is only restored for admins', () => {
  expect(resolveActiveLocation(null, 'all', ids, false)).toBe('a');
  expect(resolveActiveLocation(null, 'all', ids, true)).toBe('all');
});

test('a branch that is no longer allowed falls back to the default', () => {
  expect(resolveActiveLocation('gone', 'gone', ids, false)).toBe('a');
  expect(resolveActiveLocation('gone', null, ids, true)).toBe('all');
});

test('no branches means none, apart from an explicit "all"', () => {
  expect(resolveActiveLocation(null, 'a', [], true)).toBeNull();
  expect(resolveActiveLocation('all', null, [], true)).toBe('all');
});
