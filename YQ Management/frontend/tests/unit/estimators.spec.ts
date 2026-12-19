import { test, expect } from '@playwright/test';
import {
  WEEKS_PER_MONTH,
  doorTime,
  formatMoney,
  messages,
  missedVisits,
  phoneTime,
  walkAways,
} from '../../src/lib/estimators';

test.describe('public-site estimators', () => {
  test('give no result until every input is a positive number', () => {
    expect(missedVisits({})).toBeNull();
    expect(missedVisits({ bookingsPerWeek: 0, noShowsOf10: 2, value: 100 })).toBeNull();
    expect(walkAways({ walkInsPerDay: 20, leaveOf10: 0, spend: 50, daysPerWeek: 6 })).toBeNull();
    expect(phoneTime({ callsPerDay: 10, minutesEach: 3, hourlyCost: null, daysPerWeek: 5 })).toBeNull();
    expect(doorTime({ guests: 300, secondsByList: 40, secondsByScan: 0, desks: 2 })).toBeNull();
    expect(messages({ visitsPerMonth: 1000, messagesPerVisit: 3, livePageShare: 0 })).toBeNull();
  });

  test('missed visits: known inputs give known outputs', () => {
    const r = missedVisits({ bookingsPerWeek: 100, noShowsOf10: 2, value: 50, recoveryPercent: 50 });
    expect(r).not.toBeNull();
    expect(r!.lost).toBeCloseTo(100 * 0.2 * 50 * WEEKS_PER_MONTH, 6);
    expect(r!.recovered).toBeCloseTo(r!.lost / 2, 6);
    // Out-of-range shares are clamped, not trusted.
    expect(missedVisits({ bookingsPerWeek: 10, noShowsOf10: 20, value: 1, recoveryPercent: 400 })!.recovered).toBeCloseTo(
      10 * 1 * 1 * WEEKS_PER_MONTH,
      6,
    );
  });

  test('walk-aways, phone time, door time and messages', () => {
    expect(walkAways({ walkInsPerDay: 30, leaveOf10: 1, spend: 200, daysPerWeek: 6 })!.lost).toBeCloseTo(
      30 * 0.1 * 200 * 6 * WEEKS_PER_MONTH,
      6,
    );
    const p = phoneTime({ callsPerDay: 12, minutesEach: 3, hourlyCost: 100, daysPerWeek: 5 })!;
    expect(p.hours).toBeCloseTo(0.6 * 5 * WEEKS_PER_MONTH, 6);
    expect(p.cost).toBeCloseTo(p.hours * 100, 6);
    const d = doorTime({ guests: 600, secondsByList: 45, secondsByScan: 9, desks: 3 })!;
    expect(d.listMinutes).toBeCloseTo((200 * 45) / 60, 6);
    expect(d.scanMinutes).toBeCloseTo((200 * 9) / 60, 6);
    expect(messages({ visitsPerMonth: 2000, messagesPerVisit: 3, livePageShare: 40 })!.avoided).toBeCloseTo(2400, 6);
  });

  test('money formatting for ZAR, USD, INR and GBP', () => {
    expect(formatMoney(1234.4, 'USD')).toBe('$1,234');
    expect(formatMoney(999.6, 'GBP')).toBe('£1,000');
    expect(formatMoney(120000, 'INR')).toBe('₹1,20,000');
    expect(formatMoney(12400, 'ZAR')).toMatch(/^R 12\s400$/u);
  });
});
