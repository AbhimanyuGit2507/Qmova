import { BadRequestException } from '@nestjs/common';
import * as dns from 'dns';
import { WebhookUrlValidator } from '../webhook-url-validator.service';

jest.mock('dns', () => ({
  lookup: jest.fn(),
}));

describe('WebhookUrlValidator', () => {
  let validator: WebhookUrlValidator;
  const mockLookup = dns.lookup as unknown as jest.Mock;

  beforeEach(() => {
    validator = new WebhookUrlValidator();
    jest.clearAllMocks();
  });

  it('accepts valid external HTTPS URLs resolving to public IPs', async () => {
    mockLookup.mockImplementation((_host, _opts, cb) =>
      cb(null, [{ address: '93.184.216.34', family: 4 }]),
    );
    await expect(
      validator.validate('https://hooks.example.com/qmova'),
    ).resolves.toBeUndefined();
  });

  it('rejects spoofed localhost-like HTTP domains', async () => {
    await expect(
      validator.validate('http://evil-localhost.com/webhook'),
    ).rejects.toThrow(BadRequestException);
  });

  it.each([
    'https://169.254.169.254/latest/meta-data',
    'https://127.0.0.1/hook',
    'https://10.0.0.5/hook',
    'https://100.64.0.1/hook',
    'https://[::1]/hook',
    'https://[fc00::1]/hook',
    'https://[fe80::1]/hook',
    'https://[::ffff:127.0.0.1]/hook',
    'https://[::ffff:7f00:1]/hook',
  ])('rejects private/reserved IP literal %s', async (url) => {
    await expect(validator.validate(url)).rejects.toThrow(BadRequestException);
  });

  it('rejects hostnames if any resolved A/AAAA record is private', async () => {
    mockLookup.mockImplementation((_host, _opts, cb) =>
      cb(null, [
        { address: '93.184.216.34', family: 4 },
        { address: 'fd00::1', family: 6 },
      ]),
    );
    await expect(
      validator.validate('https://dual-stack.example.com/hook'),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects unresolvable hostnames instead of failing open', async () => {
    mockLookup.mockImplementation((_host, _opts, cb) =>
      cb(new Error('ENOTFOUND')),
    );
    await expect(
      validator.validate('https://nonexistent.invalid/hook'),
    ).rejects.toThrow(BadRequestException);
  });
});
