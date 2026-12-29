import { isOwnAddress, PLATFORM_BASES, SYSTEM_SUBDOMAINS, visitedHost } from './lib/customer-host';
import { withPortalBaseHeader } from './lib/portal-routes';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const SUPER_ADMIN_EMAIL = process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL || '';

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
  '/help',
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

interface Owner {
  subdomain?: string;
  /** The plan no longer includes the address: visitors go on to this one. */
  redirectTo?: string;
  /** False when nobody could tell us. */
  known: boolean;
}

async function whoOwns(host: string): Promise<Owner> {
  // A second try covers the moment one of our servers restarts.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(
        `${getBackendInternalOrPublicUrl()}/tenant/public/by-host?host=${encodeURIComponent(host)}`,
        { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000), next: { revalidate: 30 } },
      );
      if (res.status === 404) return { known: true };
      if (res.ok) return { ...((await res.json()) as Omit<Owner, 'known'>), known: true };
    } catch {
      // Try once more.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return { known: false };
}

/** Says why there is no booking page here, without anyone's logo on it. */
function plainPage(known: boolean) {
  const [title, text] = known
    ? ['This address is not in use yet', 'If it is yours, finish connecting it in your settings.']
    : ['This page is away for a moment', 'Please try again in a minute.'];
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;color:#1e293b;background:#f8fafc;text-align:center;padding:24px;box-sizing:border-box}h1{font-size:22px;margin:0 0 8px}p{margin:0;color:#475569}@media(prefers-color-scheme:dark){body{color:#f1f5f9;background:#0f172a}p{color:#cbd5e1}}</style></head><body><main><h1>${title}</h1><p>${text}</p></main></body></html>`,
    {
      status: known ? 404 : 503,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        ...(known ? {} : { 'retry-after': '60' }),
      },
    },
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

  const hostname = visitedHost({
    forwarded: req.headers.get('x-forwarded-host'),
    host: req.headers.get('host') || req.nextUrl.host,
  });
  const isLocal =
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '127.0.0.1';

  let subdomain = '';
  let isCustomDomain = false;

  if (isLocal) {
    const parts = hostname.split('.');
    if (parts.length > 1 && parts[0] !== 'localhost' && parts[0] !== '127') {
      subdomain = parts[0];
    }
  } else if (isOwnAddress(hostname)) {
    const owner = await whoOwns(hostname);
    if (owner.redirectTo) {
      return NextResponse.redirect(new URL(url.pathname + url.search, owner.redirectTo), 307);
    }
    // Never our own website: visitors would think the business sent them there.
    if (!owner.subdomain) return plainPage(owner.known);
    subdomain = owner.subdomain;
    isCustomDomain = true;
  } else {
    const base = PLATFORM_BASES.find((b) => hostname.endsWith(`.${b}`));
    if (base) subdomain = hostname.slice(0, -base.length - 1);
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
    marketing: '/super-admin/email',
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
        const baseDomain = PLATFORM_BASES[0];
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
    '/help',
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
    '/news',
    '/seat',
    '/host',
    '/alerts',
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

  // Only the cookie signs someone in: a token in a link could sign a person
  // in to somebody else's account.
  const token = req.cookies.get('access_token')?.value || req.cookies.get('token')?.value;

  const response = NextResponse.next({
    request: { headers: withPortalBaseHeader(req.headers) },
  });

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
