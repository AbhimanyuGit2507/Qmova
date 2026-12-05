import { Prisma } from '@prisma/client';
import {
  claimWebhookEvent,
  releaseWebhookEvent,
} from '../processed-webhook.util';

function fakePrisma() {
  const seen = new Set<string>();
  return {
    seen,
    processedWebhook: {
      create: jest.fn(async ({ data }: any) => {
        const key = `${data.provider}:${data.eventId}`;
        if (seen.has(key)) {
          throw new Prisma.PrismaClientKnownRequestError('Unique', {
            code: 'P2002',
            clientVersion: 'test',
          });
        }
        seen.add(key);
      }),
      deleteMany: jest.fn(async ({ where }: any) => {
        seen.delete(`${where.provider}:${where.eventId}`);
      }),
    },
  };
}

describe('processed webhook claims', () => {
  it('claims an event once and rejects the duplicate', async () => {
    const p = fakePrisma();
    expect(await claimWebhookEvent(p, 'stripe', 'evt_1')).toBe(true);
    expect(await claimWebhookEvent(p, 'stripe', 'evt_1')).toBe(false);
    // Same id from another provider is a different event.
    expect(await claimWebhookEvent(p, 'paystack', 'evt_1')).toBe(true);
  });

  it('lets a retry through after a failed attempt is released', async () => {
    const p = fakePrisma();
    await claimWebhookEvent(p, 'stripe', 'evt_2');
    await releaseWebhookEvent(p, 'stripe', 'evt_2');
    expect(await claimWebhookEvent(p, 'stripe', 'evt_2')).toBe(true);
  });

  it('does not block events that have no id', async () => {
    const p = fakePrisma();
    expect(await claimWebhookEvent(p, 'stripe', undefined)).toBe(true);
    expect(p.processedWebhook.create).not.toHaveBeenCalled();
  });

  it('rethrows unexpected database errors', async () => {
    const p = fakePrisma();
    p.processedWebhook.create.mockRejectedValueOnce(new Error('db down'));
    await expect(claimWebhookEvent(p, 'stripe', 'evt_3')).rejects.toThrow(
      'db down',
    );
  });
});
