/**
 * Pure SSO policy helpers: email-domain allowlist, JIT provisioning decision
 * and the "enforced SSO" rule. No I/O, so they are easy to test and are safe
 * to import from the auth module without pulling in the OIDC/SAML libraries.
 */

/** Roles an IdP assertion can never mint, whatever the connection says. */
const NEVER_JIT_ROLES = ['OWNER', 'SUPER_ADMIN'];

/** Roles that keep password login when SSO is enforced (break-glass). */
export const SSO_BREAK_GLASS_ROLES = ['OWNER', 'SUPER_ADMIN'];

/**
 * Public mailbox providers. A tenant must not claim these as "its" domain:
 * anyone with a free mailbox would otherwise be treated as a member.
 */
export const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'ymail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'gmx.com',
  'zoho.com',
  'mail.com',
  'yandex.com',
]);

const DOMAIN_RE =
  /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function emailDomain(email: string): string | null {
  if (typeof email !== 'string') return null;
  const at = email.lastIndexOf('@');
  if (at <= 0 || at === email.length - 1) return null;
  return email
    .slice(at + 1)
    .trim()
    .toLowerCase();
}

export function normalizeEmail(email: string): string {
  return String(email ?? '')
    .trim()
    .toLowerCase();
}

/**
 * Lowercases, strips a leading "@", de-duplicates and validates a domain list.
 * Throws a plain Error with a user-safe message on the first bad entry.
 */
export function normalizeDomains(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  for (const raw of input) {
    const d = String(raw ?? '')
      .trim()
      .toLowerCase()
      .replace(/^@/, '');
    if (!d) continue;
    if (!DOMAIN_RE.test(d)) throw new Error(`"${raw}" is not a valid domain`);
    if (FREE_EMAIL_DOMAINS.has(d)) {
      throw new Error(`"${d}" is a public mailbox domain and cannot be used`);
    }
    if (!out.includes(d)) out.push(d);
  }
  return out;
}

/** An empty allowlist denies everyone (secure default). */
export function isEmailAllowed(
  email: string,
  allowedDomains: readonly string[] | null | undefined,
): boolean {
  const domain = emailDomain(email);
  if (!domain || !allowedDomains?.length) return false;
  return allowedDomains.some((d) => d.toLowerCase() === domain);
}

/** A connection can only provision roles below OWNER. */
export function sanitizeJitRole(role: string | null | undefined): string {
  const r = String(role ?? '').toUpperCase();
  if (NEVER_JIT_ROLES.includes(r)) return 'STAFF';
  return ['ADMIN', 'MANAGER', 'STAFF'].includes(r) ? r : 'STAFF';
}

export interface JitConnection {
  tenantId: string;
  jitProvisioning: boolean;
  jitDefaultRole: string;
  allowedDomains: readonly string[];
}

export interface JitUser {
  id: string;
  tenantId: string;
  role: string;
}

export type JitDecision =
  | { action: 'login'; userId: string }
  | { action: 'create'; role: string; email: string; name?: string }
  | {
      action: 'deny';
      reason:
        | 'DOMAIN_NOT_ALLOWED'
        | 'INVALID_EMAIL'
        | 'ACCOUNT_IN_OTHER_TENANT'
        | 'NOT_PROVISIONED';
    };

/**
 * Decides what to do with an authenticated IdP identity:
 *  - email outside the allowlist                  -> deny
 *  - existing user of this tenant                 -> login (role is untouched)
 *  - existing user of ANOTHER tenant              -> deny (never move accounts)
 *  - unknown email and JIT on                     -> create with the default role
 *  - unknown email and JIT off                    -> deny
 */
export function decideJit(
  conn: JitConnection,
  email: string,
  existing: JitUser | null | undefined,
  name?: string | null,
): JitDecision {
  const normalized = normalizeEmail(email);
  if (!emailDomain(normalized))
    return { action: 'deny', reason: 'INVALID_EMAIL' };
  if (!isEmailAllowed(normalized, conn.allowedDomains)) {
    return { action: 'deny', reason: 'DOMAIN_NOT_ALLOWED' };
  }
  if (existing) {
    if (existing.tenantId !== conn.tenantId) {
      return { action: 'deny', reason: 'ACCOUNT_IN_OTHER_TENANT' };
    }
    // The platform's own accounts are never opened by a company's sign-in.
    if (existing.role === 'SUPER_ADMIN') {
      return { action: 'deny', reason: 'NOT_PROVISIONED' };
    }
    return { action: 'login', userId: existing.id };
  }
  if (!conn.jitProvisioning)
    return { action: 'deny', reason: 'NOT_PROVISIONED' };
  return {
    action: 'create',
    role: sanitizeJitRole(conn.jitDefaultRole),
    email: normalized,
    ...(name ? { name: String(name).slice(0, 200) } : {}),
  };
}

/**
 * True when a password / Google login must be refused: the tenant has an
 * enabled connection that enforces SSO and the user is not a break-glass role.
 */
export function isPasswordLoginBlocked(
  conn: { enabled?: boolean; enforce?: boolean } | null | undefined,
  role: string | null | undefined,
): boolean {
  if (!conn?.enabled || !conn.enforce) return false;
  return !SSO_BREAK_GLASS_ROLES.includes(String(role ?? '').toUpperCase());
}
