import type { NextApiRequest, NextApiResponse } from 'next';
import { getBackendUrl } from '@/lib/api';

/**
 * Handles `/.well-known/portal-verify` (rewritten via middleware) so our backend
 * can confirm live HTTP/HTTPS routing & cryptographic domain ownership cleanly.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const rawHost =
    (req.query.host as string) ||
    (req.headers['x-forwarded-host'] as string) ||
    req.headers.host ||
    '';
  const cleanHost = rawHost.split(',')[0].split(':')[0].trim().toLowerCase();

  if (!cleanHost) {
    return res.status(400).json({ ok: false, error: 'Missing host' });
  }

  try {
    const backendUrl = getBackendUrl();
    const challengeRes = await fetch(
      `${backendUrl}/tenant/public/domain-challenge?host=${encodeURIComponent(cleanHost)}`,
      { headers: { Accept: 'application/json' } },
    );

    if (!challengeRes.ok) {
      return res.status(404).json({ ok: false });
    }

    const payload = await challengeRes.json();
    if (!payload?.ok || !payload?.token) {
      return res.status(404).json({ ok: false });
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ ok: true, token: payload.token, host: cleanHost });
  } catch {
    return res.status(503).json({ ok: false });
  }
}

