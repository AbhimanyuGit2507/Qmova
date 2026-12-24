import { WhatsAppGatewayService } from '../whatsapp-gateway.service';
import { WhatsappEvolutionClient } from '../whatsapp-evolution.client';
import { templatesForEvent } from '../meta-template-catalogue';

const active = {
  status: 'ACTIVE',
  currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
  trialEndDate: null,
};
const metaTenant = {
  id: 't1',
  name: 'Acme',
  subdomain: 'acme',
  whatsappProvider: 'META_CLOUD',
  whatsappConnected: true,
  whatsappInstanceId: null as string | null,
  metaCloudAccountId: 'waba-1',
  metaCloudPhoneNumberId: 'phone-1',
  metaCloudToken: 'token' as string | null,
  subscriptions: active,
  smsConnected: false,
};

function build(
  options: {
    tenant?: Partial<typeof metaTenant>;
    windowOpen?: boolean;
    approved?: string[];
    optedOut?: boolean;
  } = {},
) {
  const locks = new Map<string, string>();
  const redis = {
    set: jest.fn((key: string, value: string) => {
      if (locks.has(key)) return Promise.resolve(null);
      locks.set(key, value);
      return Promise.resolve('OK');
    }),
    get: jest.fn((key: string) => Promise.resolve(locks.get(key) ?? null)),
    del: jest.fn((key: string) => Promise.resolve(locks.delete(key) ? 1 : 0)),
    incr: jest.fn().mockResolvedValue(1),
    expire: jest.fn().mockResolvedValue(1),
  };
  const prisma = {
    tenant: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ ...metaTenant, ...options.tenant }),
    },
    message: {
      findFirst: jest
        .fn()
        .mockResolvedValue(options.windowOpen ? { id: 'm1' } : null),
    },
    outboundMessage: { update: jest.fn().mockResolvedValue({}) },
  };
  const evolution = {
    sendMessage: jest
      .fn()
      .mockResolvedValue({ success: true, providerId: 'evo-1' }),
    sendMediaMessage: jest.fn(),
    sendListMessage: jest.fn(),
  };
  const sent = { success: true, providerId: 'wamid-1' };
  const meta = {
    sendText: jest.fn().mockResolvedValue(sent),
    sendTemplate: jest.fn().mockResolvedValue(sent),
    sendList: jest.fn().mockResolvedValue(sent),
    sendMedia: jest.fn().mockResolvedValue(sent),
  };
  const { MetaTemplateService } = jest.requireActual<
    typeof import('../meta-template.service')
  >('../meta-template.service');
  const templates = new MetaTemplateService({
    metaMessageTemplate: {
      findMany: ({ where }: { where: { name: { in: string[] } } }) =>
        Promise.resolve(
          where.name.in
            .filter((n) => (options.approved || []).includes(n))
            .map((name) => ({ name })),
        ),
      updateMany: jest.fn(),
    },
  } as never);
  const outbound = {
    create: jest.fn().mockResolvedValue('row-1'),
    markSent: jest.fn(),
    markFailed: jest.fn(),
    deliverFallback: jest.fn().mockResolvedValue('EMAIL'),
  };
  const sms = {
    isEnabled: jest.fn().mockReturnValue(false),
    send: jest.fn().mockResolvedValue({ success: true }),
  };
  const gateway = new WhatsAppGatewayService(
    prisma as never,
    evolution as never,
    meta as never,
    templates,
    outbound as never,
    { isOptedOut: () => Promise.resolve(Boolean(options.optedOut)) } as never,
    sms as never,
    { client: redis } as never,
  );
  return { gateway, evolution, meta, outbound, sms };
}

const called = {
  tenantId: 't1',
  to: '082 123 4567',
  body: 'Hi Ann, your turn for *Physio*',
  eventType: 'TICKET_CALLED',
  ticketId: 'v1',
  stageId: 's1',
  templateParameters: { customer_name: 'Ann', ticket: 'A-1' },
};
const CALLED = templatesForEvent('TICKET_CALLED')[1].name;

