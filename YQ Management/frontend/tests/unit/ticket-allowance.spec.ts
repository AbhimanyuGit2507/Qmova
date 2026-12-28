import { test, expect } from '@playwright/test';
import { ticketAllowanceNote } from '../../src/lib/ticket-allowance';

test('the team hears about the tickets of today before customers are turned away', () => {
  expect(ticketAllowanceNote(39, 50)).toBeNull();
  expect(ticketAllowanceNote(40, 50)).toEqual({
    full: false,
    text: '40 of 50 tickets for today are used. After that, new customers cannot join.',
  });
  expect(ticketAllowanceNote(50, 50)?.full).toBe(true);
  expect(ticketAllowanceNote(5000, 0)).toBeNull();
});
