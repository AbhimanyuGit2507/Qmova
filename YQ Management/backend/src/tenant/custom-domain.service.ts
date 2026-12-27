import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as dns from 'node:dns/promises';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { OWN_SITES } from './web-address';
import {
  extractDomainHostLabel,
  extractRegistrableDomain,
  isApexPortalDomain,
  normalizePortalDomainInput,
} from '@yq/shared';

export type DnsProviderId =
  'hostinger' | 'namecheap' | 'cloudflare' | 'godaddy' | 'direct';

export interface CustomDomainCheckResult {
  domain: string | null;
  status: 'NONE' | 'PENDING_DNS' | 'VERIFIED' | 'ERROR';
  isApex: boolean;
  hostLabel: string;
  registrableDomain: string | null;
  detectedProvider: DnsProviderId;
  nameservers: string[];
  verificationToken: string | null;
  cnameTarget: string;
  serverIp: string | null;
  verifiedAt: string | null;
  lastCheckedAt: string | null;
  error: string | null;
  checks: {
    routingOk: boolean;
    ownershipOk: boolean;
    httpsReady: boolean;
    resolvedIps: string[];
    resolvedCnames: string[];
    resolvedTxt: string[];
    viaProxy: boolean;
  };
  recommendedRecords: Array<{
    type: 'A' | 'CNAME' | 'TXT';
    host: string;
    value: string;
    ttl: string;
    required: boolean;
    purpose: string;
  }>;
}

const VALID_HOSTNAME_RE =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  fallback: T,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

@Injectable()
export class CustomDomainService {
  private readonly logger = new Logger(CustomDomainService.name);
  private cachedServerIp: { ip: string | null; expiresAt: number } = {
    ip: null,
    expiresAt: 0,
  };
  private cachedAllowedDomains: { hosts: Set<string>; expiresAt: number } = {
    hosts: new Set(),
    expiresAt: 0,
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  getPlatformDomainBase(): string {
    return (
      normalizePortalDomainInput(
        process.env.DOMAIN_BASE ||
          process.env.NEXT_PUBLIC_DOMAIN_BASE ||
          'qmova.yqbuddy.com',
      ) || 'qmova.yqbuddy.com'
    );
  }

  getCnameTarget(): string {
    return (
      normalizePortalDomainInput(
        process.env.CUSTOM_DOMAIN_CNAME_TARGET || '',
      ) || this.getPlatformDomainBase()
    );
  }

  async resolveServerIp(): Promise<string | null> {
    const envIp = (process.env.PUBLIC_SERVER_IP || '').trim();
    if (envIp && IPV4_RE.test(envIp)) {
      return envIp;
    }

    const now = Date.now();
    if (this.cachedServerIp.expiresAt > now) {
      return this.cachedServerIp.ip;
    }

    const target = this.getCnameTarget();
    try {
      const ips = await withTimeout(dns.resolve4(target), 2500, [] as string[]);
      const resolved = ips[0] || null;
      this.cachedServerIp = { ip: resolved, expiresAt: now + 5 * 60 * 1000 };
      return resolved;
    } catch {
      return null;
    }
  }

  isReservedPlatformDomain(domain: string): boolean {
    const base = this.getPlatformDomainBase();
    const blockedBases = new Set([
      base,
      'qmova.com',
      'qmova.app',
      'qmova.yqbuddy.com',
      'yqbuddy.com',
      'localhost',
      '127.0.0.1',
    ]);
    for (const b of blockedBases) {
      if (domain === b || domain.endsWith(`.${b}`)) {
        return true;
      }
    }
    return domain.endsWith('.local') || IPV4_RE.test(domain);
  }

  async detectNameservers(
    registrableDomain: string,
  ): Promise<{ provider: DnsProviderId; nameservers: string[] }> {
    const ns = await withTimeout(
      dns.resolveNs(registrableDomain).catch(() => [] as string[]),
      2500,
      [] as string[],
    );
    const joined = ns.map((n) => n.toLowerCase()).join(' ');
    let provider: DnsProviderId = 'direct';
    if (joined.includes('hostinger') || joined.includes('dns-parking.com')) {
      provider = 'hostinger';
    } else if (
      joined.includes('registrar-servers.com') ||
      joined.includes('namecheap')
    ) {
      provider = 'namecheap';
    } else if (joined.includes('cloudflare.com')) {
      provider = 'cloudflare';
    } else if (
      joined.includes('domaincontrol.com') ||
      joined.includes('godaddy')
    ) {
      provider = 'godaddy';
    }
    return { provider, nameservers: ns };
  }

  async assertCustomDomainEntitled(tenantId: string, isSuperAdmin: boolean) {
    if (isSuperAdmin) return;
    const sub = await this.prisma.subscription.findUnique({
      where: { tenantId },
      select: {
        status: true,
        metadata: true,
        plan: { select: { features: true } },
      },
    });
    const meta = (sub?.metadata as Record<string, unknown>) || {};
    const customFeatures =
      (meta.customFeatures as Record<string, unknown>) || {};
    const planFeatures =
      sub?.plan?.features && typeof sub.plan.features === 'object'
        ? (sub.plan.features as Record<string, unknown>)
        : {};
    const effective = { ...planFeatures, ...customFeatures };

    const active = sub?.status === 'ACTIVE' || sub?.status === 'TRIAL';
    if (!active || effective.customDomain !== true) {
      throw new ForbiddenException(
        'Custom booking domains require an active plan with the Custom Domain feature enabled.',
      );
    }
  }

  private buildRecommendedRecords(params: {
    domain: string;
    cnameTarget: string;
    serverIp: string | null;
    token: string;
  }): CustomDomainCheckResult['recommendedRecords'] {
    const isApex = isApexPortalDomain(params.domain);
    const hostLabel = extractDomainHostLabel(params.domain);
    const records: CustomDomainCheckResult['recommendedRecords'] = [];

    if (isApex) {
      records.push({
        type: 'A',
        host: '@',
        value: params.serverIp || params.cnameTarget,
        ttl: 'Auto / 300',
        required: true,
        purpose:
          'Routes your root domain (e.g. yourdomain.com/booking) to your booking portal',
      });
      records.push({
        type: 'CNAME',
        host: 'www',
        value: params.domain,
        ttl: 'Auto / 300',
        required: false,
        purpose:
          'Ensures www.yourdomain.com also resolves to the same booking portal',
      });
    } else {
      records.push({
        type: 'CNAME',
        host: hostLabel,
        value: params.cnameTarget,
        ttl: 'Auto / 300',
        required: true,
        purpose: `Routes ${params.domain}/booking to your pure white-label booking portal`,
      });
    }

    records.push({
      type: 'TXT',
      host: hostLabel === '@' ? '_verify' : `_verify.${hostLabel}`,
      value: `portal-verify=${params.token}`,
      ttl: 'Auto / 300',
      required: false,
      purpose:
        'Optional pre-cutover verification record before switching live traffic',
    });

    return records;
  }

  async getStatus(tenantId: string): Promise<CustomDomainCheckResult> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        customPortalDomain: true,
        customPortalDomainStatus: true,
        customPortalDomainToken: true,
        customPortalDomainVerifiedAt: true,
        customPortalDomainLastCheckedAt: true,
        customPortalDomainError: true,
        customPortalDomainMeta: true,
      },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');

