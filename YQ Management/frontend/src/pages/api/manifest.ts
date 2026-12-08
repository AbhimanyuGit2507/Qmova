import type { NextApiRequest, NextApiResponse } from 'next';
import { getBackendUrl } from '../../lib/api';

export default async function handler(req: NextApiRequest, reqRes: NextApiResponse) {
  const { subdomain } = req.query;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';

  // Determine subdomain from query or host header (e.g. macheni.qmova.yqbuddy.com)
  let resolvedSubdomain = (subdomain as string) || '';
  if (!resolvedSubdomain && host.includes('.')) {
    const cleanHost = host.split(':')[0];
    const parts = cleanHost.split('.');
    if (parts.length > 2 && parts[0] !== 'www' && parts[0] !== 'api' && parts[0] !== 'app') {
      resolvedSubdomain = parts[0];
    }
  }

  let brandName = 'Qmova Visit Management';
  let shortName = 'Qmova';
  let primaryColor = '#4f46e5';
  let backgroundColor = '#09090b';
  let pwaEnabled = true;

  if (resolvedSubdomain) {
    try {
      const backendUrl = getBackendUrl();
      const res = await fetch(`${backendUrl}/tenant/public/${encodeURIComponent(resolvedSubdomain)}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const tenant = await res.json();
        const customAppName =
          tenant?.customerExperience?.pwa?.appName ||
          tenant?.branding?.pwa?.appName;
        if (tenant?.customerExperience?.pwa?.enabled === false) {
          pwaEnabled = false;
        }
        const resolvedName = customAppName || tenant?.name;
        if (resolvedName) {
          brandName = resolvedName;
          shortName = resolvedName.slice(0, 15);
        }
        if (tenant?.branding?.primaryColor) {
          primaryColor = tenant.branding.primaryColor;
        }
        if (tenant?.branding?.secondaryColor) {
          backgroundColor = tenant.branding.secondaryColor;
        }
      }
    } catch {
      // Fall back to Qmova defaults
    }
  }

  const manifest = {
    name: brandName,
    short_name: shortName,
    description: `${brandName} — Online booking, live queue tracking, and check-in.`,
    start_url: resolvedSubdomain ? '/booking' : '/dashboard',
    scope: '/',
    display: pwaEnabled ? 'standalone' : 'browser',
    orientation: 'portrait',
    background_color: backgroundColor,
    theme_color: primaryColor,
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
  };

  reqRes.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  reqRes.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
  return reqRes.status(200).json(manifest);
}
