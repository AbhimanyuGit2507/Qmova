import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as dns from 'node:dns/promises';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { EmailService } from '../email/email.service';
import { WebhookUrlValidator } from '../webhooks/webhook-url-validator.service';
import {
  askDns,
  domainProof,
  hasProof,
  PLAN_GRACE_MS,
  proofRecord,
} from './domain-proof';
import { isPlatformDomain, OWN_SITES } from './web-address';
import {
  extractDomainHostLabel,
  extractRegistrableDomain,
  isApexPortalDomain,
  normalizePortalDomainInput,
  planFeaturesOf,
} from '@yq/shared';

export type DnsProviderId =
  'hostinger' | 'namecheap' | 'cloudflare' | 'godaddy' | 'direct';

/** PAUSED: it works, but the plan no longer includes it. */
export type PortalDomainStatus = 'NONE' | 'PENDING_DNS' | 'VERIFIED' | 'PAUSED';

export interface CustomDomainCheckResult {
  domain: string | null;
  status: PortalDomainStatus;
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
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** Someone who has not shown that a domain is theirs may hold it this long. */
export const HOLD_UNPROVEN_MS = DAY;
/** How long an address must be broken before links go back to our address. */
export const BROKEN_FOR_MS = HOUR;

/** What we remember about an address next to its status. */
interface DomainMeta {
  detectedProvider?: DnsProviderId;
  nameservers?: string[];
  checks?: CustomDomainCheckResult['checks'];
  addedAt?: string;
  /** Connected by Qmova itself, whatever the plan says. */
  grantedByQmova?: boolean;
  failingSince?: string | null;
  notIncludedSince?: string | null;
}

const metaOf = (value: unknown): DomainMeta =>
  value && typeof value === 'object' ? value : {};
const since = (iso?: string | null) =>
  iso ? Date.now() - new Date(iso).getTime() : 0;

interface Inspection {
  checks: CustomDomainCheckResult['checks'];
  ok: boolean;
  /** DNS did not answer: we know nothing new. */
  unsure: boolean;
  error: string | null;
}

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
  private readonly urls = new WebhookUrlValidator();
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
    @Optional() private readonly emailService?: EmailService,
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
    return (
      isPlatformDomain(domain) ||
      domain.endsWith('.local') ||
      IPV4_RE.test(domain)
    );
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

  /** Whether the plan of this business includes its own domain. */
  async planIncludesDomain(tenantId: string): Promise<boolean> {
    const sub = await this.prisma.subscription.findUnique({
      where: { tenantId },
      select: {
        status: true,
        metadata: true,
        plan: { select: { features: true } },
      },
    });
    const active = sub?.status === 'ACTIVE' || sub?.status === 'TRIAL';
    return (
      active && planFeaturesOf({ subscriptions: sub }).customDomain === true
    );
  }

  async assertCustomDomainEntitled(tenantId: string, isSuperAdmin: boolean) {
    if (isSuperAdmin || (await this.planIncludesDomain(tenantId))) return;
    throw new ForbiddenException(
      'Your plan does not include your own web address. Move to a bigger plan to use it.',
    );
  }

  /** Our address for this business. Pointing a domain at it shows it is theirs. */
  private targetFor(subdomain?: string | null): string {
    const platform = this.getCnameTarget();
    const base = this.getPlatformDomainBase();
    return subdomain && platform === base ? `${subdomain}.${base}` : platform;
  }

  private buildRecommendedRecords(params: {
    domain: string;
    cnameTarget: string;
    serverIp: string | null;
    token: string;
  }): CustomDomainCheckResult['recommendedRecords'] {
    const isApex = isApexPortalDomain(params.domain);
    const hostLabel = extractDomainHostLabel(params.domain);
    const ownTarget = params.cnameTarget !== this.getCnameTarget();
    const records: CustomDomainCheckResult['recommendedRecords'] = [];
    const add = (
      type: 'A' | 'CNAME' | 'TXT',
      host: string,
      value: string,
      purpose: string,
      required = true,
    ) => records.push({ type, host, value, ttl: 'Auto', required, purpose });

    if (isApex) {
      add(
        params.serverIp ? 'A' : 'CNAME',
        '@',
        params.serverIp || params.cnameTarget,
        'Sends visitors to your booking page.',
      );
      add(
        'CNAME',
        'www',
        params.domain,
        `So that www.${params.domain} works too.`,
        false,
      );
    } else {
      add(
        'CNAME',
        hostLabel,
        params.cnameTarget,
        'Sends visitors to your booking page.',
      );
    }
    const proof = proofRecord(params.domain, params.token);
    add(
      'TXT',
      extractDomainHostLabel(proof.name),
      proof.value,
      isApex || !ownTarget
        ? 'Shows that this address is yours.'
        : 'Only needed with Cloudflare’s orange cloud on.',
      isApex || !ownTarget,
    );

    return records;
  }

