import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, reqRes: NextApiResponse) {
  const { subdomain } = req.query;
  const host = req.headers.host || '';

  // Determine subdomain from query or host header (e.g. macheni.qmova.yqbuddy.com)
  let resolvedSubdomain = (subdomain as string) || '';
  if (!resolvedSubdomain && host.includes('.')) {
    const parts = host.split('.');
    if (parts.length > 2 && parts[0] !== 'www' && parts[0] !== 'api') {
      resolvedSubdomain = parts[0];
    }
  }

  let brandName = 'Qmova Visit Management';
  let shortName = 'Qmova';
  let primaryColor = '#4f46e5';
  let backgroundColor = '#09090b';

  // If a specific tenant subdomain is present, attempt to fetch tenant branding
  if (resolvedSubdomain) {
    try {
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000';
      const res = await fetch(`${backendUrl}/tenant/public/${resolvedSubdomain}`);
      if (res.ok) {
        const tenant = await res.json();
        if (tenant?.name) {
          brandName = tenant.name;
          shortName = tenant.name.slice(0, 15);
        }
        if (tenant?.branding?.primaryColor) {
          primaryColor = tenant.branding.primaryColor;
        }
        if (tenant?.branding?.secondaryColor) {
          backgroundColor = tenant.branding.secondaryColor;
        }
      }
    } catch {
      // Fall back to defaults
    }
  }

  const manifest = {
    name: brandName,
    short_name: shortName,
    description: `${brandName} Live Queue, Appointments & Multi-Step Customer Tracker.`,
    start_url: resolvedSubdomain ? `/_tenant/${resolvedSubdomain}/booking` : '/dashboard',
    display: 'standalone',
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
  reqRes.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  return reqRes.status(200).json(manifest);
}

