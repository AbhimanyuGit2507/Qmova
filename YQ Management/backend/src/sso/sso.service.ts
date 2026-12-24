import { DEFAULT_JOB_TITLE } from '@yq/shared';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuditService } from '../audit/audit.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { redactForAudit } from '../audit/redact.util';
import { syncMembershipFromUser } from '../membership/membership-sync.util';
import { decryptColumn, encryptFields } from '../crypto/field-crypto';
import { OidcClient } from './oidc.client';
import {
  SamlClient,
  emailFromProfile,
  nameFromProfile,
  type SamlConnectionConfig,
} from './saml.client';
import { SsoStateStore } from './sso-state.store';
import { pkcePair, randomNonce } from './sso-state.util';
import {
  decideJit,
  emailDomain,
  normalizeDomains,
  normalizeEmail,
} from './sso-policy.util';
import type { UpsertSsoConnectionDto } from './sso.dto';

export type SsoErrorCode =
  | 'SSO_INVALID_STATE'
  | 'SSO_NOT_CONFIGURED'
  | 'SSO_PROVIDER_ERROR'
  | 'SSO_NO_EMAIL'
  | 'SSO_EMAIL_UNVERIFIED'
  | 'SSO_DOMAIN_NOT_ALLOWED'
  | 'SSO_NOT_PROVISIONED'
  | 'SSO_ACCOUNT_IN_OTHER_TENANT'
  | 'SSO_SEAT_LIMIT'
  | 'SSO_INVALID_EMAIL';

export class SsoLoginError extends Error {
  constructor(
    readonly code: SsoErrorCode,
    message?: string,
  ) {
    super(message ?? code);
  }
}

export interface SsoRequestMeta {
  ip?: string | null;
  userAgent?: string | null;
}

const backendBase = () =>
  (process.env.BACKEND_URL || 'http://localhost:3000').replace(/\/+$/, '');

@Injectable()
export class SsoService {
  private readonly logger = new Logger(SsoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
    private readonly subscriptions: SubscriptionService,
    private readonly oidc: OidcClient,
    private readonly saml: SamlClient,
    private readonly states: SsoStateStore,
  ) {}

  // ── Service-provider endpoints shown to admins for IdP setup ──────────
  oidcRedirectUri() {
    return `${backendBase()}/auth/sso/oidc/callback`;
  }
  acsUrl() {
    return `${backendBase()}/auth/sso/saml/acs`;
  }
  spEntityId(tenantId: string) {
    return `${backendBase()}/auth/sso/saml/sp/${tenantId}`;
  }

  /** Never includes the client secret. */
  private toPublic(conn: any) {
    const { clientSecret, ...rest } = conn;
    return {
      ...rest,
      hasClientSecret: Boolean(clientSecret),
      sp: {
        oidcRedirectUri: this.oidcRedirectUri(),
        samlAcsUrl: this.acsUrl(),
        samlEntityId: this.spEntityId(conn.tenantId),
      },
    };
  }

  // ── Admin CRUD ────────────────────────────────────────────────────────
  async getForTenant(tenantId: string) {
    const conn = await this.prisma.ssoConnection.findUnique({
      where: { tenantId },
    });
    return {
      connection: conn ? this.toPublic(conn) : null,
      sp: {
        oidcRedirectUri: this.oidcRedirectUri(),
        samlAcsUrl: this.acsUrl(),
        samlEntityId: this.spEntityId(tenantId),
      },
    };
  }

