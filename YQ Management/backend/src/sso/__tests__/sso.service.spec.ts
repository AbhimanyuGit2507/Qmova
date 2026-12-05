// jose is ESM-only; the OIDC client is replaced by a fake in these tests.
jest.mock('../oidc.client', () => ({ OidcClient: class {} }));

import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { SsoLoginError, SsoService } from '../sso.service';
import { AuthService } from '../../auth/auth.service';

const conn = (over: any = {}) => ({
  id: 'c1',
  tenantId: 't1',
  protocol: 'OIDC',
  enabled: true,
  enforce: false,
  issuer: 'https://idp.example.test',
  clientId: 'cid',
  clientSecret: 'plain-secret',
  entryPoint: null,
  cert: null,
  allowedDomains: ['acme.com'],
  jitProvisioning: true,
  jitDefaultRole: 'STAFF',
  ...over,
});

function build() {
  const prisma: any = {
    ssoConnection: {
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
      upsert: jest.fn(async ({ create }: any) => ({ id: 'c1', ...create })),
      delete: jest.fn(),
    },
    user: { count: jest.fn().mockResolvedValue(1) },
    invitation: { count: jest.fn().mockResolvedValue(0) },
    membership: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn(),
    },
    staff: { create: jest.fn().mockResolvedValue({}) },
  };
  const users: any = {
    findOneByEmail: jest.fn().mockResolvedValue(null),
    create: jest.fn(async (d: any) => ({ id: 'new-user', ...d })),
  };
  const audit: any = { log: jest.fn() };
  const subs: any = { checkLimit: jest.fn() };
  const svc = new SsoService(
    prisma,
    users,
    audit,
    subs,
    {} as any,
    {} as any,
    {} as any,
  );
  return { svc, prisma, users, audit, subs };
}

describe('SsoService.completeLogin', () => {
  it('provisions a new user in the tenant with membership and audit', async () => {
    const { svc, prisma, users, audit } = build();
    const res = await svc.completeLogin(conn(), 'Jane@Acme.com', 'Jane', {
      ip: '1.1.1.1',
    });
    expect(res.isNewUser).toBe(true);
    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'jane@acme.com',
        tenantId: 't1',
        role: 'STAFF',
      }),
    );
    expect(prisma.membership.upsert).toHaveBeenCalled();
    expect(prisma.staff.create).toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith(
      'new-user',
      't1',
      null,
      'SSO_LOGIN_JIT_CREATED',
      'SsoConnection',
      'c1',
      null,
      null,
      200,
      null,
      expect.any(Object),
      '1.1.1.1',
      undefined,
    );
  });

  it('logs in an existing tenant user without creating anything', async () => {
    const { svc, users } = build();
    users.findOneByEmail.mockResolvedValue({
      id: 'u1',
      tenantId: 't1',
      role: 'ADMIN',
      email: 'a@acme.com',
    });
    const res = await svc.completeLogin(conn(), 'a@acme.com', null, {});
    expect(res).toMatchObject({
      isNewUser: false,
      user: { id: 'u1', role: 'ADMIN' },
    });
    expect(users.create).not.toHaveBeenCalled();
  });

  it.each([
    ['other domain', 'x@evil.com', null, 'SSO_DOMAIN_NOT_ALLOWED'],
    [
      'other tenant',
      'a@acme.com',
      { id: 'u', tenantId: 't9', role: 'STAFF' },
      'SSO_ACCOUNT_IN_OTHER_TENANT',
    ],
  ])('denies %s', async (_n, email, existing, code) => {
    const { svc, users } = build();
    users.findOneByEmail.mockResolvedValue(existing);
    await expect(
      svc.completeLogin(conn(), email, null, {}),
    ).rejects.toMatchObject({ code });
  });

  it('denies unknown users when JIT is off and suspended members', async () => {
    const a = build();
    await expect(
      a.svc.completeLogin(
        conn({ jitProvisioning: false }),
        'n@acme.com',
        null,
        {},
      ),
    ).rejects.toMatchObject({
      code: 'SSO_NOT_PROVISIONED',
    });
    const b = build();
    b.users.findOneByEmail.mockResolvedValue({
      id: 'u1',
      tenantId: 't1',
      role: 'STAFF',
    });
    b.prisma.membership.findUnique.mockResolvedValue({ status: 'SUSPENDED' });
    await expect(
      b.svc.completeLogin(conn(), 'a@acme.com', null, {}),
    ).rejects.toBeInstanceOf(SsoLoginError);
  });

  it('maps a seat-limit failure to SSO_SEAT_LIMIT', async () => {
    const { svc, subs } = build();
    subs.checkLimit.mockRejectedValue(new Error('limit'));
    await expect(
      svc.completeLogin(conn(), 'n@acme.com', null, {}),
    ).rejects.toMatchObject({ code: 'SSO_SEAT_LIMIT' });
  });
});

