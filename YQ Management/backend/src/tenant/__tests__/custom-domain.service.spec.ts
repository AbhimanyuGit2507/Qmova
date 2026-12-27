import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { CustomDomainService } from '../custom-domain.service';
import {
  extractDomainHostLabel,
  extractRegistrableDomain,
  isApexPortalDomain,
  normalizePortalDomainInput,
  resolveTenantPortalBaseUrl,
} from '@yq/shared';

describe('CustomDomainService & shared domain utilities', () => {
  const mockPrisma: any = {
    subscription: { findUnique: jest.fn() },
    tenant: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  const mockRedis: any = {
    client: { del: jest.fn(), get: jest.fn(), set: jest.fn() },
  };

  let service: CustomDomainService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CustomDomainService(mockPrisma, mockRedis);
  });

  it('normalizes domain inputs cleanly', () => {
    expect(
      normalizePortalDomainInput('HTTPS://Book.AcmeClinic.COM/booking/'),
    ).toBe('book.acmeclinic.com');
    expect(normalizePortalDomainInput('  acme.co.za:443/  ')).toBe(
      'acme.co.za',
    );
  });

  it('distinguishes apex domains (including multi-part TLDs) from subdomains', () => {
    expect(isApexPortalDomain('acmeclinic.com')).toBe(true);
    expect(isApexPortalDomain('acmeclinic.co.za')).toBe(true);
    expect(isApexPortalDomain('book.acmeclinic.com')).toBe(false);
    expect(isApexPortalDomain('book.acmeclinic.co.za')).toBe(false);
    expect(extractRegistrableDomain('book.acmeclinic.co.za')).toBe(
      'acmeclinic.co.za',
    );
    expect(extractDomainHostLabel('book.acmeclinic.co.za')).toBe('book');
    expect(extractDomainHostLabel('acmeclinic.co.za')).toBe('@');
  });

  it('resolves verified custom portal domain ahead of platform subdomain', () => {
    expect(
      resolveTenantPortalBaseUrl(
        {
          subdomain: 'acme',
          customPortalDomain: 'book.acmeclinic.com',
          customPortalDomainStatus: 'VERIFIED',
        },
        'qmova.yqbuddy.com',
      ),
    ).toBe('https://book.acmeclinic.com');

    expect(
      resolveTenantPortalBaseUrl(
        {
          subdomain: 'acme',
          customPortalDomain: 'book.acmeclinic.com',
          customPortalDomainStatus: 'PENDING_DNS',
        },
        'qmova.yqbuddy.com',
      ),
    ).toBe('https://acme.qmova.yqbuddy.com');
  });

  it('rejects custom domain connection when plan lacks customDomain', async () => {
    mockPrisma.subscription.findUnique.mockResolvedValue({
      status: 'ACTIVE',
      metadata: {},
      plan: { features: { customBranding: true, customDomain: false } },
    });

    await expect(
      service.connectDomain('t-1', 'book.acmeclinic.com', false),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects platform domains and conflicting domains', async () => {
    mockPrisma.subscription.findUnique.mockResolvedValue({
      status: 'ACTIVE',
      metadata: { customFeatures: { customDomain: true } },
      plan: { features: {} },
    });

    await expect(
      service.connectDomain('t-1', 'app.qmova.yqbuddy.com', false),
    ).rejects.toThrow(BadRequestException);

    mockPrisma.tenant.findMany.mockResolvedValue([
      { id: 't-other', customPortalDomainStatus: 'VERIFIED' },
    ]);
    await expect(
      service.connectDomain('t-1', 'book.acmeclinic.com', false),
    ).rejects.toThrow(ConflictException);
  });

  describe('which addresses may get a certificate', () => {
    const allowed = (host: string) => service.isCaddyAllowedDomain(host);
    const businesses = (...names: string[]) =>
      mockPrisma.tenant.findUnique.mockImplementation(({ where }: any) =>
        Promise.resolve(
          names.includes(where.subdomain) ? { id: where.subdomain } : null,
        ),
      );

    it('takes our own addresses, also while the database is away', async () => {
      const down = () => Promise.reject(new Error('database is away'));
      mockPrisma.tenant.findUnique.mockImplementation(down);
      mockPrisma.tenant.findFirst.mockImplementation(down);
      for (const host of ['', 'www.', 'app.', 'admin.', 'superadmin.'])
        expect(await allowed(`${host}qmova.yqbuddy.com`)).toBe(true);
    });

    it('takes the address of a business that exists', async () => {
      businesses('acme');
      expect(await allowed('acme.qmova.yqbuddy.com')).toBe(true);
      expect(await allowed('ACME.qmova.yqbuddy.com.')).toBe(true);
    });

    it('refuses made-up addresses under our domain', async () => {
      businesses('acme');
      mockPrisma.tenant.findFirst.mockResolvedValue(null);
      for (const host of [
        'nobody.qmova.yqbuddy.com',
        'www.acme.qmova.yqbuddy.com',
        'bank.example.www.acme.qmova.yqbuddy.com',
        '.qmova.yqbuddy.com',
        '*.qmova.yqbuddy.com',
        'acmeqmova.yqbuddy.com',
      ])
        expect([host, await allowed(host)]).toEqual([host, false]);
    });

    it('is not fooled by "localhost" in a name', async () => {
      mockPrisma.tenant.findFirst.mockResolvedValue(null);
      expect(await allowed('localhost.evil.com')).toBe(false);
      expect(await allowed('acme.localhost')).toBe(true);
    });
  });

  it('allows Caddy on-demand TLS for registered custom domains only', async () => {
    mockPrisma.tenant.findFirst.mockResolvedValue({ id: 't-1' });
    expect(await service.isCaddyAllowedDomain('book.acmeclinic.com')).toBe(
      true,
    );
    mockPrisma.tenant.findFirst.mockResolvedValue(null);
    expect(await service.isCaddyAllowedDomain('evil.com')).toBe(false);
  });
});