  async upsert(
    tenantId: string,
    actor: { userId: string; role: string },
    dto: UpsertSsoConnectionDto,
    meta: SsoRequestMeta,
  ) {
    const existing = await this.prisma.ssoConnection.findUnique({
      where: { tenantId },
    });

    let domains: string[];
    try {
      domains = dto.allowedDomains
        ? normalizeDomains(dto.allowedDomains)
        : (existing?.allowedDomains ?? []);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }

    const enabled = dto.enabled ?? existing?.enabled ?? false;
    const enforce = dto.enforce ?? existing?.enforce ?? false;
    if (
      dto.enforce !== undefined &&
      dto.enforce !== (existing?.enforce ?? false) &&
      actor.role !== 'OWNER' &&
      actor.role !== 'SUPER_ADMIN'
    ) {
      throw new ForbiddenException('Only an owner can change SSO enforcement');
    }
    if (enforce && !enabled) {
      throw new BadRequestException(
        'Enable the connection before enforcing SSO',
      );
    }

    const merged = {
      protocol: dto.protocol,
      issuer: dto.issuer?.trim() || existing?.issuer || null,
      entryPoint: dto.entryPoint?.trim() || existing?.entryPoint || null,
      clientId: dto.clientId?.trim() || existing?.clientId || null,
      cert: dto.cert?.trim() || existing?.cert || null,
      hasSecret: Boolean(dto.clientSecret) || Boolean(existing?.clientSecret),
    };
    if (enabled) {
      if (domains.length === 0) {
        throw new BadRequestException('Add at least one allowed email domain');
      }
      if (merged.protocol === 'OIDC' && (!merged.issuer || !merged.clientId)) {
        throw new BadRequestException(
          'OIDC needs an issuer URL and a client ID',
        );
      }
      if (merged.protocol === 'OIDC' && !merged.hasSecret) {
        throw new BadRequestException('OIDC needs a client secret');
      }
      if (merged.protocol === 'SAML' && (!merged.entryPoint || !merged.cert)) {
        throw new BadRequestException(
          'SAML needs the IdP sign-in URL and certificate',
        );
      }
    }
    const urlField =
      merged.protocol === 'OIDC' ? merged.issuer : merged.entryPoint;
    if (urlField && !/^https?:\/\//i.test(urlField)) {
      throw new BadRequestException(
        merged.protocol === 'OIDC'
          ? 'Issuer must be a URL'
          : 'Sign-in URL must be a URL',
      );
    }

    // A domain can belong to one tenant only, otherwise discovery is ambiguous.
    if (domains.length) {
      const clash = await this.prisma.ssoConnection.findFirst({
        where: {
          tenantId: { not: tenantId },
          allowedDomains: { hasSome: domains },
        },
        select: { id: true },
      });
      if (clash) {
        throw new BadRequestException(
          'One of these domains is already claimed by another workspace',
        );
      }
    }

    const data = {
      protocol: dto.protocol,
      enabled,
      enforce,
      issuer: merged.issuer,
      entryPoint: merged.entryPoint,
      clientId: merged.clientId,
      cert: merged.cert,
      allowedDomains: domains,
      jitProvisioning:
        dto.jitProvisioning ?? existing?.jitProvisioning ?? false,
      jitDefaultRole: (dto.jitDefaultRole ??
        existing?.jitDefaultRole ??
        'STAFF') as any,
    };
    const secretWrite = dto.clientSecret
      ? encryptFields('SsoConnection', { clientSecret: dto.clientSecret })
      : {};

    const saved = await this.prisma.ssoConnection.upsert({
      where: { tenantId },
      create: { tenantId, ...data, ...secretWrite },
      update: { ...data, ...secretWrite },
    });
    await this.audit.log(
      actor.userId,
      tenantId,
      null,
      existing ? 'SSO_CONNECTION_UPDATED' : 'SSO_CONNECTION_CREATED',
      'SsoConnection',
      saved.id,
      '/sso/connection',
      'PUT',
      200,
      null,
      redactForAudit({
        ...data,
        clientSecretChanged: Boolean(dto.clientSecret),
      }) as Record<string, unknown>,
      meta.ip,
      meta.userAgent,
    );
    return this.toPublic(saved);
  }

  async remove(
    tenantId: string,
    actor: { userId: string },
    meta: SsoRequestMeta,
  ) {
    const existing = await this.prisma.ssoConnection.findUnique({
      where: { tenantId },
    });
    if (!existing) throw new NotFoundException('No SSO connection');
    await this.prisma.ssoConnection.delete({ where: { tenantId } });
    await this.audit.log(
      actor.userId,
      tenantId,
      null,
      'SSO_CONNECTION_DELETED',
      'SsoConnection',
      existing.id,
      '/sso/connection',
      'DELETE',
      200,
      null,
      {},
      meta.ip,
      meta.userAgent,
    );
    return { success: true };
  }

  // ── Discovery ─────────────────────────────────────────────────────────
  /** Accepts a tenant subdomain, an email domain or a full work email. */
  async resolveConnection(slugOrDomain: string) {
    const raw = String(slugOrDomain ?? '')
      .trim()
      .toLowerCase();
    if (!raw || raw.length > 320) return null;
    const domain = raw.includes('@') ? emailDomain(raw) : raw;
    if (!domain) return null;
    const bySub = await this.prisma.ssoConnection.findFirst({
      where: { enabled: true, tenant: { subdomain: domain } },
    });
    if (bySub) return bySub;
    return this.prisma.ssoConnection.findFirst({
      where: { enabled: true, allowedDomains: { has: domain } },
    });
  }

