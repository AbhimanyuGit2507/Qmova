import { EmailService } from '../email.service';

describe('EmailService Brevo fallback', () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      AWS_ACCESS_KEY_ID: 'test-key',
      AWS_SECRET_ACCESS_KEY: 'test-secret',
      AWS_REGION: 'us-east-1',
      BREVO_API_KEY: 'test-brevo-key',
      BREVO_SENDER_EMAIL: 'noreply@qmova.com',
      BREVO_SENDER_NAME: 'Qmova',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('falls back to Brevo when AWS SES rejects an unverified recipient', async () => {
    const svc = new EmailService();
    const sesSend = jest
      .spyOn((svc as any).sesClient, 'send')
      .mockRejectedValue(new Error('Email address is not verified.'));
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messageId: '<brevo-123>' }),
    });
    global.fetch = fetchMock as any;

    const result = await svc.sendViaSes({
      to: 'newuser@example.com',
      subject: 'Verify your Qmova Account',
      htmlContent: '<p>OTP 123456</p>',
    });

    expect(sesSend).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.brevo.com/v3/smtp/email',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(result).toEqual({ success: true, messageId: '<brevo-123>' });
  });

  const mail = { to: 'a@example.test', subject: 'Hi', htmlContent: '<p/>' };

  it('uses Brevo directly when SES has no keys', async () => {
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ messageId: '<brevo-9>' }),
    });
    global.fetch = fetchMock;
    await expect(new EmailService().sendViaSes(mail)).resolves.toEqual({
      success: true,
      messageId: '<brevo-9>',
    });
  });

  it('never reports a production email as sent when no provider exists', async () => {
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    delete process.env.BREVO_API_KEY;
    process.env.NODE_ENV = 'production';
    const result = await new EmailService().sendViaSes(mail);
    expect(result.success).toBe(false);
  });
});
