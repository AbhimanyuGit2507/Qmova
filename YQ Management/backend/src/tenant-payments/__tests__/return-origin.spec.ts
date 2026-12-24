import { safeReturnOrigin } from '../return-origin';

const verified = {
  customPortalDomain: 'book.shop.example',
  customPortalDomainStatus: 'VERIFIED',
};
const SITE = 'https://app.test';

describe('where a customer returns after paying', () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.FRONTEND_URL = `${SITE}/`;
    process.env.DOMAIN_BASE = 'platform.test';
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it.each([
    SITE,
    'https://platform.test',
    'https://salon.platform.test',
    'https://book.shop.example',
  ])('allows %s', (origin) => {
    expect(safeReturnOrigin(origin, verified)).toBe(origin);
  });

  it.each([
    undefined,
    '',
    'not a url',
    'https://evil.example',
    'https://platform.test.evil.example',
    'https://evilplatform.test',
    'https://platform.test@evil.example',
    'https://user:pw@platform.test',
    'http://salon.platform.test',
    'https://salon.platform.test:8443',
    'javascript:alert(1)',
    '//evil.example',
  ])('sends %s to our own site', (origin) => {
    expect(safeReturnOrigin(origin, verified)).toBe(SITE);
  });

  it('drops any path, so only the host can be chosen', () => {
    expect(safeReturnOrigin('https://platform.test/x?y=1#z', null)).toBe(
      'https://platform.test',
    );
  });

  it('refuses a custom domain that is not verified or not this workspace', () => {
    const origin = 'https://book.shop.example';
    expect(
      safeReturnOrigin(origin, {
        ...verified,
        customPortalDomainStatus: 'PENDING_DNS',
      }),
    ).toBe(SITE);
    expect(
      safeReturnOrigin(origin, {
        ...verified,
        customPortalDomain: 'other.example',
      }),
    ).toBe(SITE);
    expect(safeReturnOrigin(origin, null)).toBe(SITE);
  });
});
