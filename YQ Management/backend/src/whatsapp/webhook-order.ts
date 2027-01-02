interface Notice {
  provider?: string;
  instanceName?: string;
  body?: unknown;
}

const at = (value: unknown, ...path: (string | number)[]): unknown =>
  path.reduce<unknown>(
    (v, key) =>
      typeof v === 'object' && v !== null
        ? (v as Record<string | number, unknown>)[key]
        : undefined,
    value,
  );

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** The chat a notice belongs to; all others of one number share a turn. */
export function chatOf({ provider, instanceName, body }: Notice): string {
  if (provider === 'META_CLOUD') {
    const value = at(body, 'entry', 0, 'changes', 0, 'value');
    const number = text(at(value, 'metadata', 'phone_number_id'));
    const person =
      text(at(value, 'messages', 0, 'from')) ||
      text(at(value, 'statuses', 0, 'recipient_id'));
    return `meta:${number}:${person}`;
  }
  const data = at(body, 'data');
  const person =
    text(at(data, 'key', 'remoteJid')) ||
    text(at(data, 0, 'key', 'remoteJid')) ||
    text(at(data, 'remoteJid'));
  return `${instanceName ?? ''}:${person}`;
}

/** Runs the work of one key one after the other, in the order it came. */
export class InOrder {
  private readonly last = new Map<string, Promise<unknown>>();

  run<T>(key: string, work: () => Promise<T>): Promise<T> {
    const before = this.last.get(key) ?? Promise.resolve();
    const mine = before.then(work, work);
    const done = mine
      .catch(() => undefined)
      .then(() => {
        if (this.last.get(key) === done) this.last.delete(key);
      });
    this.last.set(key, done);
    return mine;
  }
}
