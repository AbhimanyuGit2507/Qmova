/**
 * Customer-facing pages never have a signed-in dashboard user, so they must
 * not call authenticated endpoints (`/auth/me`, `/audit/log`): those only
 * produce 401 noise in the console and the logs.
 */
const PUBLIC_PREFIXES = [
  '/_tenant',
  '/t/',
  '/book',
  '/booking',
  '/customer',
  '/public',
  '/form',
  '/kiosk',
  '/tv',
  '/checkin',
  '/pay',
  '/news',
  '/seat',
  '/host',
  '/alerts',
];

export function isPublicCustomerPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return PUBLIC_PREFIXES.some(
    (p) => pathname === p.replace(/\/$/, '') || pathname.startsWith(p.endsWith('/') ? p : `${p}/`),
  );
}
