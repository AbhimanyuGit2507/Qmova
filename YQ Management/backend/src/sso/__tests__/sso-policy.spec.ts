import {
  createStateToken,
  pkcePair,
  ssoStateSecret,
  ssoStateTtlSeconds,
  verifyStateToken,
} from '../sso-state.util';
import {
  decideJit,
  isEmailAllowed,
  isPasswordLoginBlocked,
  normalizeDomains,
  sanitizeJitRole,
} from '../sso-policy.util';
import { checkEnv } from '../../config/env.validation';

describe('state signing', () => {
  const secret = 's'.repeat(40);

  it('round-trips and rejects tampering, wrong secret and junk', () => {
    const { id, token } = createStateToken(secret);
    expect(verifyStateToken(token, secret)).toBe(id);
    expect(verifyStateToken(token, 'x'.repeat(40))).toBeNull();
    expect(verifyStateToken(token.slice(0, -2) + 'AA', secret)).toBeNull();
    expect(verifyStateToken(`other.${token.split('.')[1]}`, secret)).toBeNull();
    for (const bad of [
      undefined,
      null,
      '',
      'nodot',
      '.x',
      'x.',
      123,
      'a'.repeat(300),
    ]) {
      expect(verifyStateToken(bad, secret)).toBeNull();
    }
  });

  it('issues unique ids', () => {
    expect(createStateToken(secret).id).not.toBe(createStateToken(secret).id);
  });

  it('derives the secret from JWT_SECRET unless SSO_STATE_SECRET is long enough', () => {
    const derived = ssoStateSecret({ JWT_SECRET: 'j'.repeat(32) });
    expect(derived).not.toContain('jjjj');
    expect(
      ssoStateSecret({
        SSO_STATE_SECRET: 'k'.repeat(32),
        JWT_SECRET: 'j'.repeat(32),
      }),
    ).toBe('k'.repeat(32));
    expect(
      ssoStateSecret({
        SSO_STATE_SECRET: 'short',
        JWT_SECRET: 'j'.repeat(32),
      }),
    ).toBe(derived);
    expect(() => ssoStateSecret({})).toThrow();
  });

  it('clamps the TTL', () => {
    expect(ssoStateTtlSeconds({})).toBe(600);
    expect(ssoStateTtlSeconds({ SSO_STATE_TTL_SECONDS: '120' })).toBe(120);
    expect(ssoStateTtlSeconds({ SSO_STATE_TTL_SECONDS: '99999' })).toBe(600);
  });

  it('PKCE challenge is the S256 of the verifier', () => {
    const { verifier, challenge } = pkcePair();
    const expected = require('crypto')
      .createHash('sha256')
      .update(verifier)
      .digest('base64url');
    expect(challenge).toBe(expected);
  });

  it('SSO env settings are optional but validated when set', () => {
    const base = {
      DATABASE_URL: 'x',
      JWT_SECRET: 'j'.repeat(32),
      REDIS_HOST: 'h',
    };
    expect(checkEnv(base).errors).toEqual([]);
    expect(
      checkEnv({ ...base, SSO_STATE_SECRET: 'short' }).errors.join(),
    ).toMatch(/SSO_STATE_SECRET/);
    expect(
      checkEnv({ ...base, SSO_STATE_TTL_SECONDS: '5' }).errors.join(),
    ).toMatch(/SSO_STATE_TTL/);
  });
});

describe('domain allowlist', () => {
  it('matches the exact domain only, case-insensitively', () => {
    const allow = ['acme.com'];
    expect(isEmailAllowed('Jane@ACME.com', allow)).toBe(true);
    expect(isEmailAllowed('jane@sub.acme.com', allow)).toBe(false);
    expect(isEmailAllowed('jane@acme.com.evil.io', allow)).toBe(false);
    expect(isEmailAllowed('jane@evilacme.com', allow)).toBe(false);
    expect(isEmailAllowed('jane@acme.com@evil.io', allow)).toBe(false);
  });

  it('an empty allowlist denies everyone; malformed emails are denied', () => {
    expect(isEmailAllowed('a@acme.com', [])).toBe(false);
    expect(isEmailAllowed('nope', ['acme.com'])).toBe(false);
    expect(isEmailAllowed('@acme.com', ['acme.com'])).toBe(false);
  });

  it('normalizes, de-duplicates and rejects bad or public domains', () => {
    expect(normalizeDomains([' @Acme.com ', 'acme.com', 'beta.io'])).toEqual([
      'acme.com',
      'beta.io',
    ]);
    expect(() => normalizeDomains(['not a domain'])).toThrow(/valid domain/);
    expect(() => normalizeDomains(['gmail.com'])).toThrow(/public mailbox/);
    expect(() => normalizeDomains(['localhost'])).toThrow();
  });
});

