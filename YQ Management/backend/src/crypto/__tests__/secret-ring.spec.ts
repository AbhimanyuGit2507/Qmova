import { decrypt, encrypt } from '../../utils/encryption.util';
import {
  decryptSmtpConfig,
  encryptSmtpConfig,
} from '../../email/email-crypto.util';
import { secretRing } from '../secret-ring';

const KEYS = [
  'ENCRYPTION_KEY',
  'EMAIL_ENCRYPTION_KEY',
  'JWT_SECRET',
  'LEGACY_ENCRYPTION_SECRETS',
];

describe('older encrypted data survives a secret rotation', () => {
  const saved = { ...process.env };
  beforeEach(() => {
    for (const k of KEYS) delete process.env[k];
    process.env.JWT_SECRET = 'old-jwt';
  });
  afterAll(() => {
    process.env = saved;
  });

  it('encrypts with the dedicated key and still reads what JWT_SECRET wrote', () => {
    const name = encrypt('Thandi');
    const smtp = encryptSmtpConfig({ host: 'mail.example' });

    process.env.ENCRYPTION_KEY = 'pii-key';
    process.env.EMAIL_ENCRYPTION_KEY = 'mail-key';
    expect(decrypt(name)).toBe('Thandi');
    expect(decryptSmtpConfig(smtp)).toEqual({ host: 'mail.example' });

    const fresh = encrypt('Sipho');
    delete process.env.JWT_SECRET;
    expect(decrypt(fresh)).toBe('Sipho');
  });

  it('reads old data after JWT_SECRET changes when the old one is listed', () => {
    const name = encrypt('Thandi');
    const smtp = encryptSmtpConfig({ host: 'mail.example' });

    process.env.JWT_SECRET = 'new-jwt';
    expect(decryptSmtpConfig(smtp)).toBeNull();

    process.env.LEGACY_ENCRYPTION_SECRETS = 'older, old-jwt';
    expect(decrypt(name)).toBe('Thandi');
    expect(decryptSmtpConfig(smtp)).toEqual({ host: 'mail.example' });
  });

  it('treats blank settings as absent', () => {
    process.env.LEGACY_ENCRYPTION_SECRETS = ' ,';
    expect(secretRing('')).toEqual(['old-jwt']);
    expect(secretRing('a')).toEqual(['a', 'old-jwt']);
  });
});
