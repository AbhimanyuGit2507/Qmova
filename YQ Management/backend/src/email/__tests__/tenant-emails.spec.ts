import { MultiTenantEmailService } from '../multi-tenant-email.service';
import { connectMailServer } from '../mail-server';
import { createBrandEmailLayout } from '../email-layout';
import { DEFAULT_COLOR, brandOf, tenantLook } from '../tenant-look';

const origEnv = { ...process.env };
const origFetch = global.fetch;
afterEach(() => {
  process.env = { ...origEnv };
  global.fetch = origFetch;
});

describe('how a business looks in its emails', () => {
  const tenant = {
    name: 'Riverside Clinic',
    supportEmail: 'desk@riverside.test',
    branding: { primaryColor: '#0f766e', logoUrl: 'https://x.test/logo.png' },
  };

  it('follows its customer pages until it chooses something else', () => {
    expect(tenantLook(null, tenant)).toEqual({
      name: 'Riverside Clinic',
      color: '#0f766e',
      onColor: '#FFFFFF',
      logoUrl: 'https://x.test/logo.png',
      replyTo: 'desk@riverside.test',
      address: null,
      whiteLabel: false,
    });
    expect(
      tenantLook({ displayName: 'Riverside', brandColor: '#ffee00' }, tenant),
    ).toMatchObject({
      name: 'Riverside',
      color: '#ffee00',
      onColor: '#0F172A',
    });
    expect(tenantLook(null, { name: 'New' }).color).toBe(DEFAULT_COLOR);
  });

  it('never sends replies to our own address', () => {
    process.env.SES_DEFAULT_FROM_EMAIL = 'hello@platform.test';
    expect(
      tenantLook({ replyToEmail: 'hello@platform.test' }, tenant).replyTo,
    ).toBe('desk@riverside.test');
  });

  it('shows the business name when there is no logo, and its address below', () => {
    const look = tenantLook(
      { displayName: 'Riverside', footerAddress: '1 River Road' },
      { ...tenant, branding: null },
    );
    const html = createBrandEmailLayout({
      title: 'Hi',
      content: '',
      brand: brandOf(look),
    });
    expect(html).not.toContain('qmova-light-logo');
    expect(html).toContain('>Riverside</div>');
    expect(html).toContain('Riverside &bull; 1 River Road');
  });

  it('hides the Qmova name for a white label plan or an own web address', () => {
    const plan = (features: object, customFeatures = {}) =>
      tenantLook(null, {
        subscriptions: { plan: { features }, metadata: { customFeatures } },
      }).whiteLabel;
    expect(plan({})).toBe(false);
    expect(plan({ whiteLabeling: true })).toBe(true);
    expect(plan({ whiteLabeling: true }, { whiteLabeling: false })).toBe(false);
    expect(
      tenantLook(null, { customPortalDomainStatus: 'VERIFIED' }).whiteLabel,
    ).toBe(true);
  });
});

describe('sending', () => {
  function service(settings: unknown = null, other: unknown = null) {
    return new MultiTenantEmailService({
      suppressedEmail: { findUnique: jest.fn().mockResolvedValue(null) },
      tenantEmailSettings: {
        findUnique: jest.fn().mockResolvedValue(settings),
        findFirst: jest.fn().mockResolvedValue(other),
        upsert: jest.fn(),
      },
      tenant: { findUnique: jest.fn().mockResolvedValue({ name: 'Acme' }) },
    } as never);
  }
  const mail = { tenantId: 't1', to: 'a@b.test', subject: 's', html: 'h' };

  it('uses Brevo without Amazon keys, in the name of the branch, sender or business', async () => {
    delete process.env.AWS_ACCESS_KEY_ID;
    process.env.BREVO_API_KEY = 'k';
    const bodies: { sender: { name: string } }[] = [];
    global.fetch = jest.fn((_url, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      return Promise.resolve(
        new Response(JSON.stringify({ messageId: 'm1' }), { status: 201 }),
      );
    }) as never;

    const first = await service().sendEmail(mail);
    expect(first).toMatchObject({ success: true, provider: 'BREVO' });
    await service({ displayName: 'Acme Cars' }).sendEmail(mail);
    await service({ displayName: 'Acme Cars' }).sendEmail({
      ...mail,
      fromName: 'Acme North',
    });
    expect(bodies.map((b) => b.sender.name)).toEqual([
      'Acme',
      'Acme Cars',
      'Acme North',
    ]);
  });

  it('refuses a domain or address another business confirmed', async () => {
    const svc = service(null, { tenantId: 't2' });
    expect(await svc.configureCustomDomain('t1', 'acme.co.za')).toMatchObject({
      success: false,
    });
    expect(
      await svc.verifyCustomEmailIdentity('t1', 'me@acme.co.za'),
    ).toMatchObject({ success: false });
  });

  it('only connects to public mail servers', async () => {
    process.env.NODE_ENV = 'production';
    const server = { user: 'u', pass: 'p', port: 587 };
    for (const host of ['127.0.0.1', '10.0.0.4', 'localhost']) {
      await expect(connectMailServer({ ...server, host })).rejects.toThrow(
        'could not find a mail server',
      );
    }
    await expect(
      connectMailServer({ ...server, host: '8.8.8.8', port: 6379 }),
    ).rejects.toThrow('Use one of these ports');
  });
});
