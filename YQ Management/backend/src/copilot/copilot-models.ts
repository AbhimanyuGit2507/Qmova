/** A model behind an OpenAI-style chat address. */
export interface ChatModel {
  endpoint: string;
  apiKey: string;
  model: string;
}

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
/** Groq counts the words a minute for each model apart, so another one often
 *  still has room when the first is full. All of these can use tools. */
const GROQ_BACKUPS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const TIMEOUT_MS = 25_000;
const MAX_WAIT_SECS = 20;

export function backupModels(apiKey: string, first: string): ChatModel[] {
  return [...new Set([first, ...GROQ_BACKUPS])].map((model) => ({
    endpoint: GROQ_URL,
    apiKey,
    model,
  }));
}

/** Google's models behind the same kind of address. */
export const geminiModel = (apiKey: string, model: string): ChatModel => ({
  endpoint:
    'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  apiKey,
  model,
});

export class NoModelAnswered extends Error {
  constructor(
    /** Over the limit, so trying again later helps. */
    readonly busy: boolean,
    reasons: string[],
  ) {
    super(`No model answered: ${reasons.join(', ')}`);
  }
}

/**
 * Asks the models in turn until one answers. When all are over their limit it
 * waits once, for the one that is free first, if that is soon.
 */
export async function askModels(
  models: ChatModel[],
  /** What is asked, or how to ask each model when they need it differently. */
  body: object | ((model: ChatModel) => object),
  opts: {
    onWait?: () => void;
    /** How long one model gets. */
    timeoutMs?: number;
    sleep?: (ms: number) => Promise<unknown>;
  } = {},
): Promise<{ res: Response; model: ChatModel }> {
  const sleep =
    opts.sleep ?? ((ms: number) => new Promise((done) => setTimeout(done, ms)));
  const reasons: string[] = [];
  let busy = false;
  let soonest: { model: ChatModel; secs: number } | null = null;

  const ask = async (model: ChatModel): Promise<Response | null> => {
    try {
      const res = await fetch(model.endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_MS),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${model.apiKey}`,
        },
        body: JSON.stringify({
          ...(typeof body === 'function' ? body(model) : body),
          model: model.model,
        }),
      });
      if (res.ok && res.body) return res;
      reasons.push(`${model.model} HTTP ${res.status}`);
      if (res.status === 429) {
        busy = true;
        const secs = Number(res.headers.get('retry-after'));
        if (secs > 0 && (!soonest || secs < soonest.secs)) {
          soonest = { model, secs };
        }
      }
    } catch (err) {
      reasons.push(`${model.model} ${(err as Error).message}`);
    }
    return null;
  };

  for (const model of models) {
    const res = await ask(model);
    if (res) return { res, model };
  }
  const next = soonest as { model: ChatModel; secs: number } | null;
  if (next && next.secs <= MAX_WAIT_SECS) {
    opts.onWait?.();
    await sleep(next.secs * 1000);
    const res = await ask(next.model);
    if (res) return { res, model: next.model };
  }
  throw new NoModelAnswered(busy, reasons);
}
