import { isPlatformOrigin, mayUseSession } from '../platform-origin';

const env = {
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://qmova.yqbuddy.com',
  BACKEND_URL: 'https://api.qmova.yqbuddy.com',
  EXTRA_ALLOWED_ORIGINS: 'https://partner.example, ',
} as NodeJS.ProcessEnv;

describe('which pages act for signed-in staff', () => {
  it.each([
    'https://qmova.yqbuddy.com',
    'https://acme.qmova.yqbuddy.com',
    'https://partner.example',
    'http://localhost:3001',
  ])('takes our own page %s', (origin) => {
    expect(isPlatformOrigin(origin, env)).toBe(true);
  });

  it.each([
    'https://book.acmeclinic.com',
    'https://evilqmova.yqbuddy.com.example',
    'https://evil-qmova.yqbuddy.com',
    'https://yqbuddy.com',
    'http://localhost:9999',
    'null',
    '',
  ])('not the page %s', (origin) => {
    expect(isPlatformOrigin(origin, env)).toBe(false);
  });

  it('lets apps and servers through, which name no page', () => {
    expect(mayUseSession(undefined)).toBe(true);
    expect(mayUseSession('https://evil.example')).toBe(false);
  });
});
