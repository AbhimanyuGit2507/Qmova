import { Logger, ValidationPipe } from '@nestjs/common';
import {
  CreateEnterpriseInquiryDto,
  EnterpriseInquiryService,
} from '../enterprise-inquiry.service';
import { EnterpriseInquiryController } from '../enterprise-inquiry.controller';

const valid = {
  name: 'Dr Nomsa Dlamini',
  email: 'Nomsa@Example.com',
  companyName: 'Dlamini Family Practice',
  phone: '+27 82 000 0000',
  message: 'We have two doctors and a full waiting room.',
};

// Same options as main.ts, so the test fails if the live endpoint would refuse the form.
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
});
const accept = (body: Record<string, unknown>) =>
  pipe.transform(body, {
    type: 'body',
    metatype: CreateEnterpriseInquiryDto,
  }) as Promise<CreateEnterpriseInquiryDto>;

function build(send?: jest.Mock) {
  const sendViaSes =
    send ?? jest.fn().mockResolvedValue({ success: true, messageId: 'm1' });
  const prisma = {
    enterpriseInquiry: {
      create: jest.fn().mockResolvedValue({ id: 'inq-1', status: 'PENDING' }),
      count: jest.fn().mockResolvedValue(1),
    },
  };
  const systemLog = { log: jest.fn().mockResolvedValue(undefined) };
  const service = new EnterpriseInquiryService(
    prisma as never,
    systemLog as never,
    { sendViaSes } as never,
  );
  return { service, prisma, systemLog, sendViaSes };
}

