import { test, expect } from '@playwright/test';
import { openRecord , canReschedule } from '../../src/components/visit-sheet/helpers';

test.describe('openRecord', () => {
  test('a booking with a visit opens as that visit', () => {
    const item = { id: 'apt1', _type: 'Appointment', status: 'CONFIRMED', currentState: 'CONFIRMED', updatedAt: 'x', visits: [{ id: 'v1' }], customer: { name: 'A' } };
    expect(openRecord(item)).toEqual({ id: 'v1', appointmentId: 'apt1', _type: 'Visit', customer: { name: 'A' } });
  });
  test('a booking with no visit stays as it is', () => {
    const item = { id: 'apt1', _type: 'Appointment', visits: [] };
    expect(openRecord(item)).toBe(item);
  });
});

test('of several visits, opens the one booked for that appointment time', () => {
  const item = {
    id: 'apt1',
    scheduledStart: '2026-12-20T13:00:00Z',
    visits: [
      { id: 'other-day', scheduledTime: '2026-12-27T13:00:00Z', currentState: 'SCHEDULED' },
      { id: 'cancelled', scheduledTime: '2026-12-20T13:00:00Z', currentState: 'CANCELLED' },
      { id: 'this-one', scheduledTime: '2026-12-20T13:00:00Z', currentState: 'SCHEDULED' },
    ],
  };
  expect(openRecord(item).id).toBe('this-one');
});

test('a booking with no visit stays an appointment, never looked up as a visit', () => {
  const item = { id: 'apt1', scheduledStart: '2026-12-20T13:00:00Z', status: 'CONFIRMED', visits: [] };
  expect(openRecord(item)).toEqual({ ...item, _type: 'Appointment' });
});

test('a booking that already has a visit can still be rescheduled until the customer arrives', () => {
  expect(canReschedule({ id: 'v1', appointmentId: 'a1', currentState: 'SCHEDULED' })).toBe(true);
  expect(canReschedule({ id: 'a2', _type: 'Appointment' })).toBe(true);
  expect(canReschedule({ id: 'v1', appointmentId: 'a1', currentState: 'IN_SERVICE' })).toBe(false);
  expect(canReschedule({ id: 'v2', currentState: 'SCHEDULED' })).toBe(false);
});
