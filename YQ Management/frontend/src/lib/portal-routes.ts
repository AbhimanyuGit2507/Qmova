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

