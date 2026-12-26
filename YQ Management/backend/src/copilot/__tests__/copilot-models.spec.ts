import { askModels, backupModels, type ChatModel } from '../copilot-models';

const model = (name: string): ChatModel => ({
  endpoint: 'https://models.test/chat',
  apiKey: 'key',
  model: name,
});
const full = (seconds?: number) =>
  new Response('{}', {
    status: 429,
    headers: seconds ? { 'retry-after': String(seconds) } : {},
  });

/** Each model answers with its own list of replies, one per question. */
function provider(replies: Record<string, (Response | Error)[]>) {
  const asked: string[] = [];
  jest.spyOn(global, 'fetch').mockImplementation((_url, init) => {
    const name = JSON.parse(init?.body as string).model as string;
    asked.push(name);
    const next = replies[name].shift();
    return next instanceof Error
      ? Promise.reject(next)
      : Promise.resolve(next as Response);
  });
  return asked;
}

describe('asking the assistant models', () => {
  const sleep = jest.fn().mockResolvedValue(undefined);
  const onWait = jest.fn();
  const ask = (...names: string[]) =>
    askModels(names.map(model), { messages: [] }, { onWait, sleep });
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it('goes on with the next model when the first is over its limit', async () => {
    const asked = provider({ a: [full(9)], b: [new Response('ok')] });
    const answer = await ask('a', 'b');
    expect(answer.model.model).toBe('b');
    expect(asked).toEqual(['a', 'b']);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('goes on when a model is broken, too large or does not reply', async () => {
    provider({
      a: [new Response('', { status: 503 })],
      b: [new Response('', { status: 413 })],
      c: [new Error('timeout')],
      d: [new Response('ok')],
    });
    expect((await ask('a', 'b', 'c', 'd')).model.model).toBe('d');
  });

  it('waits for the model that is free first when all are full', async () => {
    const asked = provider({ a: [full(15)], b: [full(6), new Response('ok')] });
    expect((await ask('a', 'b')).model.model).toBe('b');
    expect(asked).toEqual(['a', 'b', 'b']);
    expect(onWait).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(6000);
  });

  it('says it is busy when the wait is too long', async () => {
    provider({ a: [full(600)], b: [full()] });
    await expect(ask('a', 'b')).rejects.toMatchObject({ busy: true });
    expect(sleep).not.toHaveBeenCalled();
  });

  it('does not call a broken provider busy', async () => {
    provider({ a: [new Response('', { status: 401 })] });
    await expect(ask('a')).rejects.toMatchObject({ busy: false });
  });

  it('lists the chosen model first, and each model once', () => {
    const names = backupModels('groq-key', 'openai/gpt-oss-20b').map(
      (m) => m.model,
    );
    expect(names[0]).toBe('openai/gpt-oss-20b');
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBeGreaterThan(1);
  });
});