  async getStatus(tenantId: string): Promise<CustomDomainCheckResult> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        subdomain: true,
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

    const cnameTarget = this.targetFor(tenant.subdomain);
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
    const meta = metaOf(tenant.customPortalDomainMeta);
    const token =
      tenant.customPortalDomainToken || domainProof(tenant.id, domain);

    return {
      domain,
      status: tenant.customPortalDomainStatus as PortalDomainStatus,
      isApex: isApexPortalDomain(domain),
      hostLabel: extractDomainHostLabel(domain),
      registrableDomain: extractRegistrableDomain(domain),
      detectedProvider: meta.detectedProvider || 'direct',
      nameservers: meta.nameservers ?? [],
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
    await this.makeRoomFor(tenantId, domain, altDomain);

    const existing = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        subdomain: true,
        customPortalDomain: true,
        customPortalDomainToken: true,
        customPortalDomainStatus: true,
        customPortalDomainVerifiedAt: true,
        customPortalDomainMeta: true,
      },
    });
    if (!existing) throw new NotFoundException('Tenant not found');

    const { provider, nameservers } = await this.detectNameservers(
      extractRegistrableDomain(domain),
    );
    const same = existing.customPortalDomain === domain;
    const before = same ? metaOf(existing.customPortalDomainMeta) : {};
    const proven = same && existing.customPortalDomainStatus === 'VERIFIED';
    const meta: DomainMeta = {
      ...before,
      detectedProvider: provider,
      nameservers,
      addedAt: before.addedAt ?? new Date().toISOString(),
      grantedByQmova: before.grantedByQmova || isSuperAdmin,
    };

    try {
      await this.prisma.tenant.update({
        where: { id: tenantId },
        data: {
          customPortalDomain: domain,
          customPortalDomainStatus: proven ? 'VERIFIED' : 'PENDING_DNS',
          customPortalDomainToken:
            (same && existing.customPortalDomainToken) ||
            domainProof(tenantId, domain),
          customPortalDomainVerifiedAt: proven
            ? existing.customPortalDomainVerifiedAt
            : null,
          customPortalDomainError: null,
          customPortalDomainMeta: meta as Prisma.InputJsonObject,
        },
      });
    } catch (err) {
      // Two businesses added it in the same moment.
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException(
          'Another business has just added this address. Contact us if it is yours.',
        );
      }
      throw err;
    }

    await this.invalidateDomainCaches(
      existing.subdomain,
      existing.customPortalDomain,
      domain,
    );
    return this.getStatus(tenantId);
  }

  /**
   * An address that is in use belongs to the business that proved it. One that
   * was only typed in is held for a day, and gives way at once to a business
   * that shows the domain is its own.
   */
  private async makeRoomFor(
    tenantId: string,
    domain: string,
    altDomain: string,
  ) {
    const others = await this.prisma.tenant.findMany({
      where: {
        id: { not: tenantId },
        customPortalDomain: { in: [domain, altDomain] },
      },
      select: {
        id: true,
        subdomain: true,
        customPortalDomain: true,
        customPortalDomainStatus: true,
        customPortalDomainMeta: true,
      },
    });
    for (const other of others) {
      if (other.customPortalDomainStatus !== 'PENDING_DNS') {
        throw new ConflictException(
          'This address is already used by another business on Qmova. Contact us if it is yours.',
        );
      }
      const { addedAt } = metaOf(other.customPortalDomainMeta);
      if (addedAt && since(addedAt) < HOLD_UNPROVEN_MS) {
        const proof = domainProof(tenantId, domain);
        if ((await hasProof(domain, [proof])).found) continue;
        const record = proofRecord(domain, proof);
        throw new ConflictException(
          `Another business added this address today. If it is yours, add a TXT record where you bought the domain, then try again. Name: ${extractDomainHostLabel(record.name)} Value: ${record.value}`,
        );
      }
    }
    for (const other of others) await this.release(other);
  }

  private async release(tenant: {
    id: string;
    subdomain: string;
    customPortalDomain: string | null;
  }) {
    await this.prisma.tenant.update({
      where: { id: tenant.id },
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
      tenant.subdomain,
      tenant.customPortalDomain,
    );
  }

  /** Opens the address as a visitor would. Says whether it reached us. */
  private async opensHere(host: string, token?: string): Promise<boolean> {
    try {
      const res = await fetch(`https://${host}/.well-known/portal-verify`, {
        headers: { Accept: 'application/json' },
        // It is a stranger's server until we know better: never follow it.
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      if (!token) return true;
      const body = (await res.json().catch(() => null)) as {
        token?: string;
      } | null;
      return res.ok && body?.token === token;
    } catch {
      return false;
    }
  }

  private async inspect(tenant: {
    id: string;
    subdomain: string;
    domain: string;
    token: string;
    wasVerified: boolean;
  }): Promise<Inspection> {
    const { domain } = tenant;
    const base = this.getPlatformDomainBase();
    const target = this.targetFor(tenant.subdomain);
    const [serverIp, ips, ipv6, ourIpv6, cnames, proof] = await Promise.all([
      this.resolveServerIp(),
      askDns(() => dns.resolve4(domain)),
      askDns(() => dns.resolve6(domain)),
      askDns(() => dns.resolve6(target)),
      askDns(() => dns.resolveCname(domain)),
      hasProof(domain, [tenant.token, domainProof(tenant.id, domain)]),
    ]);

    const names = (cnames ?? []).map((c) => normalizePortalDomainInput(c));
    const addresses = ips ?? [];
    const toUs = Boolean(serverIp && addresses.includes(serverIp));
    const namedToUs = names.some(
      (c) => c === target || c === base || c.endsWith(`.${base}`),
    );
    const isPublic = !addresses.some((ip) =>
      this.urls.isPrivateOrReservedIp(ip),
    );
    const opens =
      addresses.length > 0 &&
      isPublic &&
      (await this.opensHere(domain, tenant.token));

    // Old records next to ours send some visitors to the old website.
    const strayIps = toUs ? addresses.filter((ip) => ip !== serverIp) : [];
    const strayIpv6 =
      toUs || namedToUs
        ? (ipv6 ?? []).filter((ip) => !(ourIpv6 ?? []).includes(ip))
        : [];
    const routingOk =
      (toUs || namedToUs || opens) && !strayIps.length && !strayIpv6.length;
    // Where it points can be the work of an earlier owner of the business name;
    // pointing at this business's own address, or our code, cannot.
    const ownershipOk =
      tenant.wasVerified ||
      proof.found ||
      (target !== this.getCnameTarget() && names.includes(target));
    // Some servers cannot open their own public address. Then DNS decides.
    const httpsReady = opens || (routingOk && !(await this.opensHere(base)));

    const isApex = isApexPortalDomain(domain);
    const label = extractDomainHostLabel(domain);
    const found = [...names, ...addresses].join(', ');
    let error: string | null = null;
    if (strayIps.length) {
      error = `There is more than one A record. Delete the one with ${strayIps.join(' and ')}, or some visitors end up on your old website.`;
    } else if (strayIpv6.length) {
      error = `Delete the AAAA record with ${strayIpv6.join(' and ')}. It sends some visitors somewhere else.`;
    } else if (!routingOk) {
      error = found
        ? `The address points to ${found}. Change the ${isApex && serverIp ? 'A' : 'CNAME'} record “${label}” to ${isApex && serverIp ? serverIp : target}.`
        : 'We cannot find your record yet. It can take up to an hour after you add it.';
    } else if (!ownershipOk) {
      error = `The address points to us. Now add the TXT record, so we know it is yours.`;
    } else if (!httpsReady) {
      error =
        'Almost there. The secure padlock is being made, which can take a few minutes. We keep checking.';
    }

    return {
      ok: routingOk && ownershipOk && httpsReady,
      unsure: !routingOk && ips === null,
      error,
      checks: {
        routingOk,
        ownershipOk,
        httpsReady,
        resolvedIps: addresses,
        resolvedCnames: names,
        resolvedTxt: proof.texts.filter((t) => t.startsWith('portal-verify=')),
        viaProxy: opens && !toUs && !namedToUs,
      },
    };
  }

  /** "Check now". */
  async verifyDomain(
    tenantId: string,
    isSuperAdmin = false,
  ): Promise<CustomDomainCheckResult> {
    await this.assertCustomDomainEntitled(tenantId, isSuperAdmin);
    await this.checkDomain(tenantId);
    return this.getStatus(tenantId);
  }

  /**
   * Looks at an address again and saves what we found. An address that works
   * is not switched off by one bad answer, only when it stays broken.
   */
  async checkDomain(
    tenantId: string,
  ): Promise<{ from: PortalDomainStatus; to: PortalDomainStatus }> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        subdomain: true,
        customPortalDomain: true,
        customPortalDomainStatus: true,
        customPortalDomainToken: true,
        customPortalDomainVerifiedAt: true,
        customPortalDomainMeta: true,
      },
    });
    if (!tenant || !tenant.customPortalDomain) {
      throw new BadRequestException('Add your address first.');
    }

    const domain = tenant.customPortalDomain;
    const from = tenant.customPortalDomainStatus as PortalDomainStatus;
    const meta = metaOf(tenant.customPortalDomainMeta);
    const wasVerified = from === 'VERIFIED' || from === 'PAUSED';
    const [found, included, host] = await Promise.all([
      this.inspect({
        id: tenant.id,
        subdomain: tenant.subdomain,
        domain,
        token: tenant.customPortalDomainToken || domainProof(tenantId, domain),
        wasVerified,
      }),
      meta.grantedByQmova || this.planIncludesDomain(tenantId),
      this.detectNameservers(extractRegistrableDomain(domain)),
    ]);

    const now = new Date();
    const failingSince =
      wasVerified && !found.ok && !found.unsure
        ? (meta.failingSince ?? now.toISOString())
        : null;
    const notIncludedSince = included
      ? null
      : (meta.notIncludedSince ?? now.toISOString());

    let to: PortalDomainStatus = found.ok ? 'VERIFIED' : 'PENDING_DNS';
    if (wasVerified && since(failingSince) < BROKEN_FOR_MS) to = 'VERIFIED';
    if (to === 'VERIFIED' && !included) {
      if (from !== 'VERIFIED' || since(notIncludedSince) >= PLAN_GRACE_MS) {
        to = 'PAUSED';
      }
    }

    const next: DomainMeta = {
      ...meta,
      detectedProvider: host.nameservers.length
        ? host.provider
        : meta.detectedProvider,
      nameservers: host.nameservers.length
        ? host.nameservers
        : meta.nameservers,
      // No answer: keep showing what we saw last.
      checks: found.unsure && meta.checks ? meta.checks : found.checks,
      failingSince: to === 'PENDING_DNS' ? null : failingSince,
      notIncludedSince,
    };
    const saved = await this.prisma.tenant.updateMany({
      // Someone may have changed or removed the address while we looked.
      where: { id: tenantId, customPortalDomain: domain },
      data: {
        customPortalDomainStatus: to,
        customPortalDomainVerifiedAt:
          to === 'PENDING_DNS'
            ? null
            : (tenant.customPortalDomainVerifiedAt ?? now),
        customPortalDomainLastCheckedAt: now,
        customPortalDomainError:
          found.unsure && wasVerified ? null : found.error,
        customPortalDomainMeta: next as Prisma.InputJsonObject,
      },
    });
    if (saved.count === 0) return { from, to: from };
    if (from !== to) {
      await this.invalidateDomainCaches(tenant.subdomain, domain);
    }
    return { from, to };
  }

  /** Tells the owners when an address starts or stops working by itself. */
  async tellOwners(tenantId: string, to: PortalDomainStatus): Promise<void> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        customPortalDomain: true,
        customPortalDomainError: true,
        subdomain: true,
        users: { where: { role: 'OWNER' }, select: { email: true } },
      },
    });
    const domain = tenant?.customPortalDomain;
    if (!tenant || !domain) return;
    const ours = `${tenant.subdomain}.${this.getPlatformDomainBase()}`;
    const news = {
      VERIFIED: {
        subject: `${domain} works now`,
        lines: [
          `Customers can book at https://${domain}/booking. New messages use this address from now on.`,
        ],
      },
      PENDING_DNS: {
        subject: `${domain} stopped working`,
        lines: [
          `Links in your messages use ${ours} again, so customers can still book.`,
          tenant.customPortalDomainError ?? '',
        ].filter(Boolean),
      },
      PAUSED: {
        subject: `${domain} now sends customers to ${ours}`,
        lines: [
          'Your plan does not include your own web address. Links you shared keep working, but customers see our address.',
        ],
      },
      NONE: null,
    }[to];
    if (!news) return;
    for (const { email } of tenant.users) {
      await this.emailService?.sendNotice(email, {
        ...news,
        button: {
          text: 'Open settings',
          path: '/dashboard/settings/workspace?tab=customer#custom-domain',
        },
      });
    }
  }

  async disconnectDomain(tenantId: string): Promise<void> {
    const existing = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, subdomain: true, customPortalDomain: true },
    });
    if (!existing) throw new NotFoundException('Tenant not found');
    await this.release(existing);
  }

  /** Only addresses a business has shown to be its own. */
  async isKnownCustomDomainOrigin(origin: string): Promise<boolean> {
    try {
      const hostname = normalizePortalDomainInput(new URL(origin).hostname);
      if (!hostname) return false;
      const now = Date.now();
      if (this.cachedAllowedDomains.expiresAt <= now) {
        const rows = await this.prisma.tenant.findMany({
          where: {
            customPortalDomain: { not: null },
            customPortalDomainStatus: 'VERIFIED',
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
        customPortalDomainStatus: { not: 'NONE' },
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
        customPortalDomainStatus: { not: 'NONE' },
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
