/**
 * Which pages may act for a signed-in member of staff.
 *
 * Customers' pages can live on an address a business owns. Such a page may read
 * public booking information, but the staff sign-in cookie only counts for
 * pages on our own addresses: anyone can own a web address.
 */
const LOCAL = /^https?:\/\/([a-z0-9-]+\.)?(localhost|127\.0\.0\.1)(:\d+)?$/i;
const LOCAL_APP =
  /^https?:\/\/([a-z0-9-]+\.)?(localhost|127\.0\.0\.1):(3000|3001)$/i;

export function platformOrigins(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  return [
    env.FRONTEND_URL || 'https://qmova.yqbuddy.com',
    env.APP_URL,
    env.BACKEND_URL || 'https://api.qmova.yqbuddy.com',
    ...(env.EXTRA_ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()),
  ].filter((o): o is string => Boolean(o));
}

export function isPlatformOrigin(
  origin: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if ((env.NODE_ENV === 'production' ? LOCAL_APP : LOCAL).test(origin)) {
    return true;
  }
  let host: string;
  try {
    host = new URL(origin).hostname;
  } catch {
    return false; // "null": a sandboxed page or a file
  }
  return platformOrigins(env).some((allowed) => {
    if (allowed === origin) return true;
    try {
      const own = new URL(allowed).hostname;
      return own.includes('.') && host.endsWith(`.${own}`);
    } catch {
      return false;
    }
  });
}

/** Browsers name the page a request comes from; apps and servers do not. */
export const mayUseSession = (origin: string | undefined): boolean =>
  !origin || isPlatformOrigin(origin);
