import { open } from 'fs/promises';
import { maskText } from './mask-text';

const LEVELS = { debug: 20, info: 30, warn: 40, error: 50 } as const;
export type LogLevel = keyof typeof LEVELS;
export const LOG_LEVELS = Object.keys(LEVELS) as LogLevel[];

export interface LogFilter {
  /** This level and worse. Default "warn". */
  level?: LogLevel;
  since?: Date;
  /** Part of the name of the class that logged. */
  context?: string;
  contains?: string;
  limit?: number;
}

export interface LogLine {
  time: string;
  level: string;
  context: string;
  message: string;
  stack?: string;
}

interface RawLine {
  level?: number;
  time?: number;
  context?: unknown;
  msg?: unknown;
  err?: { stack?: unknown };
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const has = (value: string, part?: string) =>
  !part || value.toLowerCase().includes(part.toLowerCase());

/**
 * The newest matching lines of a JSON log file, oldest first. Only the fields
 * of LogLine are copied (never request or message data), and they are masked
 * before filtering, so a search cannot be used to guess what was hidden.
 */
export async function readLog(
  path: string,
  filter: LogFilter,
  maxBytes = 5 * 1024 * 1024,
): Promise<{ lines: LogLine[]; complete: boolean }> {
  const { raw, complete } = await readEnd(path, maxBytes);
  const minLevel = LEVELS[filter.level ?? 'warn'];
  const since = filter.since?.getTime() ?? 0;
  const lines: LogLine[] = [];
  for (const row of raw.split('\n').reverse()) {
    if (lines.length >= (filter.limit ?? 100)) break;
    const entry = parse(row);
    if (!entry || typeof entry.time !== 'number') continue;
    if ((entry.level ?? 0) < minLevel || entry.time < since) continue;
    const context = maskText(text(entry.context));
    const message = maskText(text(entry.msg));
    const stack = maskText(text(entry.err?.stack));
    if (!has(context, filter.context)) continue;
    if (!has(`${message}\n${stack}`, filter.contains)) continue;
    lines.push({
      time: new Date(entry.time).toISOString(),
      level:
        LOG_LEVELS.findLast((name) => LEVELS[name] <= (entry.level ?? 0)) ??
        'debug',
      context,
      message,
      ...(stack && { stack }),
    });
  }
  return { lines: lines.reverse(), complete };
}

function parse(row: string): RawLine | null {
  try {
    const value: unknown = JSON.parse(row);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null; // Cut off, or not a log line.
  }
}

/** The log can be large, so only its end is read. */
async function readEnd(path: string, maxBytes: number) {
  let file: Awaited<ReturnType<typeof open>>;
  try {
    file = await open(path, 'r');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    return { raw: '', complete: true };
  }
  try {
    const { size } = await file.stat();
    const length = Math.min(size, maxBytes);
    const { buffer, bytesRead } = await file.read(
      Buffer.alloc(length),
      0,
      length,
      size - length,
    );
    return {
      raw: buffer.toString('utf8', 0, bytesRead),
      complete: length === size,
    };
  } finally {
    await file.close();
  }
}
