import type { NextApiRequest, NextApiResponse } from 'next';
import { getBackendUrl } from '../../lib/api';

export default async function handler(req: NextApiRequest, reqRes: NextApiResponse) {
  const { subdomain, host: queryHost } = req.query;
  const rawHost =
    (typeof queryHost === 'string' && queryHost) ||
    (req.headers['x-forwarded-host'] as string) ||
    req.headers.host ||
    '';
  const cleanHost = rawHost.split(',')[0].split(':')[0].trim().toLowerCase();

  let tenant: AnyFixMe = null;
  const backendUrl = getBackendUrl();

  // 1. Try custom portal host lookup when host doesn't belong to platform domain
  if (
    cleanHost &&
    !cleanHost.includes('localhost') &&
    !cleanHost.includes('127.0.0.1') &&
    !cleanHost.endsWith('qmova.yqbuddy.com') &&
    !cleanHost.endsWith('qmova.com') &&
    !cleanHost.endsWith('qmova.app')
  ) {
    try {
      const hostRes = await fetch(
        `${backendUrl}/tenant/public/by-host?host=${encodeURIComponent(cleanHost)}`,
        { headers: { Accept: 'application/json' } },
      );
      if (hostRes.ok) {
        tenant = await hostRes.json();
      }
    } catch {
      // fall through
    }
  }

  // 2. Fall back to subdomain query or platform subdomain prefix
  if (!tenant) {
    let resolvedSubdomain = typeof subdomain === 'string' ? subdomain : '';
    if (!resolvedSubdomain && cleanHost.includes('.')) {
      const parts = cleanHost.split('.');
      if (
        parts.length > 2 &&
        parts[0] !== 'www' &&
        parts[0] !== 'api' &&
        parts[0] !== 'app'
      ) {
        resolvedSubdomain = parts[0];
      }
    }

    if (resolvedSubdomain) {
      try {
        const res = await fetch(
          `${backendUrl}/tenant/public/${encodeURIComponent(resolvedSubdomain)}`,
          { headers: { Accept: 'application/json' } },
        );
        if (res.ok) {
          tenant = await res.json();
        }
      } catch {
        // fall through
      }
    }
  }

  const isWhiteLabel = Boolean(
    tenant?.planFeatures?.customBranding === true &&
      (tenant?.planFeatures?.whiteLabeling ||
        tenant?.customPortalDomainVerified ||
        tenant?.customerExperience?.portal?.whiteLabelEnabled),
  );
  let brandName = isWhiteLabel ? 'Booking Portal' : 'Qmova Visit Management';
  let shortName = isWhiteLabel ? 'Book' : 'Qmova';
  let primaryColor = '#1571FF';
  let backgroundColor = '#09090B';
  let pwaEnabled = true;

  if (tenant) {
    const customAppName =
      tenant?.customerExperience?.pwa?.appName ||
      tenant?.branding?.pwa?.appName;
    const customShortName = tenant?.customerExperience?.pwa?.shortName;
    if (tenant?.customerExperience?.pwa?.enabled === false) {
      pwaEnabled = false;
    }
    const resolvedName = customAppName || tenant?.name;
    if (resolvedName) {
      brandName = resolvedName;
      shortName = (customShortName || resolvedName).slice(0, 15);
    } else if (customShortName) {
      shortName = customShortName.slice(0, 15);
    }
    if (tenant?.branding?.primaryColor) {
      primaryColor = tenant.branding.primaryColor;
    }
    if (tenant?.branding?.secondaryColor) {
      backgroundColor = tenant.branding.secondaryColor;
    }
  }

  const tenantLogo =
    isWhiteLabel && typeof tenant?.branding?.logoUrl === 'string' && /^https?:\/\//i.test(tenant.branding.logoUrl)
      ? tenant.branding.logoUrl
      : null;

  const manifest = {
    name: brandName,
    short_name: shortName,
    description: `${brandName} — Online booking, live queue tracking, and check-in.`,
    start_url: tenant ? '/booking' : '/dashboard',
    scope: '/',
    display: pwaEnabled ? 'standalone' : 'browser',
    orientation: 'portrait',
    background_color: backgroundColor,
    theme_color: primaryColor,
    icons: tenantLogo
      ? [
          { src: tenantLogo, sizes: '192x192', purpose: 'any' },
          { src: tenantLogo, sizes: '512x512', purpose: 'any' },
        ]
      : [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
  };

  reqRes.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  reqRes.setHeader('Vary', 'Host');
  reqRes.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
  return reqRes.status(200).json(manifest);
}