describe('enterprise inquiry (demo and contact forms)', () => {
  const original = process.env.SALES_ALERT_EMAIL;
  let errorLog: jest.SpyInstance;

  beforeEach(() => {
    process.env.SALES_ALERT_EMAIL = 'team@example.com';
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => {
    errorLog.mockRestore();
    if (original === undefined) delete process.env.SALES_ALERT_EMAIL;
    else process.env.SALES_ALERT_EMAIL = original;
  });

  describe('validation, using the same pipe as production', () => {
    it('accepts exactly what the public forms send', async () => {
      await expect(accept({ ...valid, website: '' })).resolves.toMatchObject({
        name: valid.name,
        companyName: valid.companyName,
      });
      await expect(
        accept({ ...valid, phone: undefined }),
      ).resolves.toBeDefined();
      // The upgrade dialog in Settings sends an empty phone.
      await expect(accept({ ...valid, phone: '' })).resolves.toBeDefined();
    });

    it.each([
      ['a bad email', { email: 'not-an-email' }],
      ['an empty name', { name: '   ' }],
      ['a missing message', { message: undefined }],
      ['a line break in the name', { name: 'A\r\nBcc: x@example.com' }],
      ['an oversized message', { message: 'x'.repeat(5001) }],
      ['an unknown field', { status: 'CLOSED' }],
      ['a tenant id', { tenantId: 'someone-else' }],
    ])('refuses %s', async (_label, change) => {
      await expect(accept({ ...valid, ...change })).rejects.toThrow();
    });
  });

  it('emails the team and confirms to the enquirer', async () => {
    const { service, sendViaSes, prisma } = build();
    await service.createInquiry(undefined, valid);

    expect(prisma.enterpriseInquiry.create).toHaveBeenCalledTimes(1);
    const recipients = sendViaSes.mock.calls.map(([m]) => m.to);
    expect(recipients).toEqual(['team@example.com', 'nomsa@example.com']);
    const [alert] = sendViaSes.mock.calls[0];
    expect(alert.replyTo).toBe('nomsa@example.com');
    expect(alert.htmlContent).toContain('Dlamini Family Practice');
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('alerts every address in a comma-separated list', async () => {
    process.env.SALES_ALERT_EMAIL = 'a@example.com, b@example.com';
    const { service, sendViaSes } = build();
    await service.createInquiry(undefined, valid);
    expect(sendViaSes.mock.calls[0][0].to).toEqual([
      'a@example.com',
      'b@example.com',
    ]);
  });

  it('escapes everything the visitor typed', async () => {
    const { service, sendViaSes } = build();
    await service.createInquiry(undefined, {
      ...valid,
      name: '<img src=x onerror=alert(1)>',
      companyName: '"><script>steal()</script>',
      message: '<a href="https://evil.example">click</a>',
    });
    const html: string = sendViaSes.mock.calls[0][0].htmlContent;
    expect(html).not.toMatch(/<script|<img src=x|<a href="https:\/\/evil/);
    expect(html).toContain('&lt;script&gt;');
  });

  it('never repeats visitor text in the confirmation, so it cannot carry spam', async () => {
    const { service, sendViaSes } = build();
    await service.createInquiry(undefined, {
      ...valid,
      name: 'WIN-A-PRIZE',
      companyName: 'evil.example',
      message: 'buy-now',
    });
    const confirmation = sendViaSes.mock.calls[1][0];
    expect(JSON.stringify(confirmation)).not.toMatch(
      /WIN-A-PRIZE|evil\.example|buy-now/,
    );
  });

  it('confirms once a day per address, but always alerts the team', async () => {
    const { service, sendViaSes, prisma } = build();
    prisma.enterpriseInquiry.count.mockResolvedValue(2);
    await service.createInquiry(undefined, valid);
    expect(sendViaSes.mock.calls.map(([m]) => m.to)).toEqual([
      'team@example.com',
    ]);
  });

  it('logs an error when SALES_ALERT_EMAIL is not set', async () => {
    delete process.env.SALES_ALERT_EMAIL;
    const { service, sendViaSes, systemLog } = build();
    await expect(service.createInquiry(undefined, valid)).resolves.toEqual({
      received: true,
    });
    expect(errorLog).toHaveBeenCalledWith(
      expect.stringContaining('SALES_ALERT_EMAIL'),
    );
    expect(systemLog.log).toHaveBeenCalledWith(
      'ERROR',
      expect.stringContaining('SALES_ALERT_EMAIL'),
      expect.objectContaining({ inquiryId: 'inq-1' }),
    );
    expect(sendViaSes.mock.calls.map(([m]) => m.to)).toEqual([
      'nomsa@example.com',
    ]);
  });

  it.each([
    ['fails', { success: false, error: 'down' }],
    ['is only mocked', { success: true, mocked: true }],
  ])('logs an error when the alert %s, and still accepts', async (_l, res) => {
    const { service } = build(jest.fn().mockResolvedValue(res));
    await expect(service.createInquiry(undefined, valid)).resolves.toEqual({
      received: true,
    });
    expect(errorLog).toHaveBeenCalledWith(expect.stringContaining('inq-1'));
  });

  it('keeps the enquiry when sending mail throws', async () => {
    const { service, prisma } = build(
      jest.fn().mockRejectedValue(new Error('boom')),
    );
    await expect(service.createInquiry(undefined, valid)).resolves.toEqual({
      received: true,
    });
    expect(prisma.enterpriseInquiry.create).toHaveBeenCalled();
  });

  it('silently drops a submission with the hidden field filled in', async () => {
    const { service, prisma, sendViaSes } = build();
    await expect(
      service.createInquiry(undefined, { ...valid, website: 'http://spam' }),
    ).resolves.toEqual({ received: true });
    expect(prisma.enterpriseInquiry.create).not.toHaveBeenCalled();
    expect(sendViaSes).not.toHaveBeenCalled();
  });

  it('takes the workspace from the session only', async () => {
    const { service, prisma } = build();
    const controller = new EnterpriseInquiryController(service);
    await controller.createInquiry(
      { user: { tenantId: 't-1' } } as never,
      valid,
    );
    expect(prisma.enterpriseInquiry.create.mock.calls[0][0].data.tenantId).toBe(
      't-1',
    );
  });

  it('limits how often one visitor can submit', () => {
    const handler = Object.getOwnPropertyDescriptor(
      EnterpriseInquiryController.prototype,
      'createInquiry',
    )!.value as object;
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(5);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(600_000);
  });
});
