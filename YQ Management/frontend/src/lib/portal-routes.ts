export function extractSubdomainFromPath(pathname?: string): string | null {
  if (!pathname) return null;
  if (pathname.startsWith('/t/')) {
    const parts = pathname.split('/');
    return parts[2] || null;
  }
  return null;
}

/**
 * Builds a customer-facing portal path that works identically across:
 * - Tenant subdomains (acme.qmova.com/booking)
 * - Verified white-label custom domains (book.acme.com/booking)
 * - Local/path fallback routes (/t/acme/booking)
 */
export function buildTenantPortalPath(
  targetPath: string,
  currentPathname?: string,
  subdomain?: string,
): string {
  const normalizedTarget = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  const pathSub = extractSubdomainFromPath(
    currentPathname ?? (typeof window !== 'undefined' ? window.location.pathname : undefined),
  );
  const resolvedSub = pathSub || (currentPathname?.startsWith('/t/') ? subdomain : undefined);
  if (resolvedSub) {
    return `/t/${resolvedSub}${normalizedTarget}`;
  }
  return normalizedTarget;
}


/** Request header the middleware sets when a customer page was reached via `/t/<sub>/...`. */
export const PORTAL_BASE_HEADER = 'x-qmova-portal-base';

/**
 * Copy of `incoming` for a rewritten request. Any client-supplied portal base
 * is dropped, so only the middleware can set it; `base` is added when given.
 */
export function withPortalBaseHeader(incoming: Headers, base?: string): Headers {
  const headers = new Headers(incoming);
  headers.delete(PORTAL_BASE_HEADER);
  if (base) headers.set(PORTAL_BASE_HEADER, base);
  return headers;
}

/**
 * Portal base path (`/t/<sub>` or '') read from request headers on the server.
 * Anything not shaped like `/t/<slug>` is ignored.
 */
export function portalBaseFromHeaders(
  headers: Record<string, string | string[] | undefined>,
): string {
  const raw = headers[PORTAL_BASE_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && /^\/t\/[a-z0-9-]{1,63}$/i.test(value) ? value : '';
}
