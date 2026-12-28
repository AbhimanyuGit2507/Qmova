import { WhatsappService } from '../whatsapp.service';

/**
 * Post-Visit CSAT & Recovery: a 1–3 rating replied over WhatsApp files a
 * private manager alert in the customer's Inbox conversation, on both providers.
 */
function build() {
  const prisma: any = {
    tenant: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'ten-1',
        name: 'Acme Clinic',
        chatbotEnabled: false,
        subscriptions: {
          status: 'ACTIVE',
          currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
        },
      }),
    },
    reviewRequest: { updateMany: jest.fn().mockResolvedValue({}) },
    chatSession: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ step: 20, context: { visitId: 'visit-1' } }),
      update: jest.fn().mockResolvedValue({}),
    },
    visit: {
      findFirst: jest.fn().mockResolvedValue({ id: 'visit-1' }),
      update: jest.fn().mockResolvedValue({}),
    },
    customerConversation: {
      upsert: jest.fn().mockResolvedValue({ id: 'conv-1' }),
    },
    message: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'msg-1' }),
      upsert: jest.fn().mockResolvedValue({ id: 'msg-0' }),
    },
  };
  const redis: any = {
    client: {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
    },
  };
  const realtime: any = {
    broadcastTenantUpdate: jest.fn(),
    visitRated: jest.fn(),
  };
  const evo: any = { extractMessageText: (m: any) => m?.conversation };
  const gateway: any = {
    reply: jest.fn().mockResolvedValue({ success: true }),
  };
  const consent: any = {
    handleKeyword: jest.fn().mockResolvedValue(null),
    isOptedOut: jest.fn().mockResolvedValue(false),
  };
  const outbound: any = { takeHeldMessages: jest.fn().mockResolvedValue([]) };
  const service = new WhatsappService(
    prisma,
    redis,
    { logWebhook: jest.fn() } as any,
    realtime,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    evo,
    gateway,
    {} as any,
    {} as any,
    consent,
    outbound,
    {} as any,
  );
  const alerts = () =>
    prisma.message.create.mock.calls
      .map((c: any[]) => c[0].data)
      .filter((d: any) => String(d.body).includes('Low rating'));
  return { service, prisma, alerts };
}

function metaText(body: string) {
  return {
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: 'pn-1' },
              messages: [
                {
                  id: 'wamid-1',
                  from: '27821234567',
                  type: 'text',
                  text: { body },
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

function evolutionText(body: string) {
  return {
    event: 'messages.upsert',
    data: {
      message: { conversation: body },
      key: {
        remoteJid: '27821234567@s.whatsapp.net',
        fromMe: false,
        id: 'evo-1',
      },
      pushName: 'Thabo',
    },
  };
}

const lowScoreAlert = {
  tenantId: 'ten-1',
  customerPhone: '27821234567',
  conversationId: 'conv-1',
  visitId: 'visit-1',
  body: expect.stringContaining('Low rating: 2 out of 5'),
  sender: 'SYSTEM',
  isRead: false,
};

describe('low CSAT reply over WhatsApp', () => {
  it('Meta Cloud: a 2/5 reply files a manager alert on the visit', async () => {
    const t = build();
    await t.service.handleMetaIncomingWebhook(metaText('2'));
    expect(t.alerts()).toEqual([lowScoreAlert]);
  });

  it('Meta Cloud: a 5/5 reply files no alert', async () => {
    const t = build();
    await t.service.handleMetaIncomingWebhook(metaText('5'));
    expect(t.alerts()).toEqual([]);
  });

  it('Evolution: a 2/5 reply files the alert inside the customer conversation', async () => {
    const t = build();
    await t.service.handleWebhook('inst-1', evolutionText('2'));
    expect(t.alerts()).toEqual([lowScoreAlert]);
  });

  it('Evolution: a 5/5 reply files no alert', async () => {
    const t = build();
    await t.service.handleWebhook('inst-1', evolutionText('5'));
    expect(t.alerts()).toEqual([]);
  });
});
