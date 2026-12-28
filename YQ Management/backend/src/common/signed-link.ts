import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Links in emails that work without signing in, such as "stop these emails".
 * `purpose` is part of the signature, so a link made for one thing never
 * opens another. They do not run out: an old email must still let people stop.
 */
const mark = (purpose: string, body: string) =>
  createHmac('sha256', process.env.JWT_SECRET || 'yq-queue-super-secret-key')
    .update(`link:${purpose}:${body}`)
    .digest('base64url');

export function signLink(purpose: string, parts: string[]): string {
  const body = Buffer.from(JSON.stringify(parts)).toString('base64url');
  return `${body}.${mark(purpose, body)}`;
}

/** The parts, or null when the link was not made by us for this purpose. */
export function readLink(purpose: string, token: unknown): string[] | null {
  if (typeof token !== 'string' || token.length > 2000) return null;
  const [body, given, more] = token.split('.');
  if (!body || !given || more !== undefined) return null;
  const a = Buffer.from(mark(purpose, body));
  const b = Buffer.from(given);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parts: unknown = JSON.parse(
      Buffer.from(body, 'base64url').toString(),
    );
    return Array.isArray(parts) && parts.every((p) => typeof p === 'string')
      ? parts
      : null;
  } catch {
    return null;
  }
}
