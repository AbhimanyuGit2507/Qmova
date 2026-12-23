import { MetaAccountService } from '../meta-account.service';
import { MetaTemplateService } from '../meta-template.service';
import { META_TEMPLATE_CATALOGUE } from '../meta-template-catalogue';
import { DEFAULT_META_GRAPH_VERSION } from '../meta-graph';

type Call = { url: string; method: string; body: any; auth?: string };
const WABA = '1022000001';
const PHONE = '1044000001';

/** Stands in for graph.facebook.com. The first matching path wins. */
function mockGraph(routes: [RegExp, unknown, number?][]) {
  const calls: Call[] = [];
  jest.spyOn(global, 'fetch').mockImplementation((input, init) => {
    const url = input as string;
    calls.push({
      url,
      method: init?.method || 'GET',
      body: init?.body ? JSON.parse(init.body as string) : undefined,
      auth: (init?.headers as Record<string, string>)?.Authorization,
    });
    const route = routes.find(([path]) => path.test(url));
    if (!route) throw new Error(`Unexpected call to ${url}`);
    const [, body, status = 200] = route;
    return Promise.resolve({
      ok: status < 400,
      status,
      json: () => Promise.resolve(body),
    } as Response);
  });
  return calls;
}

function build(tenant: object = {}, taken: object | null = null) {
  const prisma = {
    tenant: {
      findUnique: jest.fn().mockResolvedValue({
        whatsappProvider: 'META_CLOUD',
        metaCloudAccountId: WABA,
        metaCloudPhoneNumberId: PHONE,
        metaCloudToken: 'saved-token',
        ...tenant,
      }),
      findFirst: jest.fn().mockResolvedValue(taken),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const templates = { sync: jest.fn().mockResolvedValue({}) };
  return {
    prisma,
    templates,
    account: new MetaAccountService(prisma as never, templates as never),
  };
}

const phones = {
  data: [{ id: PHONE, display_phone_number: '+27 82 000 0000' }],
};
const signup: [RegExp, unknown, number?][] = [
  [/oauth\/access_token/, { access_token: 'business-token' }],
  [/\/phone_numbers/, phones],
  [/\/subscribed_apps/, { success: true }],
  [/\/register/, { success: true }],
];
const input = { code: 'one-time-code', wabaId: WABA, phoneNumberId: PHONE };

describe('MetaAccountService', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = {
      ...env,
      META_APP_ID: 'app-1',
      META_CONFIG_ID: 'config-1',
      META_APP_SECRET: 'app-secret',
      META_GRAPH_VERSION: '',
    };
  });
  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  it('hides the Facebook button until every value is set, and never returns the secret', () => {
    const { account } = build();
    expect(JSON.stringify(account.signupConfig())).not.toContain('app-secret');
    expect(account.signupConfig()).toMatchObject({ enabled: true });
    delete process.env.META_CONFIG_ID;
    expect(account.signupConfig()).toEqual({ enabled: false });
  });

  it('exchanges the code, subscribes to incoming messages, registers and saves', async () => {
    const calls = mockGraph(signup);
    const t = build();
    const res = await t.account.completeSignup('t1', input);

    expect(
      calls.map((c) => c.url.split('?')[0].split('/').slice(4).join('/')),
    ).toEqual([
      'oauth/access_token',
      `${WABA}/phone_numbers`,
      `${WABA}/subscribed_apps`,
      `${PHONE}/register`,
    ]);
    expect(calls[0].url).toContain(`/${DEFAULT_META_GRAPH_VERSION}/`);
    expect(calls[0].url).toContain('code=one-time-code');
    expect(calls[2]).toMatchObject({
      method: 'POST',
      auth: 'Bearer business-token',
    });
    expect(calls[3].body.pin).toMatch(/^\d{6}$/);
    expect(t.prisma.tenant.update.mock.calls[0][0]).toMatchObject({
      where: { id: 't1' },
      data: {
        metaCloudAccountId: WABA,
        whatsappProvider: 'META_CLOUD',
        whatsappConnected: true,
      },
    });
    expect(t.templates.sync).toHaveBeenCalledWith('t1');
    expect(JSON.stringify(res)).not.toContain('business-token');
  });

  it('saves nothing when Facebook rejects the code', async () => {
    mockGraph([[/oauth/, { error: { code: 100, message: 'expired' } }, 400]]);
    const t = build();
    await expect(t.account.completeSignup('t1', input)).rejects.toThrow(
      'try again',
    );
    expect(t.prisma.tenant.update).not.toHaveBeenCalled();
  });

  it('refuses a number that belongs to another account or workspace', async () => {
    mockGraph([[/\/phone_numbers/, { data: [{ id: '999999' }] }]]);
    const creds = { wabaId: WABA, phoneNumberId: PHONE, accessToken: 'x' };
    const wrong = build();
    await expect(wrong.account.saveCredentials('t1', creds)).rejects.toThrow(
      'does not belong',
    );
    mockGraph(signup);
    const taken = build({}, { id: 't2' });
    await expect(taken.account.saveCredentials('t1', creds)).rejects.toThrow(
      'another workspace',
    );
    expect(taken.prisma.tenant.update).not.toHaveBeenCalled();
  });

  it('refuses ids that could change the request path', async () => {
    const calls = mockGraph(signup);
    await expect(
      build().account.saveCredentials('t1', {
        wabaId: '../me',
        phoneNumberId: PHONE,
        accessToken: 'x',
      }),
    ).rejects.toThrow('must be the numbers');
    expect(calls).toHaveLength(0);
  });

  it('reports the real sending limit and a connected number as healthy', async () => {
    const calls = mockGraph([
      [
        new RegExp(PHONE),
        {
          status: 'CONNECTED',
          quality_rating: 'GREEN',
          whatsapp_business_manager_messaging_limit: 'TIER_2K',
        },
      ],
    ]);
    expect(await build().account.health('t1')).toMatchObject({
      valid: true,
      needsAttention: false,
      messagingLimit: '2,000 customers a day',
    });
    expect(calls[0].url).toContain('whatsapp_business_manager_messaging_limit');
  });

  it('invents no limit, and flags expired or disconnected numbers in plain words', async () => {
    mockGraph([[new RegExp(PHONE), { status: 'PENDING' }]]);
    expect(await build().account.health('t1')).toMatchObject({
      valid: true,
      needsAttention: true,
      messagingLimit: null,
    });
    mockGraph([[new RegExp(PHONE), { error: { code: 190 } }, 401]]);
    expect(await build().account.health('t1')).toMatchObject({
      valid: false,
      error: expect.stringContaining('expired') as string,
    });
  });
});

