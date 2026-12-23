import { MessagingConsentService } from '../messaging-consent.service';
import { WhatsappService } from '../whatsapp.service';

function build() {
  const optOuts = new Set<string>();
  const legacy = new Map<string, string>();
  let down = 0;
  type Key = { tenantId_phone: { tenantId: string; phone: string } };
  const id = (k: Key) =>
    `${k.tenantId_phone.tenantId}:${k.tenantId_phone.phone}`;
  const prisma = {
    messagingOptOut: {
      findUnique: ({ where }: { where: Key }) =>
        Promise.resolve(optOuts.has(id(where)) ? { id: 'o' } : null),
      upsert: ({ where }: { where: Key }) =>
        down-- > 0
          ? Promise.reject(new Error('database is restarting'))
          : Promise.resolve(optOuts.add(id(where))),
      deleteMany: ({ where }: { where: { tenantId: string; phone: string } }) =>
        Promise.resolve(optOuts.delete(`${where.tenantId}:${where.phone}`)),
    },
    tenant: {
      findFirst: jest.fn().mockResolvedValue({
        id: 't1',
        name: 'Acme',
        // A lapsed plan and no assistant must not swallow STOP.
        chatbotEnabled: false,
        subscriptions: null,
      }),
    },
    customerConversation: { upsert: jest.fn().mockResolvedValue({ id: 'c' }) },
    message: { create: jest.fn(), upsert: jest.fn(), findFirst: jest.fn() },
  };
  const redis = {
    client: {
      get: (k: string) => Promise.resolve(legacy.get(k) ?? null),
      set: (k: string, v: string) => Promise.resolve(legacy.set(k, v)),
      del: (k: string) => Promise.resolve(legacy.delete(k) ? 1 : 0),
    },
  };
  const consent = new MessagingConsentService(prisma as never, redis as never);
  const reply = jest.fn().mockResolvedValue({ success: true });
  const none = {} as never;
  const whatsapp = new WhatsappService(
    prisma as never,
    redis as never,
    { logWebhook: jest.fn() } as never,
    { broadcastTenantUpdate: jest.fn() } as never,
    none,
    none,
    none,
    none,
    none,
    {
      extractMessageText: (m: { conversation: string }) => m.conversation,
    } as never,
    { reply } as never,
    none,
    none,
    consent,
    none,
    none,
  );
  const failOnce = () => (down = 1);
  return { consent, legacy, reply, whatsapp, failOnce };
}

const viaMeta = (t: ReturnType<typeof build>, body: string, id: string) =>
  t.whatsapp.handleMetaIncomingWebhook({
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: 'p1' },
              messages: [
                { id, from: '27821234567', type: 'text', text: { body } },
              ],
            },
          },
        ],
      },
    ],
  });
const viaPhone = (t: ReturnType<typeof build>, body: string, id: string) =>
  t.whatsapp.handleWebhook('inst', {
    event: 'messages.upsert',
    data: {
      message: { conversation: body },
      key: { remoteJid: '27821234567@s.whatsapp.net', fromMe: false, id },
    },
  });

describe.each([
  ['official API', viaMeta],
  ['linked phone', viaPhone],
])('STOP and START over the %s', (_name, receive) => {
  it('opts out, confirms, and opts back in', async () => {
    const t = build();
    await receive(t, ' Stop. ', 'm1');
    expect(await t.consent.isOptedOut('t1', '082 123 4567')).toBe(true);
    expect(await t.consent.isOptedOut('t2', '0821234567')).toBe(false);
    expect(t.reply.mock.calls[0][2]).toContain('Reply START');

    await receive(t, 'start', 'm2');
    expect(await t.consent.isOptedOut('t1', '0821234567')).toBe(false);
    expect(t.reply).toHaveBeenCalledTimes(2);
  });

  it('is not lost when the database fails, and is answered once', async () => {
    const t = build();
    t.failOnce();
    await expect(receive(t, 'STOP', 'm1')).rejects.toThrow('restarting');
    await receive(t, 'STOP', 'm1');
    await receive(t, 'STOP', 'm1');
    expect(await t.consent.isOptedOut('t1', '0821234567')).toBe(true);
    expect(t.reply).toHaveBeenCalledTimes(1);
  });
});

describe('MessagingConsentService', () => {
  const tenant = { id: 't1', name: 'Acme' };

  it('leaves ordinary messages alone, even when they contain the word', async () => {
    const { consent } = build();
    for (const text of ['please stop calling', 'start', 'cancel', '5'])
      expect(await consent.handleKeyword(tenant, '27821', text)).toBeNull();
  });

  it('still honours opt-outs saved before the move to the database', async () => {
    const { consent, legacy } = build();
    legacy.set('wa_optout:t1:27821234567', '1');
    expect(await consent.isOptedOut('t1', '+27 82 123 4567')).toBe(true);
    await consent.handleKeyword(tenant, '27821234567', 'START');
    expect(await consent.isOptedOut('t1', '27821234567')).toBe(false);
  });
});
