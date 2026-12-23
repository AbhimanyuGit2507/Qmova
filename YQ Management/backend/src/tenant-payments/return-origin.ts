import { publicSiteUrl } from '../config/public-identity';

interface PortalDomain {
  customPortalDomain: string | null;
  customPortalDomainStatus: string;
}

/**
 * Where a customer goes back to after paying. The page asks for its own
 * address, but the request can be forged, so only Qmova's own hosts and this
 * workspace's verified domain are accepted. Anything else gets our main site.
 */
export function safeReturnOrigin(
  requested: string | undefined,
  tenant: PortalDomain | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const site = publicSiteUrl();
  if (typeof requested !== 'string' || !requested) return site;
  let url: URL;
  try {
    url = new URL(requested);
  } catch {
    return site;
  }
  if (url.username || url.password) return site;

  const own = new URL(site);
  if (url.origin === own.origin) return url.origin;
  if (url.protocol !== 'https:' || url.port) return site;

  const host = url.hostname.toLowerCase();
  if (host === own.hostname) return url.origin;
  const base = (env.DOMAIN_BASE ?? '').trim().toLowerCase();
  if (base && (host === base || host.endsWith(`.${base}`))) return url.origin;
  if (
    tenant?.customPortalDomainStatus === 'VERIFIED' &&
    tenant.customPortalDomain?.toLowerCase() === host
  ) {
    return url.origin;
  }
  return site;
}
