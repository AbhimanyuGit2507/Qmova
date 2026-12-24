/**
 * The audit log records what changed, not what the data was. Anything that
 * looks like a credential, a one-time code, a payment detail or clinical
 * content is replaced before the entry is stored, however deep it sits.
 */
const SENSITIVE_KEY =
  /pass(word|code)?|secret|token|api[-_]?key|authorization|cookie|otp|cvv|card|\bpin\b|private|credential|symptoms|diagnosis|vitals|medication|prescription|formdata|formresponses|subjective|objective|assessment|allerg|chronic|surger|familyhistory|^plan$|^notes?$/i;

const REDACTED = '[REDACTED]';
const MAX_DEPTH = 6;
const MAX_KEYS = 60;
const MAX_ARRAY = 20;
const MAX_STRING = 500;
// What is left after redaction is still capped, so one large response cannot
// bloat the table.
const MAX_BYTES = 8 * 1024;

function walk(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.length > MAX_STRING
      ? `${value.slice(0, MAX_STRING)}…[+${value.length - MAX_STRING} chars]`
      : value;
  }
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DEPTH) return '[nested]';

  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ARRAY).map((v) => walk(v, depth + 1));
    if (value.length > MAX_ARRAY)
      items.push(`[+${value.length - MAX_ARRAY} more]`);
    return items;
  }

  const out: Record<string, unknown> = {};
  let count = 0;
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (count++ >= MAX_KEYS) {
      out['…'] = 'more keys omitted';
      break;
    }
    out[key] = SENSITIVE_KEY.test(key) ? REDACTED : walk(v, depth + 1);
  }
  return out;
}

export function redactForAudit(value: unknown): unknown {
  const cleaned = walk(value, 0);
  const size = Buffer.byteLength(JSON.stringify(cleaned) ?? '');
  return size > MAX_BYTES ? { truncated: true, bytes: size } : cleaned;
}
