import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { QueueController } from '../queue.controller';

const proto = QueueController.prototype as unknown as Record<string, any>;
const scoped = Object.getOwnPropertyNames(proto).filter((n) => {
  if (n === 'constructor') return false;
  const path = Reflect.getMetadata(PATH_METADATA, proto[n]);
  return (
    typeof path === 'string' &&
    !path.startsWith('public/') &&
    (path.includes(':id') || path.startsWith('tokens/:tokenId'))
  );
});

function build(allow: boolean) {
  const calls: string[] = [];
  const guard = async () => {
    if (!allow)
      throw new ForbiddenException('You do not have access to this branch.');
  };
  const service: any = new Proxy(
    { assertQueueInScope: guard, assertTokenInScope: guard },
    {
      get(t: any, k: string) {
        if (k in t) return t[k];
        return () => {
          calls.push(k);
          return Promise.resolve({});
        };
      },
    },
  );
  return { ctrl: new QueueController(service), calls };
}
const req = { user: { tenantId: 't1', userId: 'u1', role: 'MANAGER' } } as any;

describe('QueueController branch scope', () => {
  it('covers every by-id route', () => {
    expect(scoped.length).toBeGreaterThanOrEqual(9);
  });
  it.each(scoped)('%s refuses another branch', async (name) => {
    const { ctrl, calls } = build(false);
    await expect(
      (ctrl as any)[name](req, 'south-id', { status: 'ACTIVE' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(calls).toEqual([]);
  });
  it.each(scoped)('%s runs in scope', async (name) => {
    const { ctrl, calls } = build(true);
    await (ctrl as any)[name](req, 'north-id', { status: 'ACTIVE' });
    expect(calls.length).toBeGreaterThan(0);
  });
});
