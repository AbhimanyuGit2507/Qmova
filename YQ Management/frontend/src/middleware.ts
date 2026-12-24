import { withPortalBaseHeader } from './lib/portal-routes';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const SUPER_ADMIN_EMAIL = process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL || '';

const SYSTEM_SUBDOMAINS = new Set([
  'www',
  'api',
  'evo',
  'superadmin',
  'admin',
  'app',
]);

// Routes restricted strictly to the SaaS marketing site & merchant admin;
// never exposed when serving a tenant's pure white-label custom domain.
const WHITE_LABEL_BLOCKED_PREFIXES = [
  '/login',
  '/register',
  '/onboarding',
  '/dashboard',
  '/super-admin',
  '/features',
  '/pricing',
  '/about',
  '/contact',
  '/support',
  '/blog',
  '/changelog',
  '/docs',
  '/book-demo',
  '/demo',
  '/status',
  '/for',
  '/privacy',
  '/terms',
  '/security',
  '/trust',
  '/cookies',
  '/refund-policy',
  '/data-request',
];

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - manifest.json, robots.txt, sitemap.xml, sw.js, worker-*, swe-worker-*, workbox-* (PWA & SEO files)
     * - images, svg, icons (public files)
     * - all .png, .jpg, .jpeg, .svg files
     */
    '/((?!api|_next/static|_next/image|favicon.ico|manifest.json|robots\\.txt|sitemap\\.xml|sw\\.js|custom-sw\\.js|(?:swe-)?worker-.*|workbox-.*|images|svg|icons|audio|.*\\.(?:png|jpg|jpeg|svg|gif|webp|mp3|mp4|webm)$).*)',
  ],
};

function getBackendInternalOrPublicUrl() {
  return (
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    (process.env.NEXT_PUBLIC_DOMAIN_BASE
      ? 'https://api.' + process.env.NEXT_PUBLIC_DOMAIN_BASE
      : 'https://api.qmova.yqbuddy.com')
  );
}

