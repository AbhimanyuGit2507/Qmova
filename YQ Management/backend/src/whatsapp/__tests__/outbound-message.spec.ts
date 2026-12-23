import { OutboundMessageService } from '../outbound-message.service';

type Row = Record<string, unknown> & { id: string; status: string };

function build(row: Partial<Row> = {}, emails: string[] = []) {
  const stored: Row = {
    id: '11111111-1111-4111-8111-111111111111',
    tenantId: 't1',
    channel: 'WHATSAPP',
    recipient: '27821234567',
    eventType: 'TICKET_CALLED',
    body: 'It is <b>your</b> turn: https://a.example/x',
    status: 'QUEUED',
    providerMessageId: null,
    billedAt: null,
    emailedAt: null,
    tenant: { name: 'Acme', smsConnected: false },
    ...row,
  };
  const matches = (where: Record<string, unknown>) =>
    Object.entries(where).every(([key, want]) => {
      if (key === 'status')
        return (want as { in: string[] }).in.includes(stored.status);
      return stored[key] === want;
    });
  const prisma = {
    outboundMessage: {
      findFirst: jest.fn().mockResolvedValue(stored),
      findUnique: jest.fn().mockResolvedValue(stored),
      update: jest.fn(({ data }: { data: object }) => {
        Object.assign(stored, data);
        return Promise.resolve(stored);
      }),
      updateMany: jest.fn(
        ({ where, data }: { where: Record<string, unknown>; data: object }) => {
          if (!matches(where)) return Promise.resolve({ count: 0 });
          Object.assign(stored, data);
          return Promise.resolve({ count: 1 });
        },
      ),
    },
    notificationLog: { updateMany: jest.fn(), create: jest.fn() },
    communicationLog: { updateMany: jest.fn() },
    customer: {
      findMany: jest.fn().mockResolvedValue(emails.map((email) => ({ email }))),
    },
  };
  const email = {
    sendEmail: jest.fn().mockResolvedValue({ success: true, messageId: 'e1' }),
  };
  const sms = {
    isEnabled: jest.fn().mockReturnValue(true),
    send: jest.fn().mockResolvedValue({ success: true }),
  };
  const service = new OutboundMessageService(
    prisma as never,
    email as never,
    sms as never,
    { broadcastTenantUpdate: jest.fn() } as never,
  );
  return { service, stored, prisma, email, sms };
}

const failed = {
  tenantId: 't1',
  providerMessageId: 'wamid-1',
  status: 'FAILED' as const,
  errorCode: '131026',
  errorReason: 'This number could not receive the message.',
};

describe('OutboundMessageService delivery reports', () => {
  it('never moves backwards when reports arrive out of order', async () => {
    const t = build();
    await t.service.applyReport({ ...failed, status: 'READ' });
    await t.service.applyReport({ ...failed, status: 'DELIVERED' });
    await t.service.applyReport({ ...failed, status: 'SENT' });
    await t.service.applyReport(failed);
    expect(t.stored.status).toBe('READ');
    expect(t.email.sendEmail).not.toHaveBeenCalled();
  });

  it('emails the customer once when delivery fails', async () => {
    const t = build({ status: 'SENT', fallbackEmail: 'ann@example.com' });
    await t.service.applyReport(failed);
    await t.service.applyReport(failed);
    expect(t.stored.errorReason).toBe(failed.errorReason);
    expect(t.email.sendEmail).toHaveBeenCalledTimes(1);
    const mail = t.email.sendEmail.mock.calls[0][0];
    expect(mail.to).toBe('ann@example.com');
    expect(mail.html).toContain('&lt;b&gt;');
    expect(mail.html).not.toContain('<b>your');
  });

  it('does not email again when the event was already emailed', async () => {
    const t = build({
      status: 'SENT',
      emailedAt: new Date(),
      fallbackEmail: 'ann@example.com',
    });
    await t.service.applyReport(failed);
    expect(t.email.sendEmail).not.toHaveBeenCalled();
  });

  it('does not guess between people who share a phone number', async () => {
    const shared = build({ status: 'SENT' }, ['a@x.example', 'b@x.example']);
    await shared.service.applyReport(failed);
    expect(shared.email.sendEmail).not.toHaveBeenCalled();
    const single = build({ status: 'SENT' }, ['a@x.example']);
    await single.service.applyReport(failed);
    expect(single.email.sendEmail).toHaveBeenCalledTimes(1);
  });

  it.each(['REPLY', 'TEST', 'STAFF_ALERT'])(
    'never turns a %s into a customer email',
    async (eventType) => {
      const t = build({ status: 'SENT', eventType }, ['a@x.example']);
      await t.service.applyReport(failed);
      expect(t.email.sendEmail).not.toHaveBeenCalled();
    },
  );

  it('uses SMS after a failure only when the workspace switched it on', async () => {
    const off = build({ status: 'SENT' });
    await off.service.applyReport(failed);
    expect(off.sms.send).not.toHaveBeenCalled();
    const on = build({
      status: 'SENT',
      tenant: { name: 'Acme', smsConnected: true },
    });
    await on.service.applyReport(failed);
    expect(on.sms.send).toHaveBeenCalledTimes(1);
  });

  it('records what the provider says it will charge, once', async () => {
    const t = build();
    const pricing = { billable: true, category: 'utility' };
    await t.service.applyReport({ ...failed, status: 'SENT', pricing });
    await t.service.applyReport({
      ...failed,
      status: 'DELIVERED',
      pricing: { billable: false, category: 'service' },
    });
    expect(t.stored).toMatchObject({
      billable: true,
      pricingCategory: 'utility',
    });
  });
});