describe('JIT mapping', () => {
  const conn = {
    tenantId: 't1',
    jitProvisioning: true,
    jitDefaultRole: 'MANAGER',
    allowedDomains: ['acme.com'],
  };

  it('creates a new user with the default role', () => {
    expect(decideJit(conn, 'New@Acme.com', null, 'New Person')).toEqual({
      action: 'create',
      role: 'MANAGER',
      email: 'new@acme.com',
      name: 'New Person',
    });
  });

  it('never provisions OWNER or SUPER_ADMIN, whatever the connection says', () => {
    expect(sanitizeJitRole('OWNER')).toBe('STAFF');
    expect(sanitizeJitRole('SUPER_ADMIN')).toBe('STAFF');
    expect(sanitizeJitRole('garbage')).toBe('STAFF');
    const d = decideJit(
      { ...conn, jitDefaultRole: 'OWNER' },
      'x@acme.com',
      null,
    );
    expect(d).toMatchObject({ action: 'create', role: 'STAFF' });
  });

  it('logs in an existing user of the tenant without touching their role', () => {
    expect(
      decideJit(conn, 'a@acme.com', {
        id: 'u1',
        tenantId: 't1',
        role: 'OWNER',
      }),
    ).toEqual({
      action: 'login',
      userId: 'u1',
    });
  });

  it('never opens an account of the platform itself', () => {
    expect(
      decideJit(conn, 'a@acme.com', {
        id: 'u1',
        tenantId: 't1',
        role: 'SUPER_ADMIN',
      }),
    ).toMatchObject({ action: 'deny' });
  });

  it('denies accounts that belong to another tenant', () => {
    expect(
      decideJit(conn, 'a@acme.com', {
        id: 'u1',
        tenantId: 't2',
        role: 'STAFF',
      }),
    ).toEqual({
      action: 'deny',
      reason: 'ACCOUNT_IN_OTHER_TENANT',
    });
  });

  it('denies unknown users when JIT is off, and out-of-domain emails always', () => {
    expect(
      decideJit({ ...conn, jitProvisioning: false }, 'a@acme.com', null),
    ).toEqual({
      action: 'deny',
      reason: 'NOT_PROVISIONED',
    });
    expect(decideJit(conn, 'a@other.com', null)).toEqual({
      action: 'deny',
      reason: 'DOMAIN_NOT_ALLOWED',
    });
    expect(
      decideJit(conn, 'a@other.com', {
        id: 'u',
        tenantId: 't1',
        role: 'STAFF',
      }),
    ).toEqual({
      action: 'deny',
      reason: 'DOMAIN_NOT_ALLOWED',
    });
    expect(decideJit(conn, 'garbage', null)).toEqual({
      action: 'deny',
      reason: 'INVALID_EMAIL',
    });
  });
});

describe('SSO enforcement', () => {
  it('blocks password login for non-owners only when enabled and enforced', () => {
    const on = { enabled: true, enforce: true };
    expect(isPasswordLoginBlocked(on, 'STAFF')).toBe(true);
    expect(isPasswordLoginBlocked(on, 'ADMIN')).toBe(true);
    expect(isPasswordLoginBlocked(on, 'MANAGER')).toBe(true);
    expect(isPasswordLoginBlocked(on, 'OWNER')).toBe(false);
    expect(isPasswordLoginBlocked(on, 'SUPER_ADMIN')).toBe(false);
    expect(
      isPasswordLoginBlocked({ enabled: false, enforce: true }, 'STAFF'),
    ).toBe(false);
    expect(
      isPasswordLoginBlocked({ enabled: true, enforce: false }, 'STAFF'),
    ).toBe(false);
    expect(isPasswordLoginBlocked(null, 'STAFF')).toBe(false);
  });
});