describe('WhatsAppGatewayService', () => {
  it('sends free text inside the 24-hour window, with the row id for delivery reports', async () => {
    const t = build({ windowOpen: true });
    const res = await t.gateway.send(called);
    expect(res).toMatchObject({ success: true, provider: 'META_CLOUD' });
    expect(t.meta.sendText).toHaveBeenCalledWith(
      { phoneNumberId: 'phone-1', token: 'token' },
      '27821234567',
      called.body,
      'row-1',
    );
    expect(t.meta.sendTemplate).not.toHaveBeenCalled();
  });

  it('sends the approved template with real details outside the window', async () => {
    const t = build({ approved: [CALLED] });
    await t.gateway.send(called);
    expect(t.meta.sendText).not.toHaveBeenCalled();
    const template = t.meta.sendTemplate.mock.calls[0][2];
    expect(template.name).toBe(CALLED);
    expect(JSON.stringify(template)).toContain('"text":"Ann"');
    expect(JSON.stringify(template)).toContain('"text":"Acme"');
    expect(JSON.stringify(template)).not.toContain('Physio');
  });

  it('emails instead when no template is approved, and lets a later send retry', async () => {
    const t = build();
    const res = await t.gateway.send(called);
    expect(res).toMatchObject({
      success: false,
      error: 'TEMPLATE_NOT_APPROVED',
      fallbackSent: 'EMAIL',
    });
    expect(t.meta.sendTemplate).not.toHaveBeenCalled();
    expect(t.outbound.markFailed).toHaveBeenCalled();
    const again = await t.gateway.send(called);
    expect(again.error).toBe('TEMPLATE_NOT_APPROVED');
  });

  it('retries with a template when Meta says the window has closed', async () => {
    const t = build({ windowOpen: true, approved: [CALLED] });
    t.meta.sendText.mockResolvedValue({ success: false, errorCode: 131047 });
    const res = await t.gateway.send(called);
    expect(res.success).toBe(true);
    expect(t.meta.sendTemplate).toHaveBeenCalledTimes(1);
  });

  it('does not message the same ticket stage twice', async () => {
    const t = build({ windowOpen: true });
    await t.gateway.send(called);
    const second = await t.gateway.send(called);
    expect(second.error).toBe('IDEMPOTENT_DUPLICATE_SKIPPED');
    expect(t.meta.sendText).toHaveBeenCalledTimes(1);
    await t.gateway.send({ ...called, force: true });
    expect(t.meta.sendText).toHaveBeenCalledTimes(2);
  });

  it('sends a verification code as the authentication template and never stores it', async () => {
    const [code] = templatesForEvent('VERIFICATION_CODE');
    const t = build({ approved: [code.name], optedOut: true });
    const res = await t.gateway.send({
      tenantId: 't1',
      to: '+27821234567',
      body: 'Your Acme verification code is 123456. It expires in 5 minutes.',
    });
    expect(res.success).toBe(true);
    expect(JSON.stringify(t.meta.sendTemplate.mock.calls[0][2])).toContain(
      '123456',
    );
    expect(t.outbound.create.mock.calls[0][0].body).toBeNull();
  });

  it('holds a staff reply and asks the customer to answer when the window is closed', async () => {
    const t = build({ approved: ['qmova_message_waiting_v1'] });
    const res = await t.gateway.send({
      tenantId: 't1',
      to: '+27821234567',
      body: 'Your results are ready',
      kind: 'staff_reply',
      eventType: 'STAFF_REPLY',
    });
    expect(res.success).toBe(true);
    expect(JSON.stringify(t.meta.sendTemplate.mock.calls[0])).not.toContain(
      'results',
    );
  });

  it('uses the linked phone for a QR workspace through the same call', async () => {
    const t = build({
      tenant: { whatsappProvider: 'EVOLUTION', whatsappInstanceId: 'inst' },
    });
    const res = await t.gateway.send(called);
    expect(res).toMatchObject({ success: true, provider: 'EVOLUTION' });
    expect(t.evolution.sendMessage).toHaveBeenCalledWith(
      'inst',
      '27821234567',
      called.body,
    );
  });

  it('says when the number is not on WhatsApp, not that the phone is offline', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          '{"status":400,"error":"Bad Request","response":{"message":[{"exists":false,"number":"27821234567"}]}}',
          { status: 400 },
        ),
      );
    const client = new WhatsappEvolutionClient(
      {} as never,
      {} as never,
      { logRequest: jest.fn(), logResponse: jest.fn() } as never,
    );
    Object.assign(client, { evoUrl: 'http://wa.test' });
    const { error } = await client.fetchEvo('/message/sendText/x', 'POST', {});
    expect(error?.message).toBe('This number is not on WhatsApp.');
  });

  it('keeps a linked phone working when the official account is not set up', async () => {
    const t = build({
      tenant: {
        metaCloudToken: null,
        whatsappInstanceId: 'inst',
        whatsappConnected: true,
      },
    });
    expect((await t.gateway.send(called)).provider).toBe('EVOLUTION');
  });

  it.each(['META_CLOUD', 'EVOLUTION'])(
    'honours STOP on %s without falling back to email',
    async (whatsappProvider) => {
      const t = build({
        optedOut: true,
        windowOpen: true,
        tenant: { whatsappProvider, whatsappInstanceId: 'inst' },
      });
      const res = await t.gateway.send(called);
      expect(res.error).toBe('OPTED_OUT');
      expect(t.meta.sendText).not.toHaveBeenCalled();
      expect(t.evolution.sendMessage).not.toHaveBeenCalled();
      expect(t.outbound.deliverFallback).not.toHaveBeenCalled();
    },
  );

  it('blocks both connections when the plan has lapsed', async () => {
    const t = build({
      windowOpen: true,
      tenant: { subscriptions: { ...active, status: 'EXPIRED' } },
    });
    expect((await t.gateway.send(called)).error).toBe('SUBSCRIPTION_INACTIVE');
  });
});
