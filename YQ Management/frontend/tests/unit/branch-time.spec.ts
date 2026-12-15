import { test, expect } from '@playwright/test';
import { formatBranchTime, formatBranchDate } from '../../src/lib/branch-time';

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
