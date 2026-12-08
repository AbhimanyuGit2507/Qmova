import { checkEnv, validateEnvOrExit } from '../env.validation';

const base = {
  DATABASE_URL: 'postgresql://x',
  JWT_SECRET: 'x'.repeat(40),
  REDIS_HOST: 'redis',
};

describe('env validation', () => {
  it('passes with the core settings', () => {
    expect(checkEnv({ ...base }).errors).toEqual([]);
  });

  it('requires core settings and a strong JWT secret', () => {
    const { errors } = checkEnv({ JWT_SECRET: 'short' });
    expect(errors.join('\n')).toMatch(/DATABASE_URL/);
    expect(errors.join('\n')).toMatch(/REDIS_HOST/);
    expect(errors.join('\n')).toMatch(/at least 32/);
  });

  it('requires a feature secret only when the feature is switched on', () => {
    expect(checkEnv({ ...base }).errors).toEqual([]);
    expect(
      checkEnv({ ...base, STRIPE_SECRET_KEY: 'sk' }).warnings.join(),
    ).toMatch(/STRIPE_WEBHOOK_SECRET/);
    expect(checkEnv({ ...base, OZOW_SITE_CODE: 'S' }).errors.join()).toMatch(
      /OZOW_PRIVATE_KEY/,
    );
    expect(
      checkEnv({ ...base, META_WEBHOOK_VERIFY_TOKEN: 't' }).errors.join(),
    ).toMatch(/META_APP_SECRET/);
  });

  it('field encryption: only REQUIRE_FIELD_ENCRYPTION=true makes a missing key fatal', () => {
    const key = Buffer.alloc(32, 7).toString('base64');
    // no key, flag off: allowed, with a warning
    const off = checkEnv({ ...base });
    expect(off.errors).toEqual([]);
    expect(off.warnings.join()).toMatch(/FIELD_ENCRYPTION_KEYS/);
    // no key, flag on: error
    expect(
      checkEnv({ ...base, REQUIRE_FIELD_ENCRYPTION: 'true' }).errors.join(),
    ).toMatch(/FIELD_ENCRYPTION_KEY/);
    // key present (either form): fine, no warning
    for (const k of [
      { FIELD_ENCRYPTION_KEY: key },
      { FIELD_ENCRYPTION_KEYS: `k2:${key},k1:${key}` },
    ]) {
      const r = checkEnv({ ...base, REQUIRE_FIELD_ENCRYPTION: 'true', ...k });
      expect(r.errors).toEqual([]);
      expect(r.warnings.join()).not.toMatch(/FIELD_ENCRYPTION/);
    }
    // malformed key is an error and never echoes the value
    const bad = checkEnv({ ...base, FIELD_ENCRYPTION_KEY: 'too-short' });
    expect(bad.errors.join()).toMatch(/field encryption key is invalid/);
    expect(bad.errors.join()).not.toContain('too-short');
  });

  it('throws only in production', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => validateEnvOrExit({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => validateEnvOrExit({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL/,
    );
    warn.mockRestore();
  });
});
