import { test, expect } from '@playwright/test';
import { formatBranchTime, formatBranchDate, branchInstant, fromBranchWall, isLaterBranchDay, locationZone, toBranchWall } from '../../src/lib/branch-time';

const iso = '2026-12-16T13:30:00Z';
test.describe('branch time', () => {
  test('shows the branch clock, not the device clock', () => {
    expect(formatBranchTime(iso, 'Africa/Johannesburg', { hour: '2-digit', minute: '2-digit', hour12: false })).toBe('15:30');
    expect(formatBranchTime(iso, 'Asia/Calcutta', { hour: '2-digit', minute: '2-digit', hour12: false })).toBe('19:00');
  });
  test('date can differ by zone', () => {
    expect(formatBranchDate('2026-12-16T23:30:00Z', 'Africa/Johannesburg', { day: 'numeric' })).toBe('17');
    expect(formatBranchDate('2026-12-16T23:30:00Z', 'UTC', { day: 'numeric' })).toBe('16');
  });
  test('bad or missing zone does not throw', () => {
    expect(() => formatBranchTime(iso, 'Not/AZone')).not.toThrow();
    expect(() => formatBranchTime(iso, null)).not.toThrow();
  });
});

test('branchInstant saves the branch wall time', () => {
  expect(branchInstant('2026-12-20', '15:00', 'Africa/Johannesburg').toISOString()).toBe('2026-12-20T13:00:00.000Z');
});

test('toBranchWall and fromBranchWall round-trip', () => {
  const at = new Date('2026-12-20T13:00:00Z');
  const wall = toBranchWall(at, 'Africa/Johannesburg');
  expect([wall.getDate(), wall.getHours(), wall.getMinutes()]).toEqual([20, 15, 0]);
  expect(fromBranchWall(wall, 'Africa/Johannesburg').getTime()).toBe(at.getTime());
});

test('wall time on a DST change day', () => {
  expect(branchInstant('2026-03-29', '09:00', 'Europe/London').toISOString()).toBe('2026-03-29T08:00:00.000Z');
});

test('a bad zone falls back to the device zone', () => {
  const at = new Date();
  expect(toBranchWall(at, 'Nope/Zone').getTime()).toBe(at.getTime());
});

test('locationZone picks the item branch, then the selected one, then the first', () => {
  const locations = [
    { id: 'a', timezone: 'Africa/Johannesburg' },
    { id: 'b', timezone: 'Europe/London' },
  ];
  expect(locationZone(locations, 'b', 'a')).toBe('Europe/London');
  expect(locationZone(locations, undefined, 'b')).toBe('Europe/London');
  expect(locationZone(locations, undefined, 'all')).toBe('Africa/Johannesburg');
  expect(locationZone([], 'x')).toBeUndefined();
});

test('locationZone never returns a zone Intl would throw on', () => {
  expect(locationZone([{ id: 'a', timezone: 'Nope/Zone' }], 'a')).toBeUndefined();
});

test('isLaterBranchDay compares calendar days in the branch zone', () => {
  const now = Date.parse('2026-12-20T21:30:00Z'); // 23:30 in Johannesburg
  expect(isLaterBranchDay('2026-12-20T22:30:00Z', 'Africa/Johannesburg', now)).toBe(true);
  expect(isLaterBranchDay('2026-12-20T05:00:00Z', 'Africa/Johannesburg', now)).toBe(false);
});