describe('MetaTemplateService', () => {
  afterEach(() => jest.restoreAllMocks());

  function templates() {
    const rows = new Map<string, any>();
    const service = new MetaTemplateService({
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          metaCloudAccountId: WABA,
          metaCloudToken: 'saved-token',
        }),
      },
      metaMessageTemplate: {
        findMany: () => Promise.resolve([...rows.values()]),
        upsert: ({ where, create, update }: any) => {
          const name = where.tenantId_wabaId_name_language.name as string;
          const row = rows.get(name);
          rows.set(name, row ? { ...row, ...update } : create);
          return Promise.resolve({});
        },
        updateMany: ({ where, data }: any) => {
          const row = rows.get(where.name as string);
          if (row && row.wabaId === where.wabaId) Object.assign(row, data);
          return Promise.resolve({ count: row ? 1 : 0 });
        },
      },
    } as never);
    return { service, rows };
  }

  it('submits only what is missing and stores the approval of the rest', async () => {
    const [first, second, ...rest] = META_TEMPLATE_CATALOGUE;
    const calls = mockGraph([
      [
        /message_templates\?/,
        {
          data: [
            { id: '1', name: first.name, language: 'en', status: 'APPROVED' },
            {
              id: '2',
              name: second.name,
              language: 'en',
              status: 'REJECTED',
              rejected_reason: 'INVALID_FORMAT',
            },
          ],
        },
      ],
      [/message_templates$/, { id: '3', status: 'PENDING' }],
    ]);
    const { service, rows } = templates();
    const result = await service.sync('t1');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(rest.length);
    expect(result.approved).toBe(1);
    expect(rows.get(second.name)).toMatchObject({
      status: 'REJECTED',
      rejectedReason: 'INVALID_FORMAT',
    });
    expect(rows.get(rest[0].name).status).toBe('PENDING');
  });

  it('applies approval webhooks to the account they name only', async () => {
    const { service, rows } = templates();
    const [{ name }] = META_TEMPLATE_CATALOGUE;
    rows.set(name, { name, wabaId: WABA, status: 'PENDING' });
    const approved = { event: 'APPROVED', message_template_name: name };
    await service.applyWebhook('555', approved);
    expect(rows.get(name).status).toBe('PENDING');
    await service.applyWebhook(WABA, approved);
    expect(rows.get(name).status).toBe('APPROVED');
  });
});
