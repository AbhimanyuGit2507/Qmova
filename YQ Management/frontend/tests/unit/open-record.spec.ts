import { test, expect } from '@playwright/test';
import { openRecord } from '../../src/components/visit-sheet/helpers';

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
