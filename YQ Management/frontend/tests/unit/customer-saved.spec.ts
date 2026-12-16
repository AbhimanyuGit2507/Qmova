import { test, expect } from '@playwright/test';
import { customerSavedMessage } from '../../src/lib/customer-saved';

const now = Date.parse('2026-12-17T12:00:00Z');

test('a new record says saved', () => {
  expect(customerSavedMessage({ createdAt: '2026-12-17T11:59:59Z' }, now)).toBe('Customer saved');
  expect(customerSavedMessage(undefined, now)).toBe('Customer saved');
});

test('a record that was already there is reported as reused', () => {
  expect(customerSavedMessage({ createdAt: '2026-11-01T09:00:00Z' }, now)).toBe(
    'This customer already exists. No new record was added.',
  );
});
