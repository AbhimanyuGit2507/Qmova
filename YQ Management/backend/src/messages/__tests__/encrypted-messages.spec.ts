import { randomBytes } from 'crypto';
import { encryptFields, resetFieldCrypto } from '../../crypto';
import { MessagesService } from '../messages.service';

describe('the inbox with encryption on', () => {
  const before = process.env.FIELD_ENCRYPTION_KEYS;
  beforeAll(() => {
    process.env.FIELD_ENCRYPTION_KEYS = `k1:${randomBytes(32).toString('base64')}`;
    resetFieldCrypto();
  });
  afterAll(() => {
    if (before === undefined) delete process.env.FIELD_ENCRYPTION_KEYS;
    else process.env.FIELD_ENCRYPTION_KEYS = before;
    resetFieldCrypto();
  });

  it('shows what Qmova sent in plain words', async () => {
    const stored = encryptFields('OutboundMessage', {
      id: 'o1',
      tenantId: 't1',
      eventType: 'VISIT_CALLED',
      body: 'It is your turn',
      recipient: '+27821110000',
      status: 'SENT',
      createdAt: new Date(),
    });
    expect(stored.body).toMatch(/^enc:v1:/);
    const service = Object.assign(Object.create(MessagesService.prototype), {
      prisma: {
        outboundMessage: { findMany: () => Promise.resolve([stored]) },
        communicationLog: { findMany: () => Promise.resolve([]) },
      },
    });
    const shown = await service.withAutomatic('t1', ['+27821110000'], []);
    expect(shown.map((m: { body: string }) => m.body)).toEqual([
      'It is your turn',
    ]);
  });
});