  /** Cheap check used by the login page; reveals nothing but a boolean. */
  async isSsoAvailable(slugOrDomain: string) {
    return { available: Boolean(await this.resolveConnection(slugOrDomain)) };
  }

  // ── Flow ──────────────────────────────────────────────────────────────
  private samlConfig(conn: any): SamlConnectionConfig {
    return {
      entryPoint: conn.entryPoint,
      issuer: conn.issuer,
      cert: conn.cert,
      spEntityId: this.spEntityId(conn.tenantId),
      acsUrl: this.acsUrl(),
    };
  }

  /** Returns the IdP URL to redirect the browser to. */
  async start(
    slugOrDomain: string,
    loginHint?: string,
  ): Promise<{ url: string; tenantId: string }> {
    const conn = await this.resolveConnection(slugOrDomain);
    if (!conn) throw new SsoLoginError('SSO_NOT_CONFIGURED');
    const hint =
      loginHint && /^[^@\s]+@[^@\s]+$/.test(loginHint) ? loginHint : undefined;

    if (conn.protocol === 'OIDC') {
      const discovery = await this.oidc.discover(conn.issuer!);
      const nonce = randomNonce();
      const { verifier, challenge } = pkcePair();
      const state = await this.states.create({
        tenantId: conn.tenantId,
        connectionId: conn.id,
        protocol: 'OIDC',
        nonce,
        codeVerifier: verifier,
      });
      const url = this.oidc.buildAuthorizationUrl({
        discovery,
        clientId: conn.clientId!,
        redirectUri: this.oidcRedirectUri(),
        state,
        nonce,
        codeChallenge: challenge,
        loginHint: hint,
      });
      return { url, tenantId: conn.tenantId };
    }

    const state = await this.states.create({
      tenantId: conn.tenantId,
      connectionId: conn.id,
      protocol: 'SAML',
    });
    const url = await this.saml.authorizeUrl(this.samlConfig(conn), state);
    return { url, tenantId: conn.tenantId };
  }

  private async loadConnection(rec: {
    connectionId: string;
    tenantId: string;
    protocol: string;
  }) {
    const conn = await this.prisma.ssoConnection.findUnique({
      where: { id: rec.connectionId },
    });
    if (
      !conn ||
      !conn.enabled ||
      conn.tenantId !== rec.tenantId ||
      conn.protocol !== rec.protocol
    ) {
      throw new SsoLoginError('SSO_NOT_CONFIGURED');
    }
    return conn;
  }

  async handleOidcCallback(
    q: { code?: string; state?: string; error?: string },
    meta: SsoRequestMeta,
  ) {
    const rec = await this.states.consume(q.state);
    if (!rec || rec.protocol !== 'OIDC')
      throw new SsoLoginError('SSO_INVALID_STATE');
    const conn = await this.loadConnection(rec);
    try {
      if (q.error || !q.code)
        throw new SsoLoginError(
          'SSO_PROVIDER_ERROR',
          q.error || 'missing code',
        );
      const discovery = await this.oidc.discover(conn.issuer!);
      const claims = await this.oidc.exchangeAndVerify({
        discovery,
        clientId: conn.clientId!,
        clientSecret: decryptColumn(
          'SsoConnection',
          'clientSecret',
          conn.clientSecret,
        ),
        redirectUri: this.oidcRedirectUri(),
        code: q.code,
        codeVerifier: rec.codeVerifier!,
        nonce: rec.nonce!,
      });
      if (!claims.email) throw new SsoLoginError('SSO_NO_EMAIL');
      if (claims.email_verified !== true && claims.email_verified !== 'true') {
        throw new SsoLoginError('SSO_EMAIL_UNVERIFIED');
      }
      return await this.completeLogin(conn, claims.email, claims.name, meta);
    } catch (e) {
      throw await this.failed(conn, e, meta);
    }
  }

  async handleSamlAcs(
    body: { SAMLResponse?: string; RelayState?: string },
    meta: SsoRequestMeta,
  ) {
    const rec = await this.states.consume(body.RelayState);
    if (!rec || rec.protocol !== 'SAML')
      throw new SsoLoginError('SSO_INVALID_STATE');
    const conn = await this.loadConnection(rec);
    try {
      if (!body.SAMLResponse)
        throw new SsoLoginError('SSO_PROVIDER_ERROR', 'missing SAMLResponse');
      const profile = await this.saml.validate(
        this.samlConfig(conn),
        body.SAMLResponse,
      );
      const email = emailFromProfile(profile);
      if (!email) throw new SsoLoginError('SSO_NO_EMAIL');
      return await this.completeLogin(
        conn,
        email,
        nameFromProfile(profile),
        meta,
      );
    } catch (e) {
      throw await this.failed(conn, e, meta);
    }
  }

