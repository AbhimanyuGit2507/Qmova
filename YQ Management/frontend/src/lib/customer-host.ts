/** Whose web address a page is on: ours, or one a business owns. */

const hostOf = (value?: string): string => {
  const clean = (value || '').trim().toLowerCase();
  if (!clean) return '';
  try {
    return new URL(clean.includes('://') ? clean : `https://${clean}`).hostname;
  } catch {
    return '';
  }
};

/** Our own domains, the one of this installation first. */
export const PLATFORM_BASES: string[] = [
  ...new Set(
    [
      hostOf(process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL),
      hostOf(process.env.NEXT_PUBLIC_DOMAIN_BASE || process.env.DOMAIN_BASE),
      'qmova.yqbuddy.com',
      'qmova.com',
      'qmova.app',
    ].filter((base) => base && base !== 'localhost'),
  ),
];

/** Names in front of our domain that are not a business. */
export const SYSTEM_SUBDOMAINS = new Set(['www', 'api', 'evo', 'superadmin', 'admin', 'app']);

/** The host a visitor typed, from the headers our proxy sets. */
export function visitedHost(headers: { forwarded?: string | string[] | null; host?: string | null }): string {
  const forwarded = Array.isArray(headers.forwarded) ? headers.forwarded[0] : headers.forwarded;
  return (forwarded || headers.host || '').split(',')[0].split(':')[0].trim().toLowerCase();
}

export function isPlatformHost(host: string): boolean {
  return PLATFORM_BASES.some((base) => host === base || host.endsWith(`.${base}`));
}

/**
 * An address a business owns. Names without a dot, and numbers, are how our own
 * servers and developers' computers reach the app.
 */
export function isOwnAddress(host: string): boolean {
  return (
    host.includes('.') &&
    !/^[\d.]+$/.test(host) &&
    !host.endsWith('.localhost') &&
    !host.endsWith('.vercel.app') &&
    !isPlatformHost(host)
  );
}

/** Pages for customers of a business, on its own address or on its name in front of ours. */
export function isCustomerHost(host: string): boolean {
  if (isOwnAddress(host)) return true;
  const base = PLATFORM_BASES.find((b) => host.endsWith(`.${b}`));
  return Boolean(base) && !SYSTEM_SUBDOMAINS.has(host.slice(0, -base!.length - 1));
}
