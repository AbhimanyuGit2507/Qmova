import { InOrder } from '../../common/in-order';
import { chatOf } from '../webhook-order';

describe('chatOf', () => {
  const evolution = (data: unknown) =>
    chatOf({ instanceName: 'biz', body: { event: 'messages.upsert', data } });

  it('knows the chat of every kind of notice', () => {
    expect(evolution({ key: { remoteJid: '2782@s' } })).toBe('biz:2782@s');
    expect(evolution([{ key: { remoteJid: '2782@s' } }])).toBe('biz:2782@s');
    expect(evolution({ state: 'open' })).toBe('biz:');
    expect(chatOf({ provider: 'META_CLOUD', body: null })).toBe('meta::');
    expect(
      chatOf({
        provider: 'META_CLOUD',
        body: {
          entry: [
            {
              changes: [
                {
                  value: {
                    metadata: { phone_number_id: '1' },
                    messages: [{ from: '2782' }],
                  },
                },
              ],
            },
          ],
        },
      }),
    ).toBe('meta:1:2782');
  });
});

describe('InOrder', () => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('keeps one chat in order and lets the others pass', async () => {
    const order = new InOrder();
    const seen: string[] = [];
    const say = (chat: string, what: string, ms: number) =>
      order.run(chat, async () => {
        await wait(ms);
        seen.push(what);
      });
    await Promise.all([
      say('a', 'a1', 40),
      say('a', 'a2', 0),
      say('b', 'b1', 5),
    ]);
    expect(seen).toEqual(['b1', 'a1', 'a2']);
  });

  it('goes on after a failure and remembers nothing afterwards', async () => {
    const order = new InOrder();
    const bad = order.run('a', () => Promise.reject(new Error('no')));
    const good = order.run('a', () => Promise.resolve('yes'));
    await expect(bad).rejects.toThrow('no');
    await expect(good).resolves.toBe('yes');
    await wait(0);
    expect(order['last'].size).toBe(0);
  });
});
