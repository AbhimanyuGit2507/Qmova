import { test, expect } from '@playwright/test';
import { scheduleDayStats } from '../../src/lib/schedule-stats';
import { ticketTotalCents } from '../../src/lib/currency';
import { taxDefaults } from '../../src/lib/tax-defaults';
import { mergeOnGroundStaff } from '../../src/lib/staff-list';
import { stageProgress } from '../../src/lib/stage-progress';
import { draftFromLocation } from '../../src/lib/location-draft';
import { userInitials } from '../../src/lib/user-initials';
import { tvPrivacyModeFor } from '../../src/lib/tv-privacy';
import { getVisitTimeEstimates } from '../../src/components/visit-sheet/helpers';
import { buildDay, normalizeSchedule, parseDay } from '../../src/components/common/ScheduleEditor';

test('online bookings count as booked, not as walk-ins', () => {
  const stats = scheduleDayStats({
    appointments: [{ status: 'SCHEDULED' }],
    visits: [
      { appointmentId: 'a1', source: 'APPOINTMENT' },
      { source: 'APPOINTMENT', scheduledTime: '2026-12-17T08:00:00Z', currentState: 'CHECKED_IN' },
      { source: 'WALK_IN', currentState: 'COMPLETED' },
    ],
  });
  expect(stats).toEqual({ booked: 2, walkins: 1, inProgress: 1, completed: 1 });
});

test('invoice total wins over a lower pending payment', () => {
  expect(ticketTotalCents({ status: 'PENDING', amount: 1000 }, { total: 1500 }, 1000)).toBe(1500);
  expect(ticketTotalCents({ status: 'PENDING', amount: 2000 }, { total: 1500 }, 0)).toBe(2000);
  expect(ticketTotalCents({ status: 'SUCCEEDED', amount: 1000 }, { total: 1500 }, 0)).toBe(1000);
  expect(ticketTotalCents(undefined, undefined, 700)).toBe(700);
});

test('tax defaults follow the tenant country', () => {
  expect(taxDefaults(['ZA'])).toMatchObject({ country: 'ZA', taxRegime: 'VAT', defaultTaxRatePercent: '15', taxInclusive: true });
  expect(taxDefaults([], 'Africa/Johannesburg').country).toBe('ZA');
  expect(taxDefaults([], 'Asia/Kolkata')).toMatchObject({ country: 'IN', taxRegime: 'GST', defaultTaxRatePercent: '18' });
  expect(taxDefaults(undefined, 'UTC')).toMatchObject({ country: 'OTHER', defaultTaxRatePercent: '0' });
});

test('a staff member with a login is listed once', () => {
  const users = [{ id: 'u1', userId: 'u1' }];
  const staff = [{ id: 's1', userId: 'u1' }, { id: 's2', userId: null }];
  expect(mergeOnGroundStaff(users, staff).map((s) => s.id)).toEqual(['u1', 's2']);
});

test('skipped stages are not counted as fulfilled', () => {
  expect(stageProgress([{ status: 'SKIPPED' }, { status: 'DONE' }])).toMatchObject({ done: 2, fulfilled: 1, total: 2 });
});

test('a new location takes the existing branch timezone', () => {
  expect(draftFromLocation(null, 'Africa/Johannesburg').timezone).toBe('Africa/Johannesburg');
});

test('avatar initials come from the name before the email', () => {
  expect(userInitials({ name: 'Thandi Nkosi', email: 'admin@x.co' })).toBe('TN');
  expect(userInitials({ name: 'Cher', email: 'admin@x.co' })).toBe('CH');
  expect(userInitials({ email: 'admin@x.co' })).toBe('AD');
  expect(userInitials(null)).toBe('??');
});

test('a closed visit has no estimated wait or finish', () => {
  for (const currentState of ['CANCELLED', 'NO_SHOW', 'COMPLETED']) {
    expect(getVisitTimeEstimates({ currentState }, 3)).toMatchObject({ estWaitMins: null, estFinishTimeStr: null });
  }
});

test('future unarrived CONFIRMED appointment anchors wait and finish to scheduled start, not walk-in now', () => {
  const nowMs = new Date('2026-12-18T09:48:00Z').getTime();
  const est = getVisitTimeEstimates(
    {
      source: 'APPOINTMENT',
      currentState: 'CONFIRMED',
      scheduledTime: '2026-12-18T10:30:00Z',
      service: { expectedDuration: 15 },
    },
    0,
    undefined,
    { tz: 'UTC', nowMs },
  );
  expect(est.estWaitMins).toBe(42);
  expect(est.isReadyNow).toBe(false);
  expect(est.isScheduledWait).toBe(true);
  expect(est.estTotalMins).toBe(15);
  expect(est.estFinishTimeStr).toMatch(/10:45/);
});

test('ScheduleEditor helpers normalize capitalized days and merge overlapping/out-of-range breaks', () => {
  const norm = normalizeSchedule({
    Monday: [{ start: '09:00', end: '17:00' }],
    monday: [],
  });
  expect(norm.monday).toEqual([{ start: '09:00', end: '17:00' }]);

  const slots = buildDay(
    { start: '09:00', end: '17:00', isClosed: false },
    [
      { start: '08:00', end: '10:00' },
      { start: '12:00', end: '13:00' },
      { start: '12:30', end: '13:30' },
    ],
  );
  expect(slots).toEqual([
    { start: '10:00', end: '12:00' },
    { start: '13:30', end: '17:00' },
  ]);
  expect(parseDay(slots)).toEqual({
    base: { start: '10:00', end: '17:00', isClosed: false },
    breaks: [{ start: '12:00', end: '13:30' }],
  });
});

test('a healthcare tenant that never chose a TV privacy mode masks names', () => {
  for (const businessType of ['healthcare', 'hospital', 'dental_clinic']) {
    expect(tvPrivacyModeFor({ businessType })).toBe('MASKED_NAME');
  }
  expect(tvPrivacyModeFor({ businessType: 'salon' })).toBe('FULL_NAME');
  expect(tvPrivacyModeFor({ businessType: 'hospital', strictPrivacyMode: true })).toBe('TICKET_ONLY');
  expect(tvPrivacyModeFor({ businessType: 'hospital', customerExperience: { tvPrivacyMode: 'FULL_NAME' } })).toBe('FULL_NAME');
});
