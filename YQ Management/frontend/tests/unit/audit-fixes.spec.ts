import { test, expect } from '@playwright/test';
import { scheduleDayStats } from '../../src/lib/schedule-stats';
import { ticketTotalCents } from '../../src/lib/currency';
import { taxDefaults } from '../../src/lib/tax-defaults';
import { mergeOnGroundStaff } from '../../src/lib/staff-list';
import { stageProgress } from '../../src/lib/stage-progress';
import { draftFromLocation } from '../../src/lib/location-draft';
import { userInitials } from '../../src/lib/user-initials';
import { tvPrivacyModeFor } from '../../src/lib/tv-privacy';
import { visitFacts } from '../../src/components/visit-sheet/visit-facts';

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

test('skipped stages are not counted', () => {
  expect(stageProgress([{ status: 'SKIPPED' }, { status: 'DONE' }])).toMatchObject({ done: 1, total: 1 });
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

const factsAt = (visit: Record<string, unknown>, now: string) =>
  Object.fromEntries(visitFacts(visit, 'UTC', new Date(now).getTime()).map((f) => [f.label, f.value]));

test('a closed visit has no estimated wait or finish', () => {
  for (const currentState of ['CANCELLED', 'NO_SHOW', 'COMPLETED']) {
    const facts = factsAt({ currentState, line: { waitingAhead: 1, waitMinutes: 45 } }, '2026-12-18T09:48:00Z');
    expect(facts).not.toHaveProperty('Wait from now');
    expect(facts).not.toHaveProperty('Should finish');
  }
});

test('someone who waits sees the wait of the line, not "none"', () => {
  const visit = { currentState: 'WAITING', waitingStart: '2026-12-18T09:40:00Z', service: { expectedDuration: 15 } };
  const wait = (line: object) => factsAt({ ...visit, line }, '2026-12-18T09:48:00Z')['Wait from now'];
  expect(wait({ waitingAhead: 3, waitMinutes: 45 })).toBe('About 45m');
  expect(wait({ waitingAhead: 0, waitMinutes: 0 })).toBe('None');
});

test('someone booked who is not here yet counts down to the booked time, not a wait in the line', () => {
  const facts = factsAt(
    {
      source: 'APPOINTMENT',
      currentState: 'CONFIRMED',
      scheduledTime: '2026-12-18T10:30:00Z',
      service: { expectedDuration: 15 },
    },
    '2026-12-18T09:48:00Z',
  );
  expect(facts['Starts in']).toBe('42m');
  expect(facts['Booked for']).toMatch(/10:30.* to 10:45/);
  expect(facts).not.toHaveProperty('Wait from now');
});

test('a healthcare tenant that never chose a TV privacy mode masks names', () => {
  for (const businessType of ['healthcare', 'hospital', 'dental_clinic']) {
    expect(tvPrivacyModeFor({ businessType })).toBe('MASKED_NAME');
  }
  expect(tvPrivacyModeFor({ businessType: 'salon' })).toBe('FULL_NAME');
  expect(tvPrivacyModeFor({ businessType: 'hospital', strictPrivacyMode: true })).toBe('TICKET_ONLY');
  expect(tvPrivacyModeFor({ businessType: 'hospital', customerExperience: { tvPrivacyMode: 'FULL_NAME' } })).toBe('FULL_NAME');
});
