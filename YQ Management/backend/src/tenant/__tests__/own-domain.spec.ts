import { promises as dns } from 'dns';
import { CustomDomainService } from '../custom-domain.service';
import { domainProof } from '../domain-proof';
import { isDue } from '../own-domain.cron';

const HOUR = 3_600_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const dnsError = (code: string) => Object.assign(new Error(code), { code });
const noAnswer = () => Promise.reject(dnsError('ESERVFAIL'));
const nothing = () => Promise.reject(dnsError('ENODATA'));

describe('looking after an own web address', () => {
  const origEnv = { ...process.env };
  const domain = 'book.clinic.example';
  let row: Record<string, any>;
  let others: Record<string, any>[];
  let included: boolean;
  let opens: boolean;
  const answers: Record<string, () => Promise<any>> = {};

  const update = jest.fn(({ data }: any) => {
    Object.assign(row, data);
    return Promise.resolve({ count: 1 });
  });
  const released = jest.fn();
  const prisma: any = {
    tenant: {
      findUnique: () => Promise.resolve({ ...row }),
      findMany: () => Promise.resolve(others),
      updateMany: update,
      update: (args: any) =>
        args.where.id === row.id
          ? update(args)
          : Promise.resolve(released(args.where.id)),
    },
    subscription: {
      findUnique: () =>
        Promise.resolve({
          status: 'ACTIVE',
          metadata: {},
          plan: { features: { customDomain: included } },
        }),
    },
  };
  const redis: any = { client: { del: jest.fn(), get: jest.fn() } };
  let service: CustomDomainService;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.DOMAIN_BASE = 'qmova.yqbuddy.com';
    process.env.PUBLIC_SERVER_IP = '5.9.1.10';
    delete process.env.CUSTOM_DOMAIN_CNAME_TARGET;
    row = {
      id: 't1',
      subdomain: 'acme',
      customPortalDomain: domain,
      customPortalDomainStatus: 'PENDING_DNS',
      customPortalDomainToken: null,
      customPortalDomainVerifiedAt: null,
      customPortalDomainMeta: {},
    };
    others = [];
    included = true;
    opens = true;
    Object.assign(answers, {
      resolve4: () => Promise.resolve(['5.9.1.10']),
      resolve6: nothing,
      resolveCname: nothing,
      resolveTxt: nothing,
      resolveNs: nothing,
    });
    for (const name of Object.keys(answers)) {
      jest.spyOn(dns, name as any).mockImplementation(() => answers[name]());
    }
    jest.spyOn(global, 'fetch').mockImplementation((url: string) => {
      if (!opens) return Promise.reject(new Error('no answer'));
      const own = url.includes(domain);
      return Promise.resolve(
        Response.json({ token: own ? domainProof('t1', domain) : null }),
      );
    });
    service = new CustomDomainService(prisma, redis);
  });
  afterEach(() => {
    process.env = { ...origEnv };
    jest.restoreAllMocks();
  });

  const check = async () => (await service.checkDomain('t1')).to;

  it('takes an address that points to this business by name', async () => {
    answers.resolveCname = () => Promise.resolve(['acme.qmova.yqbuddy.com']);
    expect(await check()).toBe('VERIFIED');
  });

  it('does not take one that only points to our server', async () => {
    // The owner may have left us, or belong to another business.
    expect(await check()).toBe('PENDING_DNS');
    answers.resolveCname = () => Promise.resolve(['other.qmova.yqbuddy.com']);
    expect(await check()).toBe('PENDING_DNS');
    answers.resolveTxt = () =>
      Promise.resolve([[`portal-verify=${domainProof('t2', domain)}`]]);
    expect(await check()).toBe('PENDING_DNS');
    answers.resolveTxt = () =>
      Promise.resolve([[`portal-verify=${domainProof('t1', domain)}`]]);
    expect(await check()).toBe('VERIFIED');
  });

  it('waits until the page opens safely', async () => {
    answers.resolveCname = () => Promise.resolve(['acme.qmova.yqbuddy.com']);
    const fetched = global.fetch as jest.Mock;
    fetched.mockImplementation((url: string) =>
      url.includes(domain)
        ? Promise.reject(new Error('no certificate yet'))
        : Promise.resolve(Response.json({})),
    );
    expect(await check()).toBe('PENDING_DNS');
    expect(row.customPortalDomainError).toContain('padlock');
  });

  it('names left-over records', async () => {
    answers.resolveCname = () => Promise.resolve(['acme.qmova.yqbuddy.com']);
    answers.resolve4 = () => Promise.resolve(['5.9.1.10', '203.0.113.7']);
    expect(await check()).toBe('PENDING_DNS');
    expect(row.customPortalDomainError).toContain('203.0.113.7');
  });

  it('never opens an address inside our network', async () => {
    answers.resolve4 = () => Promise.resolve(['10.0.0.4']);
    await check();
    const opened = (global.fetch as jest.Mock).mock.calls.map(([u]) => u);
    expect(opened.some((u: string) => u.includes(domain))).toBe(false);
  });

  describe('one that works', () => {
    beforeEach(() => {
      row.customPortalDomainStatus = 'VERIFIED';
      row.customPortalDomainVerifiedAt = new Date();
    });

    it('stays on when name servers do not answer', async () => {
      row.customPortalDomainMeta = { failingSince: ago(5 * HOUR) };
      opens = false;
      for (const name of Object.keys(answers)) answers[name] = noAnswer;
      expect(await check()).toBe('VERIFIED');
      expect(row.customPortalDomainError).toBeNull();
    });

    it('is switched off only after an hour of pointing elsewhere', async () => {
      answers.resolve4 = () => Promise.resolve(['203.0.113.7']);
      opens = false;
      expect(await check()).toBe('VERIFIED');
      row.customPortalDomainMeta.failingSince = ago(2 * HOUR);
      expect(await check()).toBe('PENDING_DNS');
      expect(row.customPortalDomainVerifiedAt).toBeNull();
    });

    it('goes on for two weeks after the plan, then pauses, then returns', async () => {
      included = false;
      expect(await check()).toBe('VERIFIED');
      row.customPortalDomainMeta.notIncludedSince = ago(15 * 24 * HOUR);
      expect(await check()).toBe('PAUSED');
      included = true;
      expect(await check()).toBe('VERIFIED');
      expect(row.customPortalDomainMeta.notIncludedSince).toBeNull();
    });

    it('is left alone when Qmova connected it', async () => {
      included = false;
      row.customPortalDomainMeta = {
        grantedByQmova: true,
        notIncludedSince: ago(90 * 24 * HOUR),
      };
      expect(await check()).toBe('VERIFIED');
    });
  });

  describe('an address another business added', () => {
    const connect = () => service.connectDomain('t1', domain);
    const other = (status: string, addedAt: string) => {
      others = [
        {
          id: 't2',
          subdomain: 'other',
          customPortalDomain: domain,
          customPortalDomainStatus: status,
          customPortalDomainMeta: { addedAt },
        },
      ];
    };

    it('stays theirs while it works or is paused', async () => {
      for (const status of ['VERIFIED', 'PAUSED']) {
        other(status, ago(99 * 24 * HOUR));
        await expect(connect()).rejects.toThrow('already used');
      }
    });

    it('is free again when they never showed it is theirs', async () => {
      other('PENDING_DNS', ago(HOUR));
      await expect(connect()).rejects.toThrow('_verify');
      expect(released).not.toHaveBeenCalled();
      other('PENDING_DNS', ago(25 * HOUR));
      await connect();
      expect(released).toHaveBeenCalledWith('t2');
    });

    it('goes at once to the business that has the code', async () => {
      other('PENDING_DNS', ago(HOUR));
      answers.resolveTxt = () =>
        Promise.resolve([[`portal-verify=${domainProof('t1', domain)}`]]);
      await connect();
      expect(released).toHaveBeenCalledWith('t2');
    });
  });
});

describe('when to look again', () => {
  const at = (ms: number) => new Date(Date.now() - ms);
  const MIN = 60_000;
  it.each([
    ['never looked', true, at(0), null, true],
    ['just added', true, at(10 * MIN), at(3 * MIN), true],
    ['just added, just looked', true, at(10 * MIN), at(MIN), false],
    ['added yesterday', true, at(24 * HOUR), at(20 * MIN), false],
    [
      'added yesterday, half an hour on',
      true,
      at(24 * HOUR),
      at(31 * MIN),
      true,
    ],
    ['given up on', true, at(20 * 24 * HOUR), at(5 * HOUR), false],
    ['works', false, at(99 * 24 * HOUR), at(31 * MIN), true],
  ])('%s', (_, waiting, added, checked, due) => {
    expect(isDue(waiting, added, checked)).toBe(due);
  });
});
