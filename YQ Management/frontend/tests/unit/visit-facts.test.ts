import test from 'node:test';
import assert from 'node:assert/strict';
import { isForLater, visitFacts } from '../../src/components/visit-sheet/visit-facts.ts';

const TZ = 'Africa/Johannesburg';
const NOW = new Date('2026-12-24T08:00:00Z').getTime(); // 10:00 in Johannesburg
const service = { name: 'Haircut', expectedDuration: 45 };
const show = (visit: Record<string, unknown>) =>
  Object.fromEntries(visitFacts({ service, ...visit }, TZ, NOW).map((f) => [f.label, f.value]));

test('a booking for another day says the day, who with, and nothing about a line', () => {
  const visit = {
    currentState: 'SCHEDULED',
    source: 'APPOINTMENT',
    createdAt: '2026-12-20T08:00:00Z',
    scheduledTime: '2026-12-29T05:45:00Z',
    staff: { name: 'Ayanda' },
  };
  const facts = show(visit);
  assert.match(facts['Booked for'], /29/);
  assert.match(facts['Booked for'], /Tue/);
  assert.equal(facts['Starts in'], '5 days');
  assert.equal(facts['With'], 'Ayanda');
  assert.equal(show({ ...visit, scheduledTime: '2026-12-25T21:00:00Z' })['Starts in'], '1 day');
  assert.deepEqual(Object.keys(facts), ['Booked for', 'Starts in', 'Service', 'With']);
});

test('someone waiting: how long, how many first, how much longer', () => {
  const facts = show({
    currentState: 'WAITING',
    source: 'KIOSK',
    createdAt: '2026-12-24T07:40:00Z',
    waitingStart: '2026-12-24T07:40:00Z',
    line: { waitingAhead: 2, waitMinutes: 35 },
  });
  assert.equal(facts['Waiting for'], '20m');
  assert.equal(facts['People ahead'], '2');
  assert.equal(facts['Wait from now'], 'About 35m');
  assert.equal(facts['Came by'], 'Kiosk');
});

test('someone early for a booking is told about by the booked time, not the line', () => {
  const facts = show({
    currentState: 'CHECKED_IN',
    scheduledTime: '2026-12-24T09:00:00Z',
    checkInTime: '2026-12-24T07:55:00Z',
    line: { waitingAhead: 0, waitMinutes: 1 },
  });
  assert.match(facts['Their turn'], /11/);
  assert.equal(facts['People ahead'], undefined);
});

test('in service: since when, and when it should end', () => {
  const visit = { currentState: 'IN_SERVICE', createdAt: '2026-12-24T07:00:00Z', serviceStart: '2026-12-24T07:50:00Z' };
  assert.equal(show(visit)['In service for'], '10m 00s');
  assert.match(show(visit)['Should finish'], /10:35/);
  assert.equal(show({ ...visit, serviceStart: '2026-12-24T07:00:00Z' })['Should finish'], 'Any minute now');
});

test('a finished visit stops counting', () => {
  const facts = show({
    currentState: 'COMPLETED',
    waitingStart: '2026-12-24T05:00:00Z',
    serviceStart: '2026-12-24T05:15:00Z',
    completedAt: '2026-12-24T05:45:00Z',
  });
  assert.equal(facts['Waited'], '15m');
  assert.equal(facts['Service took'], '30m');
  assert.equal(facts['Waiting for'], undefined);
});

test('stages are shown only when there is more than one', () => {
  const step = (name: string, status: string) => ({ id: name, name, status });
  const facts = show({
    currentState: 'IN_SERVICE',
    serviceStart: '2026-12-24T07:50:00Z',
    visitSteps: [step('Wash', 'DONE'), step('Cut', 'ACTIVE'), step('Pay', 'PENDING')],
  });
  assert.equal(facts['Stage now'], 'Cut');
  assert.equal(facts['After that'], 'Pay');
});

test('a booking can only be checked in on its own day at the branch', () => {
  const booking = (scheduledTime: string) => ({ currentState: 'SCHEDULED', scheduledTime });
  const tomorrow = new Date(Date.now() + 36 * 3_600_000).toISOString();
  assert.equal(isForLater(booking(tomorrow), TZ), true);
  assert.equal(isForLater(booking(new Date().toISOString()), TZ), false);
  assert.equal(isForLater({ currentState: 'WAITING', scheduledTime: tomorrow }, TZ), false);
});
