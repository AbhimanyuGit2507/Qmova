import { expect, test } from '@playwright/test';
import { openSignup, readSignupEvent } from '../../src/lib/whatsapp-signup';

const finish = {
  type: 'WA_EMBEDDED_SIGNUP',
  event: 'FINISH',
  data: { waba_id: '1022', phone_number_id: '1044' },
};

test('reads the numbers Facebook sends', () => {
  const expected = { type: 'finished', wabaId: '1022', phoneNumberId: '1044' };
  expect(readSignupEvent('https://www.facebook.com', JSON.stringify(finish))).toEqual(expected);
  expect(readSignupEvent('https://web.facebook.com', finish)).toEqual(expected);
});

test('ignores messages from anywhere else', () => {
  for (const origin of [
    'http://www.facebook.com',
    'https://evilfacebook.com',
    'https://facebook.com.evil.example',
    'null',
  ])
    expect(readSignupEvent(origin, finish)).toBeNull();
  expect(readSignupEvent('https://www.facebook.com', 'not json')).toBeNull();
});

test.describe('the sign-up window', () => {
  let listeners: Set<(e: unknown) => void>;
  const post = (data: unknown) =>
    [...listeners].forEach((fn) => fn({ origin: 'https://www.facebook.com', data }));
  const sdk = (code: string | null, before: () => void = () => {}) => ({
    init: () => {},
    login: (done: (r: { authResponse: { code: string } | null }) => void) => {
      before();
      done({ authResponse: code ? { code } : null });
    },
  });

  test.beforeEach(() => {
    listeners = new Set();
    (globalThis as Record<string, unknown>).window = {
      addEventListener: (_: string, fn: (e: unknown) => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: (e: unknown) => void) => listeners.delete(fn),
    };
  });
  test.afterEach(() => {
    delete (globalThis as Record<string, unknown>).window;
  });

  test('joins the code and the numbers in either order', async () => {
    const expected = { code: 'abc', wabaId: '1022', phoneNumberId: '1044' };
    expect(await openSignup(sdk('abc', () => post(finish)), 'c')).toMatchObject(expected);
    const later = openSignup(sdk('abc'), 'c');
    post(finish);
    expect(await later).toMatchObject(expected);
    expect(listeners.size).toBe(0);
  });

  test('treats a closed window as a change of mind, not an error', async () => {
    expect(await openSignup(sdk(null), 'c')).toBeNull();
    expect(listeners.size).toBe(0);
  });
});