    const cnameTarget = this.getCnameTarget();
    const serverIp = await this.resolveServerIp();

    if (!tenant.customPortalDomain) {
      return {
        domain: null,
        status: 'NONE',
        isApex: false,
        hostLabel: '@',
        registrableDomain: null,
        detectedProvider: 'direct',
        nameservers: [],
        verificationToken: null,
        cnameTarget,
        serverIp,
        verifiedAt: null,
        lastCheckedAt: null,
        error: null,
        checks: {
          routingOk: false,
          ownershipOk: false,
          httpsReady: false,
          resolvedIps: [],
          resolvedCnames: [],
          resolvedTxt: [],
          viaProxy: false,
        },
        recommendedRecords: [],
      };
    }

    const domain = tenant.customPortalDomain;
    const meta =
      tenant.customPortalDomainMeta &&
      typeof tenant.customPortalDomainMeta === 'object'
        ? (tenant.customPortalDomainMeta as Record<string, any>)
        : {};
    const token = tenant.customPortalDomainToken || '';

    return {
      domain,
      status: (tenant.customPortalDomainStatus as any) || 'PENDING_DNS',
      isApex: isApexPortalDomain(domain),
      hostLabel: extractDomainHostLabel(domain),
      registrableDomain: extractRegistrableDomain(domain),
      detectedProvider: (meta.detectedProvider as DnsProviderId) || 'direct',
      nameservers: Array.isArray(meta.nameservers) ? meta.nameservers : [],
      verificationToken: token || null,
      cnameTarget,
      serverIp,
      verifiedAt: tenant.customPortalDomainVerifiedAt
        ? tenant.customPortalDomainVerifiedAt.toISOString()
        : null,
      lastCheckedAt: tenant.customPortalDomainLastCheckedAt
        ? tenant.customPortalDomainLastCheckedAt.toISOString()
        : null,
      error: tenant.customPortalDomainError || null,
      checks: meta.checks || {
        routingOk: tenant.customPortalDomainStatus === 'VERIFIED',
        ownershipOk: tenant.customPortalDomainStatus === 'VERIFIED',
        httpsReady: tenant.customPortalDomainStatus === 'VERIFIED',
        resolvedIps: [],
        resolvedCnames: [],
        resolvedTxt: [],
        viaProxy: false,
      },
      recommendedRecords: this.buildRecommendedRecords({
        domain,
        cnameTarget,
        serverIp,
        token,
      }),
    };
  }

  async connectDomain(
    tenantId: string,
    rawDomain: string,
    isSuperAdmin = false,
  ): Promise<CustomDomainCheckResult> {
    await this.assertCustomDomainEntitled(tenantId, isSuperAdmin);

    const domain = normalizePortalDomainInput(rawDomain);
    if (!domain || !VALID_HOSTNAME_RE.test(domain)) {
      throw new BadRequestException(
        'Please enter a valid domain name (e.g. clinic.com or book.clinic.com).',
      );
    }

    if (this.isReservedPlatformDomain(domain)) {
      throw new BadRequestException(
        'Platform domains and local hostnames cannot be connected as a custom domain.',
      );
    }

    const altDomain = domain.startsWith('www.')
      ? domain.slice(4)
      : `www.${domain}`;
    const conflict = await this.prisma.tenant.findFirst({
      where: {
        id: { not: tenantId },
        customPortalDomain: { in: [domain, altDomain] },
      },
      select: { id: true },
    });
    if (conflict) {
      throw new ConflictException(
        'This domain is already connected to another workspace.',
      );
    }

    const existing = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        subdomain: true,
        customPortalDomain: true,
        customPortalDomainToken: true,
        customPortalDomainStatus: true,
        customPortalDomainVerifiedAt: true,
      },
    });
    if (!existing) throw new NotFoundException('Tenant not found');

    const token =
      existing.customPortalDomain === domain && existing.customPortalDomainToken
        ? existing.customPortalDomainToken
        : randomBytes(16).toString('hex');

    const registrable = extractRegistrableDomain(domain);
    const { provider, nameservers } = await this.detectNameservers(registrable);

    const isSameVerifiedDomain =
      existing.customPortalDomain === domain &&
      existing.customPortalDomainStatus === 'VERIFIED';

    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        customPortalDomain: domain,
        customPortalDomainStatus: isSameVerifiedDomain
          ? 'VERIFIED'
          : 'PENDING_DNS',
        customPortalDomainToken: token,
        customPortalDomainVerifiedAt: isSameVerifiedDomain
          ? existing.customPortalDomainVerifiedAt
          : null,
        customPortalDomainError: null,
        customPortalDomainMeta: {
          detectedProvider: provider,
          nameservers,
        },
      },
    });

    await this.invalidateDomainCaches(
      existing.subdomain,
      existing.customPortalDomain,
      domain,
    );
    return this.getStatus(tenantId);
  }

  private async probeHttpChallenge(
    domain: string,
    expectedToken: string,
  ): Promise<{ reachedUs: boolean; httpsReady: boolean }> {
    const urls: Array<{ url: string; isHttps: boolean }> = [
      { url: `https://${domain}/.well-known/portal-verify`, isHttps: true },
      { url: `http://${domain}/.well-known/portal-verify`, isHttps: false },
    ];

    let reachedUs = false;
    let httpsReady = false;

    for (const item of urls) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(item.url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
          const data = (await res.json().catch(() => null)) as {
            token?: string;
            host?: string;
          } | null;
          if (data?.token && data.token === expectedToken) {
            reachedUs = true;
            if (item.isHttps) httpsReady = true;
            break;
          }
        }
      } catch {
        // continue to fallback protocol
      }
    }

    return { reachedUs, httpsReady };
  }

  async verifyDomain(
    tenantId: string,
    isSuperAdmin = false,
  ): Promise<CustomDomainCheckResult> {
    await this.assertCustomDomainEntitled(tenantId, isSuperAdmin);

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        subdomain: true,
        customPortalDomain: true,
        customPortalDomainToken: true,
        customPortalDomainMeta: true,
      },
    });
    if (!tenant || !tenant.customPortalDomain) {
      throw new BadRequestException('No custom domain has been added yet.');
    }

    const domain = tenant.customPortalDomain;
    const token = tenant.customPortalDomainToken || '';
    const cnameTarget = this.getCnameTarget();
    const serverIp = await this.resolveServerIp();
    const hostLabel = extractDomainHostLabel(domain);
    const verifyHost =
      hostLabel === '@'
        ? `_verify.${extractRegistrableDomain(domain)}`
        : `_verify.${domain}`;

    const [
      resolvedIps,
      resolvedCnames,
      verifyTxtRaw,
      rootTxtRaw,
      nsResult,
      httpProbe,
    ] = await Promise.all([
      withTimeout(
        dns.resolve4(domain).catch(() => [] as string[]),
        3000,
        [] as string[],
      ),
      withTimeout(
        dns.resolveCname(domain).catch(() => [] as string[]),
        3000,
        [] as string[],
      ),
      withTimeout(
        dns.resolveTxt(verifyHost).catch(() => [] as string[][]),
        3000,
        [] as string[][],
      ),
      withTimeout(
        dns.resolveTxt(domain).catch(() => [] as string[][]),
        3000,
        [] as string[][],
      ),
      this.detectNameservers(extractRegistrableDomain(domain)),
      token
        ? this.probeHttpChallenge(domain, token)
        : Promise.resolve({ reachedUs: false, httpsReady: false }),
    ]);

    const resolvedTxt = [...verifyTxtRaw, ...rootTxtRaw].map((parts) =>
      parts.join(''),
    );

    const expectedTxtVal = `portal-verify=${token}`;
    const txtMatches = Boolean(
      token &&
      resolvedTxt.some(
        (val) => val.includes(expectedTxtVal) || val.trim() === token,
      ),
    );

    const normalizedCnames = resolvedCnames.map((c) =>
      normalizePortalDomainInput(c),
    );
    const cnameMatchesTarget = normalizedCnames.some(
      (c) =>
        c === cnameTarget || c.endsWith(`.${this.getPlatformDomainBase()}`),
    );
    const ipMatchesServer = Boolean(serverIp && resolvedIps.includes(serverIp));

    const routingOk =
      cnameMatchesTarget || ipMatchesServer || httpProbe.reachedUs;
    const ownershipOk = txtMatches || httpProbe.reachedUs;
    const verified = routingOk && ownershipOk;

    let error: string | null = null;
    if (!verified) {
      if (!routingOk) {
        error = isApexPortalDomain(domain)
          ? `A record for @ does not resolve to ${serverIp || cnameTarget} yet (found: ${resolvedIps.join(', ') || 'none'}).`
          : `CNAME record for ${hostLabel} does not resolve to ${cnameTarget} yet (found: ${normalizedCnames.join(', ') || resolvedIps.join(', ') || 'none'}).`;
      } else if (!ownershipOk) {
        error =
          'DNS points to the platform, but ownership verification is pending. Add the TXT record or wait for HTTPS challenge routing.';
      }
    }

    const now = new Date();
    const existingMeta =
      tenant.customPortalDomainMeta &&
      typeof tenant.customPortalDomainMeta === 'object'
        ? (tenant.customPortalDomainMeta as Record<string, any>)
        : {};

    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        customPortalDomainStatus: verified ? 'VERIFIED' : 'PENDING_DNS',
        customPortalDomainVerifiedAt: verified ? now : null,
        customPortalDomainLastCheckedAt: now,
        customPortalDomainError: error,
        customPortalDomainMeta: {
          ...existingMeta,
          detectedProvider: nsResult.provider,
          nameservers: nsResult.nameservers,
          checks: {
            routingOk,
            ownershipOk,
            httpsReady: Boolean(httpProbe.httpsReady),
            resolvedIps,
            resolvedCnames: normalizedCnames,
            resolvedTxt,
            viaProxy:
              !ipMatchesServer && !cnameMatchesTarget && httpProbe.reachedUs,
          },
        },
      },
    });

    await this.invalidateDomainCaches(tenant.subdomain, domain);
    return this.getStatus(tenantId);
  }

  async disconnectDomain(tenantId: string): Promise<void> {
    const existing = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { subdomain: true, customPortalDomain: true },
    });
    if (!existing) throw new NotFoundException('Tenant not found');

    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        customPortalDomain: null,
        customPortalDomainStatus: 'NONE',
        customPortalDomainToken: null,
        customPortalDomainVerifiedAt: null,
        customPortalDomainLastCheckedAt: null,
        customPortalDomainError: null,
        customPortalDomainMeta: {},
      },
    });

    await this.invalidateDomainCaches(
      existing.subdomain,
      existing.customPortalDomain,
    );
  }

  async isKnownCustomDomainOrigin(origin: string): Promise<boolean> {
    try {
      const hostname = normalizePortalDomainInput(new URL(origin).hostname);
      if (!hostname) return false;
      const now = Date.now();
      if (this.cachedAllowedDomains.expiresAt <= now) {
        const rows = await this.prisma.tenant.findMany({
          where: {
            customPortalDomain: { not: null },
            customPortalDomainStatus: { in: ['PENDING_DNS', 'VERIFIED'] },
          },
          select: { customPortalDomain: true },
        });
        const nextSet = new Set<string>();
        rows.forEach((r) => {
          if (!r.customPortalDomain) return;
          nextSet.add(r.customPortalDomain);
          if (!r.customPortalDomain.startsWith('www.')) {
            nextSet.add(`www.${r.customPortalDomain}`);
          }
        });
        this.cachedAllowedDomains = {
          hosts: nextSet,
          expiresAt: now + 30 * 1000,
        };
      }
      return this.cachedAllowedDomains.hosts.has(hostname);
    } catch {
      return false;
    }
  }

  /**
   * Whether the proxy may ask for a certificate for this address. Only for ones
   * we really serve: the issuer allows a limited number a week for our whole
   * domain, and strangers try made-up names all day.
   */
  async isCaddyAllowedDomain(rawDomain: string): Promise<boolean> {
    const domain = normalizePortalDomainInput(rawDomain);
    if (!domain) return false;

    const base = this.getPlatformDomainBase();
    if (
      domain === 'localhost' ||
      domain.endsWith('.localhost') ||
      domain === base ||
      domain === 'qmova.app' ||
      domain === 'www.qmova.app'
    ) {
      return true;
    }
    if (domain.endsWith(`.${base}`)) {
      const name = domain.slice(0, -base.length - 1);
      if (OWN_SITES.includes(name)) return true;
      // A business has one name in front of our domain, never two.
      if (!name || name.includes('.')) return false;
      const business = await this.prisma.tenant.findUnique({
        where: { subdomain: name },
        select: { id: true },
      });
      return Boolean(business);
    }

    const candidates = domain.startsWith('www.')
      ? [domain, domain.slice(4)]
      : [domain];

    const match = await this.prisma.tenant.findFirst({
      where: {
        customPortalDomain: { in: candidates },
        customPortalDomainStatus: { in: ['PENDING_DNS', 'VERIFIED'] },
      },
      select: { id: true },
    });

    return Boolean(match);
  }

  async getChallengeTokenForHost(rawHost: string): Promise<{
    subdomain: string;
    domain: string;
    token: string;
  } | null> {
    const host = normalizePortalDomainInput(rawHost);
    if (!host) return null;
    const candidates = host.startsWith('www.') ? [host, host.slice(4)] : [host];
    const tenant = await this.prisma.tenant.findFirst({
      where: {
        customPortalDomain: { in: candidates },
        customPortalDomainStatus: { in: ['PENDING_DNS', 'VERIFIED'] },
      },
      select: {
        subdomain: true,
        customPortalDomain: true,
        customPortalDomainToken: true,
        customPortalDomainStatus: true,
        customPortalDomainVerifiedAt: true,
      },
    });
    if (
      !tenant ||
      !tenant.customPortalDomain ||
      !tenant.customPortalDomainToken
    ) {
      return null;
    }
    return {
      subdomain: tenant.subdomain,
      domain: tenant.customPortalDomain,
      token: tenant.customPortalDomainToken,
    };
  }

  private async invalidateDomainCaches(
    subdomain?: string | null,
    ...domains: Array<string | null | undefined>
  ) {
    this.cachedAllowedDomains.expiresAt = 0;
    try {
      const keys: string[] = [];
      if (subdomain) keys.push(`tenant:public:v2:${subdomain}`);
      for (const d of domains) {
        if (!d) continue;
        keys.push(`tenant:host:v1:${d}`);
        if (!d.startsWith('www.')) keys.push(`tenant:host:v1:www.${d}`);
      }
      if (keys.length > 0) {
        await this.redisService.client.del(...keys);
      }
    } catch {
      // non-fatal cache invalidation
    }
  }
}
