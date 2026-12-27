import { promises as dns } from 'dns';
import {
  MultiTenantEmailService,
  ownAddress,
} from '../multi-tenant-email.service';
import { domainProof } from '../../tenant/domain-proof';

const origEnv = { ...process.env };
const domain = 'clinic.example';

const dnsError = (code: string) => Object.assign(new Error(code), { code });

describe('sending from an own domain, through Brevo', () => {
  let row: Record<string, any> | null;
  let taken: object | null;
  let customDomain: boolean;
  let brevo: { known: boolean; authenticated: boolean; down: boolean };
  let sent: any[];
  let txt: () => Promise<string[][]>;
  let service: MultiTenantEmailService;

  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    process.env.BREVO_API_KEY = 'k';
    process.env.BREVO_SENDER_EMAIL = 'sender@platform.test';
    process.env.AWS_ACCESS_KEY_ID = '';
    process.env.AWS_SECRET_ACCESS_KEY = '';
    row = null;
    taken = null;
    customDomain = true;
    brevo = { known: false, authenticated: false, down: false };
    sent = [];
    txt = () => Promise.reject(dnsError('ENOTFOUND'));
    jest.spyOn(dns, 'resolveTxt').mockImplementation(() => txt());
    const save = ({ data, update }: any) => {
      row = { tenantId: 't1', ...row, ...(data ?? update) };
      return Promise.resolve(row);
    };
    const prisma: any = {
      tenantEmailSettings: {
        findUnique: () => Promise.resolve(row && { ...row }),
        findFirst: () => Promise.resolve(taken),
        upsert: save,
        update: save,
        updateMany: save,
      },
      suppressedEmail: { findUnique: () => Promise.resolve(null) },
      tenant: { findUnique: () => Promise.resolve({ name: 'Clinic' }) },
      subscription: {
        findUnique: () =>
          Promise.resolve({
            status: 'ACTIVE',
            metadata: {},
            plan: { features: { customDomain } },
          }),
      },
    };
    const answer = (status: number, body: object) =>
      Promise.resolve(Response.json(body, { status }));
    jest.spyOn(global, 'fetch').mockImplementation(((
      url: string,
      init: any,
    ) => {
      if (brevo.down) return Promise.reject(new Error('away'));
      if (url.endsWith('/smtp/email')) {
        const mail = JSON.parse(init.body);
        const own = mail.sender.email.endsWith(`@${domain}`);
        if (own && !brevo.authenticated) return answer(400, {});
        sent.push(mail);
        return answer(201, { messageId: 'm' });
      }
      if (init.method === 'POST') brevo.known = true;
      if (!brevo.known) return answer(404, {});
      return answer(200, {
        authenticated: brevo.authenticated,
        dns_records: {
          dkim_record: {
            type: 'TXT',
            host_name: 'mail._domainkey',
            value: 'k=rsa;p=1',
            status: brevo.authenticated,
          },
          dmarc_record: {
            type: 'TXT',
            host_name: '_dmarc',
            value: 'v=DMARC1; p=none',
            status: false,
          },
        },
      });
    }) as any);
    service = new MultiTenantEmailService(prisma, undefined);
  });
  afterEach(() => {
    process.env = { ...origEnv };
    jest.restoreAllMocks();
  });

  const start = () => service.configureCustomDomain('t1', domain);
  const code = () => {
    txt = () =>
      Promise.resolve([[`portal-verify=${domainProof('t1', domain)}`]]);
  };
  const from = async () => {
    await service.sendEmail({
      tenantId: 't1',
      to: 'c@example.test',
      subject: 'Hi',
      html: '<p/>',
    });
    return sent.at(-1)?.sender.email;
  };

  it('uses it once Brevo is ready and the code is there, not before', async () => {
    expect(await start()).toMatchObject({ success: true, status: 'PENDING' });
    expect(row!.dnsRecords.map((r: any) => r.name)).toEqual([
      `_verify.${domain}`,
      `mail._domainkey.${domain}`,
      `_dmarc.${domain}`,
    ]);
    brevo.authenticated = true;
    await service.recheckDomain('t1');
    expect(await from()).toBe('sender@platform.test');
    code();
    await service.recheckDomain('t1');
    expect(await from()).toBe(`bookings@${domain}`);
  });

  it('stays confirmed while Brevo or the name server is away', async () => {
    brevo.authenticated = true;
    code();
    await start();
    brevo.down = true;
    await service.recheckDomain('t1');
    expect(row!.sesVerificationStatus).toBe('SUCCESS');
    brevo.down = false;
    txt = () => Promise.reject(dnsError('ESERVFAIL'));
    await service.recheckDomain('t1');
    expect(row!.sesVerificationStatus).toBe('SUCCESS');
    txt = () => Promise.reject(dnsError('ENOTFOUND'));
    await service.recheckDomain('t1');
    expect(row!.sesVerificationStatus).toBe('PENDING');
  });

  it('still delivers when the own address is refused, and says so', async () => {
    brevo.authenticated = true;
    code();
    await start();
    brevo.authenticated = false;
    expect(await from()).toBe('sender@platform.test');
    expect(row!.ownSenderError).toContain(`bookings@${domain}`);
    brevo.authenticated = true;
    expect(await from()).toBe(`bookings@${domain}`);
    expect(row!.ownSenderError).toBeNull();
  });

  it('refuses what cannot be theirs, before asking Brevo', async () => {
    const refused = async (d: string, why: RegExp) =>
      expect(await service.configureCustomDomain('t1', d)).toMatchObject({
        success: false,
        error: expect.stringMatching(why),
      });
    await refused('gmail.com', /own mailbox/);
    await refused('mail.qmova.com', /address of ours/);
    await refused('no dots', /Enter a domain/);
    taken = { tenantId: 't2' };
    await refused(domain, /Another business/);
    taken = null;
    customDomain = false;
    await refused(domain, /plan/);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('goes back to our address two weeks after the plan', async () => {
    brevo.authenticated = true;
    code();
    await start();
    customDomain = false;
    await service.recheckDomain('t1');
    expect(row!.sesVerificationStatus).toBe('SUCCESS');
    row!.domainNotIncludedSince = new Date(Date.now() - 15 * 86_400_000);
    await service.recheckDomain('t1');
    expect(await from()).toBe('sender@platform.test');
  });

  it('forgets it', async () => {
    code();
    await start();
    await service.forgetOwnSender('t1');
    expect(row).toMatchObject({ senderMode: 'DEFAULT', customDomain: null });
  });
});

describe('the address a business sends from', () => {
  const base = { sesVerificationStatus: 'SUCCESS' };
  it('is never one that was not confirmed itself', () => {
    expect(
      ownAddress({
        ...base,
        senderMode: 'CUSTOM_EMAIL',
        customDomain: domain,
        customFromEmail: 'ceo@bank.example',
      }),
    ).toBeNull();
    expect(
      ownAddress({
        ...base,
        senderMode: 'CUSTOM_DOMAIN',
        customDomain: domain,
        customFromEmail: 'ceo@bank.example',
      }),
    ).toBe(`bookings@${domain}`);
    expect(
      ownAddress({
        senderMode: 'CUSTOM_DOMAIN',
        sesVerificationStatus: 'PENDING',
        customDomain: domain,
      }),
    ).toBeNull();
  });
});
