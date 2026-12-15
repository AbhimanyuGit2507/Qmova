import { test, expect } from '@playwright/test';
import { clientIpFromRequest } from '../../src/lib/ssr-fetch';

const req = (xff: string | undefined, sock?: string) =>
  ({
    headers: xff === undefined ? {} : { 'x-forwarded-for': xff },
    socket: { remoteAddress: sock },
  }) as never;

test('uses the rightmost valid X-Forwarded-For entry', () => {
  expect(clientIpFromRequest(req('1.1.1.1, 9.9.9.9'))).toBe('9.9.9.9');
});

test('falls back to the socket and strips ::ffff:', () => {
  expect(clientIpFromRequest(req(undefined, '::ffff:10.0.0.7'))).toBe('10.0.0.7');
});

test('rejects garbage and falls back', () => {
  expect(clientIpFromRequest(req('nope', '10.0.0.8'))).toBe('10.0.0.8');
});

test('returns null when nothing is usable', () => {
  expect(clientIpFromRequest(req('nope'))).toBeNull();
});
