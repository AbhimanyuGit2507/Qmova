import type { Request } from 'express';
import * as jwt from 'jsonwebtoken';

/**
 * Who a request counts against for rate limits. Everyone in a clinic, its
 * screens and the patients on its Wi-Fi share one internet address, and so do
 * most phones on a mobile network, so signed-in people get a count of their
 * own. The token is checked: a made-up one counts against the address, where
 * reading a ticket is generous and changing something is not.
 */
export function callerOf(req: Request): { id: string; perMinute: number } {
  const token: unknown =
    req.cookies?.token ??
    /^Bearer (.+)$/i.exec(req.headers.authorization ?? '')?.[1];
  const secret = process.env.JWT_SECRET;
  if (typeof token === 'string' && secret) {
    try {
      const { sub, staffId } = jwt.verify(token, secret) as jwt.JwtPayload;
      const person: unknown = sub ?? staffId;
      if (typeof person === 'string')
        return { id: `person:${person}`, perMinute: 600 };
    } catch {
      // Expired or not ours.
    }
  }
  return {
    id: req.ip ?? 'unknown',
    perMinute: req.method === 'GET' ? 600 : 100,
  };
}
