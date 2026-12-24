import { encryptSmtpConfig, decryptSmtpConfig } from '../email-crypto.util';
import { MultiTenantEmailService } from '../multi-tenant-email.service';

describe('Email & SES Hardening', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('encryptSmtpConfig round-trips and fails closed in production without secret', () => {
    process.env.EMAIL_ENCRYPTION_KEY = 'test-key-32-chars-minimum-entropy';
    const cipher = encryptSmtpConfig({
      host: 'smtp.example.com',
      pass: 's3cr3t',
    });
    expect(cipher).not.toContain('s3cr3t');
    expect(decryptSmtpConfig(cipher)).toEqual({
      host: 'smtp.example.com',
      pass: 's3cr3t',
    });

    delete process.env.EMAIL_ENCRYPTION_KEY;
    delete process.env.JWT_SECRET;
    process.env.NODE_ENV = 'production';
    expect(() => encryptSmtpConfig({ host: 'smtp.example.com' })).toThrow(
      /EMAIL_ENCRYPTION_KEY/,
    );
  });

  it('refuses mock SES send in production when AWS credentials are missing', async () => {
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    delete process.env.BREVO_API_KEY;
    process.env.NODE_ENV = 'production';

    const prisma = {
      suppressedEmail: { findUnique: jest.fn().mockResolvedValue(null) },
      tenantEmailSettings: { findUnique: jest.fn().mockResolvedValue(null) },
      tenant: { findUnique: jest.fn().mockResolvedValue({ name: 'Acme' }) },
    };
    const svc = new MultiTenantEmailService(prisma as never);
    const res = await svc.sendEmail({
      tenantId: 't1',
      to: 'alice@example.com',
      subject: 'Hello\r\nBcc: evil@example.com',
      html: '<p>Hi</p>',
    });
    expect(res.success).toBe(false);
    expect(res.error).toBe('SES_NOT_CONFIGURED');
  });
});
