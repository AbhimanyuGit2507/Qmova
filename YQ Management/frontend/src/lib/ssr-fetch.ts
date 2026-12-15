import type { IncomingMessage } from 'http';
import { isIP } from 'net';
import { getBackendUrl } from './api';

const clean = (ip: string) => ip.trim().replace(/^::ffff:/i, '');

/**
 * The visitor's IP as seen by this server: the rightmost valid X-Forwarded-For
 * entry (the one our own proxy appended), else the socket address.
 */
export function clientIpFromRequest(req: IncomingMessage): string | null {
  const xff = req.headers['x-forwarded-for'];
  const raw = Array.isArray(xff) ? xff.join(',') : xff;
  if (raw) {
    const parts = raw.split(',').map(clean).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (isIP(parts[i])) return parts[i];
    }
  }
  const sock = req.socket?.remoteAddress;
  if (sock) {
    const ip = clean(sock);
    if (isIP(ip)) return ip;
  }
  return null;
}

/**
 * Server-side fetch to the backend that forwards the visitor's IP, so the
 * backend rate-limits each visitor instead of this one frontend container.
 */
export function ssrFetch(
  req: IncomingMessage,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const ip = clientIpFromRequest(req);
  if (ip) headers.set('X-Forwarded-For', ip);
  return fetch(`${getBackendUrl()}${path}`, { ...init, headers });
}
