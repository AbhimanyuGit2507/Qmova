import { test, expect } from '@playwright/test';
import { deskState, isRecentlyCalled } from '../../src/lib/called';

const now = Date.parse('2026-12-15T10:10:00Z');
test.describe('isRecentlyCalled', () => {
  test('waiting visit called 2 minutes ago', () =>
    expect(isRecentlyCalled('WAITING', { lastAnnouncedAt: '2026-12-15T10:08:00Z' }, now)).toBe(true));
  test('call older than 10 minutes expires', () =>
    expect(isRecentlyCalled('WAITING', { lastAnnouncedAt: '2026-12-15T09:58:00Z' }, now)).toBe(false));
  test('once service starts it is no longer called', () =>
    expect(isRecentlyCalled('IN_SERVICE', { lastAnnouncedAt: '2026-12-15T10:09:00Z' }, now)).toBe(false));
  test('explicit CALLED state and missing data', () => {
    expect(isRecentlyCalled('CALLED', null, now)).toBe(true);
    expect(isRecentlyCalled('WAITING', undefined, now)).toBe(false);
    expect(isRecentlyCalled('WAITING', { lastAnnouncedAt: 'junk' }, now)).toBe(false);
  });
});

test.describe('deskState', () => {
  test('a waiting visit just called reads as Called after a refetch', () =>
    expect(deskState({ currentState: 'WAITING', metadata: { lastAnnouncedAt: new Date().toISOString() } })).toBe('CALLED'));
  test('a started visit reads as in service even if it was just called', () =>
    expect(deskState({ currentState: 'IN_SERVICE', metadata: { lastAnnouncedAt: new Date().toISOString() } })).toBe('IN_SERVICE'));
});