export async function middleware(req: NextRequest) {
  const url = req.nextUrl.clone();
  // Rewritten requests carry a cleaned header set: a client can never forge
  // the portal base, and `/t/<sub>` visits tell the page where they live.
  const rewrite = (to: URL, portalBase?: string) =>
    NextResponse.rewrite(to, {
      request: { headers: withPortalBaseHeader(req.headers, portalBase) },
    });

  // Direct domain-ownership HTTP challenge (used for 1-record DNS verification)
  if (url.pathname === '/.well-known/portal-verify') {
    url.pathname = '/api/well-known/portal-verify';
    return rewrite(url);
  }

  // Get raw hostname from proxy header or host header
  const rawHost =
    req.headers.get('x-forwarded-host') ||
    req.headers.get('host') ||
    req.nextUrl.host ||
    '';
  const hostname = rawHost.split(',')[0].split(':')[0].trim().toLowerCase();
  const isLocal =
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '127.0.0.1';
  const isVercelPreview = hostname.endsWith('.vercel.app');

  // Check known platform base domains
  const baseCandidates: string[] = [];

  const envAppUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  if (envAppUrl) {
    try {
      baseCandidates.push(new URL(envAppUrl).hostname.toLowerCase());
    } catch {}
  }
  const envDomainBase = process.env.NEXT_PUBLIC_DOMAIN_BASE || process.env.DOMAIN_BASE;
  if (envDomainBase) {
    baseCandidates.push(
      envDomainBase.replace(/^https?:\/\//, '').split('/')[0].split(':')[0].toLowerCase(),
    );
  }

  baseCandidates.push('qmova.yqbuddy.com');
  baseCandidates.push('qmova.com');
  baseCandidates.push('qmova.app');

  const uniqueBases = Array.from(new Set(baseCandidates.filter(Boolean)));

  let subdomain = '';
  let isCustomDomain = false;
  let matchesKnownPlatformHost = false;

  if (isLocal) {
    matchesKnownPlatformHost = true;
    const parts = hostname.split('.');
    if (parts.length > 1 && parts[0] !== 'localhost' && parts[0] !== '127') {
      subdomain = parts[0];
    }
  } else {
    const isRootDomain = uniqueBases.some((base) => hostname === base);
    if (isRootDomain) {
      matchesKnownPlatformHost = true;
    } else {
      for (const base of uniqueBases) {
        if (hostname.endsWith(`.${base}`)) {
          matchesKnownPlatformHost = true;
          subdomain = hostname.slice(0, hostname.length - base.length - 1);
          break;
        }
      }
    }

    // If hostname is NOT under any known platform domain (or preview host), resolve as tenant Custom Portal Domain
    if (!matchesKnownPlatformHost && !isVercelPreview && hostname) {
      const backendUrl = getBackendInternalOrPublicUrl();
      try {
        const res = await fetch(
          `${backendUrl}/tenant/public/by-host?host=${encodeURIComponent(hostname)}`,
          {
            method: 'GET',
            headers: { Accept: 'application/json' },
            next: { revalidate: 30 },
          },
        );
        if (res.ok) {
          const data = (await res.json()) as { subdomain?: string };
          if (data?.subdomain) {
            subdomain = data.subdomain;
            isCustomDomain = true;
          }
        }
      } catch {
        // Fallback silently; don't crash edge middleware if backend temporarily unavailable
      }
    }
  }

  const isSuperAdminSubdomain =
    !isCustomDomain && (subdomain === 'superadmin' || subdomain === 'admin');
  const isTenantSubdomain = Boolean(
    subdomain && (isCustomDomain || !SYSTEM_SUBDOMAINS.has(subdomain)),
  );

  // Handle Next.js internal data fetching requests (_next/data)
  if (url.pathname.startsWith('/_next/data/')) {
    const parts = url.pathname.split('/');
    if (parts.length >= 4) {
      const buildId = parts[3];
      const dataSubPath = parts.slice(4).join('/');

      if (dataSubPath.startsWith('t/')) {
        const tParts = dataSubPath.split('/');
        if (tParts.length >= 3) {
          const pathSub = tParts[1];
          const rest = tParts.slice(2).join('/');
          url.pathname = `/_next/data/${buildId}/_tenant/${pathSub}/${rest}`;
          return rewrite(url);
        }
      } else if (
        isTenantSubdomain &&
        !dataSubPath.startsWith('_tenant') &&
        !dataSubPath.startsWith('dashboard') &&
        !dataSubPath.startsWith('super-admin')
      ) {
        url.pathname = `/_next/data/${buildId}/_tenant/${subdomain}/${dataSubPath}`;
        return rewrite(url);
      }
    }
  }

  // Extract path-based subdomain (/t/[subdomain]/...)
  if (url.pathname.startsWith('/t/')) {
    const parts = url.pathname.split('/');
    if (parts.length >= 3) {
      const pathSubdomain = parts[2];
      const restOfPath = parts.slice(3).join('/');
      url.pathname = `/_tenant/${pathSubdomain}/${restOfPath}`;
      return rewrite(url, `/t/${pathSubdomain}`);
    }
  }

  // Pure white-label guard on custom domains: isolate away SaaS marketing & admin pages
  if (isCustomDomain) {
    const isBlockedOnCustomDomain = WHITE_LABEL_BLOCKED_PREFIXES.some(
      (p) => url.pathname === p || url.pathname.startsWith(`${p}/`),
    );
    if (isBlockedOnCustomDomain) {
      return NextResponse.redirect(new URL('/booking', req.url));
    }

    // Root of a white-label booking domain opens the global booking page directly
    if (url.pathname === '/') {
      url.pathname = `/_tenant/${subdomain}/booking`;
      return rewrite(url);
    }
  }

  // Convenience & legacy redirects for consolidated Super Admin routes
  const legacySuperAdminSegmentMap: Record<string, string> = {
    users: '/super-admin/tenants?view=users',
    plans: '/super-admin/pricing',
    blogs: '/super-admin/growth?tab=blogs',
    marketing: '/super-admin/growth?tab=marketing',
    inquiries: '/super-admin/growth?tab=inquiries',
    communication: '/super-admin/system?tab=diagnostics',
    'system-control': '/super-admin/system?tab=controls',
    'system-logs': '/super-admin/system?tab=logs',
    integrations: '/super-admin/system?tab=controls',
    copilot: '/super-admin/system?tab=copilot',
  };

  if (url.pathname.startsWith('/super-admin/')) {
    const subSeg = url.pathname.replace('/super-admin/', '').split('/').filter(Boolean)[0];
    if (subSeg && legacySuperAdminSegmentMap[subSeg]) {
      return NextResponse.redirect(new URL(legacySuperAdminSegmentMap[subSeg], req.url));
    }
  }

  if (isSuperAdminSubdomain) {
    const firstSegment = url.pathname.split('/').filter(Boolean)[0];
    if (
      firstSegment === 'tenants' ||
      firstSegment === 'analytics' ||
      firstSegment === 'pricing' ||
      firstSegment === 'growth' ||
      firstSegment === 'system'
    ) {
      url.pathname = `/super-admin${url.pathname}`;
      return NextResponse.redirect(url);
    }
    if (firstSegment && legacySuperAdminSegmentMap[firstSegment]) {
      return NextResponse.redirect(new URL(legacySuperAdminSegmentMap[firstSegment], req.url));
    }
  }

  // Redirect booking links with a tenant slug on non-tenant domains (e.g. apex domain)
  if (!isTenantSubdomain && url.pathname.startsWith('/booking/')) {
    const bookingParts = url.pathname.split('/').filter(Boolean);
    if (bookingParts.length >= 2) {
      const candidateTenant = bookingParts[1];
      const restPath = bookingParts.slice(2).join('/');
      const targetPath = restPath ? `/booking/${restPath}` : '/booking';
      const backendUrl = getBackendInternalOrPublicUrl();

      try {
        const tenantCheckRes = await fetch(`${backendUrl}/tenant/public/${candidateTenant}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          next: { revalidate: 300 },
        });

        if (!tenantCheckRes.ok) {
          return NextResponse.redirect(new URL('/', req.url));
        }
      } catch {
        return NextResponse.redirect(new URL('/', req.url));
      }

      if (isLocal) {
        const port = req.nextUrl.port ? `:${req.nextUrl.port}` : '';
        const redirectUrl = new URL(
          `${req.nextUrl.protocol}//${candidateTenant}.localhost${port}${targetPath}`,
        );
        url.searchParams.forEach((v, k) => redirectUrl.searchParams.set(k, v));
        return NextResponse.redirect(redirectUrl);
      } else {
        const baseDomain = uniqueBases[0] || 'qmova.yqbuddy.com';
        const redirectUrl = new URL(`https://${candidateTenant}.${baseDomain}${targetPath}`);
        url.searchParams.forEach((v, k) => redirectUrl.searchParams.set(k, v));
        return NextResponse.redirect(redirectUrl);
      }
    }
  }

  // If someone visits /booking on non-tenant domain without a tenant slug, redirect to marketing home
  if (!isTenantSubdomain && (url.pathname === '/booking' || url.pathname === '/booking/')) {
    return NextResponse.redirect(new URL('/', req.url));
  }

  // Global paths that should never be rewritten to a tenant folder
  const globalPaths = [
    '/login',
    '/register',
    '/onboarding',
    '/dashboard',
    '/super-admin',
    '/features',
    '/pricing',
    '/about',
    '/contact',
    '/support',
    '/blog',
    '/changelog',
    '/docs',
    '/book-demo',
  '/demo',
  '/status',
    '/privacy',
    '/terms',
    '/security',
    '/trust',
    '/cookies',
    '/refund-policy',
    '/data-request',
    '/for',
    '/404',
    '/customer',
    '/public',
    '/form',
    '/kiosk',
    '/staff-desk',
    '/join',
  ];
  const isGlobalPath = globalPaths.some(
    (p) => url.pathname === p || url.pathname.startsWith(`${p}/`),
  );

  // Rewrite to the _tenant dynamic route for tenant subdomains and custom domains
  if (isTenantSubdomain && !url.pathname.startsWith('/_tenant')) {
    if (url.pathname === '/') {
      url.pathname = `/_tenant/${subdomain}`;
      return rewrite(url);
    }

    if (!isGlobalPath) {
      url.pathname = `/_tenant/${subdomain}${url.pathname}`;
      return rewrite(url);
    }
  }

  // Extract token: always prioritize fresh SSO/login tokens in URL parameters over existing browser cookies
  const ssoToken = req.nextUrl.searchParams.get('token');
  const token =
    ssoToken || req.cookies.get('access_token')?.value || req.cookies.get('token')?.value;

  const response = NextResponse.next({
    request: { headers: withPortalBaseHeader(req.headers) },
  });
  if (ssoToken) {
    response.cookies.set('token', ssoToken, {
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
      sameSite: 'lax',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
    });
  }

  // Authenticate dashboard and super-admin routes
  if (
    req.nextUrl.pathname.startsWith('/dashboard') ||
    req.nextUrl.pathname.startsWith('/super-admin')
  ) {
    if (!token) {
      const redirectRes = NextResponse.redirect(new URL('/login', req.url));
      redirectRes.cookies.delete('token');
      redirectRes.cookies.delete('access_token');
      return redirectRes;
    }
  }

  // Verify super-admin permissions
  if (req.nextUrl.pathname.startsWith('/super-admin')) {
    try {
      const backendUrl = getBackendInternalOrPublicUrl();
      const res = await fetch(`${backendUrl}/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
          cookie: `token=${token}`,
        },
      });

      if (res.ok) {
        const data = await res.json();
        const isSuper =
          data.role === 'SUPER_ADMIN' ||
          (SUPER_ADMIN_EMAIL &&
            data.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase());
        if (!isSuper) {
          return NextResponse.redirect(new URL('/dashboard', req.url));
        }
        return response;
      } else {
        const redirectRes = NextResponse.redirect(new URL('/login', req.url));
        redirectRes.cookies.delete('token');
        redirectRes.cookies.delete('access_token');
        return redirectRes;
      }
    } catch {
      console.error('Middleware: Unable to verify auth with backend');
      const redirectRes = NextResponse.redirect(new URL('/login', req.url));
      redirectRes.cookies.delete('token');
      redirectRes.cookies.delete('access_token');
      return redirectRes;
    }
  }

  return response;
}