  private async failed(
    conn: { id: string; tenantId: string },
    e: unknown,
    meta: SsoRequestMeta,
  ) {
    const err =
      e instanceof SsoLoginError
        ? e
        : new SsoLoginError('SSO_PROVIDER_ERROR', (e as Error)?.message);
    if (!(e instanceof SsoLoginError)) {
      this.logger.warn(
        `SSO provider error for tenant ${conn.tenantId}: ${err.message}`,
      );
    }
    await this.audit.log(
      null,
      conn.tenantId,
      null,
      'SSO_LOGIN_FAILED',
      'SsoConnection',
      conn.id,
      null,
      null,
      401,
      null,
      redactForAudit({
        code: err.code,
        reason: String(err.message).slice(0, 200),
      }) as Record<string, unknown>,
      meta.ip,
      meta.userAgent,
    );
    return err;
  }

  /** Allowlist + JIT, then returns the user to issue a session for. */
  async completeLogin(
    conn: any,
    rawEmail: string,
    name: string | null | undefined,
    meta: SsoRequestMeta,
  ): Promise<{ user: any; isNewUser: boolean }> {
    const email = normalizeEmail(rawEmail);
    const existing = await this.users.findOneByEmail(email);
    const decision = decideJit(conn, email, existing, name);

    if (decision.action === 'deny') {
      const map = {
        DOMAIN_NOT_ALLOWED: 'SSO_DOMAIN_NOT_ALLOWED',
        INVALID_EMAIL: 'SSO_INVALID_EMAIL',
        ACCOUNT_IN_OTHER_TENANT: 'SSO_ACCOUNT_IN_OTHER_TENANT',
        NOT_PROVISIONED: 'SSO_NOT_PROVISIONED',
      } as const;
      throw new SsoLoginError(map[decision.reason]);
    }

    if (decision.action === 'login') {
      const m = await this.prisma.membership.findUnique({
        where: {
          userId_tenantId: { userId: decision.userId, tenantId: conn.tenantId },
        },
        select: { status: true },
      });
      if (m?.status === 'SUSPENDED')
        throw new SsoLoginError('SSO_NOT_PROVISIONED');
    }

    let user = existing;
    let isNewUser = false;
    if (decision.action === 'create') {
      const [users, invites] = await Promise.all([
        this.prisma.user.count({ where: { tenantId: conn.tenantId } }),
        this.prisma.invitation.count({
          where: { tenantId: conn.tenantId, used: false },
        }),
      ]);
      try {
        await this.subscriptions.checkLimit(
          conn.tenantId,
          'staff',
          users + invites,
        );
      } catch {
        throw new SsoLoginError('SSO_SEAT_LIMIT');
      }
      user = await this.users.create({
        email: decision.email,
        name: decision.name ?? null,
        role: decision.role as any,
        tenantId: conn.tenantId,
        personalSettings: {
          theme: 'light',
          language: 'en',
          notificationsEnabled: true,
          onboardingCompleted: true,
          ...(decision.name ? { fullName: decision.name } : {}),
        },
      });
      await syncMembershipFromUser(this.prisma, user, null);
      if (decision.role === 'STAFF') {
        await this.prisma.staff
          .create({
            data: {
              tenantId: conn.tenantId,
              userId: user.id,
              name: decision.name || decision.email.split('@')[0],
              email: decision.email,
              title: DEFAULT_JOB_TITLE,
              status: 'ACTIVE',
            },
          })
          .catch((e) =>
            this.logger.warn(`SSO JIT staff record skipped: ${e?.message}`),
          );
      }
      isNewUser = true;
    }

    await this.audit.log(
      user!.id,
      conn.tenantId,
      null,
      isNewUser ? 'SSO_LOGIN_JIT_CREATED' : 'SSO_LOGIN_SUCCESS',
      'SsoConnection',
      conn.id,
      null,
      null,
      200,
      null,
      redactForAudit({
        protocol: conn.protocol,
        email,
        role: user!.role,
      }) as Record<string, unknown>,
      meta.ip,
      meta.userAgent,
    );
    return { user, isNewUser };
  }
}