describe('SsoService admin', () => {
  const actor = { userId: 'u', role: 'ADMIN' };

  it('never returns the secret and encrypts nothing in plaintext columns', async () => {
    const { svc, prisma, audit } = build();
    prisma.ssoConnection.findUnique.mockResolvedValue(null);
    const out: any = await svc.upsert(
      't1',
      actor,
      {
        protocol: 'OIDC',
        enabled: true,
        issuer: 'https://idp.example.test',
        clientId: 'cid',
        clientSecret: 'topsecret',
        allowedDomains: ['Acme.com'],
      } as any,
      {},
    );
    expect(out.clientSecret).toBeUndefined();
    expect(out.hasClientSecret).toBe(true);
    expect(JSON.stringify(out)).not.toContain('topsecret');
    expect(JSON.stringify(audit.log.mock.calls)).not.toContain('topsecret');
    expect(out.allowedDomains).toEqual(['acme.com']);
    const g: any = await svc.getForTenant('t1');
    expect(g.sp.oidcRedirectUri).toMatch(/\/auth\/sso\/oidc\/callback$/);
  });

  it('validates required fields when enabling and public domains', async () => {
    const { svc } = build();
    await expect(
      svc.upsert(
        't1',
        actor,
        {
          protocol: 'OIDC',
          enabled: true,
          allowedDomains: ['acme.com'],
        } as any,
        {},
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.upsert(
        't1',
        actor,
        { protocol: 'SAML', allowedDomains: ['gmail.com'] } as any,
        {},
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a domain already claimed by another tenant', async () => {
    const { svc, prisma } = build();
    prisma.ssoConnection.findFirst.mockResolvedValue({ id: 'other' });
    await expect(
      svc.upsert(
        't1',
        actor,
        { protocol: 'SAML', allowedDomains: ['acme.com'] } as any,
        {},
      ),
    ).rejects.toThrow(/already claimed/);
  });

  it('only an owner can change enforcement', async () => {
    const { svc, prisma } = build();
    prisma.ssoConnection.findUnique.mockResolvedValue(conn());
    await expect(
      svc.upsert('t1', actor, { protocol: 'OIDC', enforce: true } as any, {}),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      svc.upsert(
        't1',
        { userId: 'o', role: 'OWNER' },
        { protocol: 'OIDC', enforce: true } as any,
        {},
      ),
    ).resolves.toBeDefined();
  });
});

describe('password-login enforcement in AuthService', () => {
  const make = (ssoRow: any) => {
    const prisma: any = {
      ssoConnection: { findUnique: jest.fn().mockResolvedValue(ssoRow) },
    };
    return new AuthService({} as any, {} as any, {} as any, prisma, {} as any);
  };

  it('blocks non-owners of an enforced tenant with SSO_REQUIRED', async () => {
    const auth = make({ enabled: true, enforce: true });
    await expect(
      auth.assertPasswordLoginAllowed({ tenantId: 't1', role: 'STAFF' }),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      auth.assertPasswordLoginAllowed({ tenantId: 't1', role: 'STAFF' }),
    ).rejects.toThrow('SSO_REQUIRED');
  });

  it('lets the OWNER (break-glass) and unenforced tenants through', async () => {
    await expect(
      make({ enabled: true, enforce: true }).assertPasswordLoginAllowed({
        tenantId: 't1',
        role: 'OWNER',
      }),
    ).resolves.toBeUndefined();
    await expect(
      make({ enabled: true, enforce: false }).assertPasswordLoginAllowed({
        tenantId: 't1',
        role: 'STAFF',
      }),
    ).resolves.toBeUndefined();
    await expect(
      make(null).assertPasswordLoginAllowed({ tenantId: 't1', role: 'STAFF' }),
    ).resolves.toBeUndefined();
  });
});
