/**
 * The one place for Qmova's public web address and contact mailboxes.
 * A mailbox that is not configured is never shown: pages link to the contact
 * form instead of printing an address nobody reads.
 */
export const CONTACT_ROLES = ['support', 'sales', 'security', 'privacy', 'legal', 'billing', 'abuse'] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];

const DEFAULT_SITE_URL = 'https://qmova.yqbuddy.com';

export interface SiteConfig {
  /** Public origin without a trailing slash. */
  url: string;
  host: string;
  emails: Partial<Record<ContactRole, string>>;
}

type SiteEnv = Partial<Record<ContactRole | 'appUrl', string>>;

function cleanEmail(value: string | undefined): string | undefined {
  const email = value?.trim();
  return email && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : undefined;
}

export function siteConfigFrom(env: SiteEnv): SiteConfig {
  const url = (env.appUrl?.trim() || DEFAULT_SITE_URL).replace(/\/+$/, '');
  const emails: SiteConfig['emails'] = {};
  for (const role of CONTACT_ROLES) {
    const email = cleanEmail(env[role]) ?? cleanEmail(env.support);
    if (email) emails[role] = email;
  }
  return { url, host: url.replace(/^https?:\/\//, ''), emails };
}

// Each name is written out in full: the build only inlines literal references.
export const SITE = siteConfigFrom({
  appUrl: process.env.NEXT_PUBLIC_APP_URL,
  support: process.env.NEXT_PUBLIC_SUPPORT_EMAIL,
  sales: process.env.NEXT_PUBLIC_SALES_EMAIL,
  security: process.env.NEXT_PUBLIC_SECURITY_EMAIL,
  privacy: process.env.NEXT_PUBLIC_PRIVACY_EMAIL,
  legal: process.env.NEXT_PUBLIC_LEGAL_EMAIL,
  billing: process.env.NEXT_PUBLIC_BILLING_EMAIL,
  abuse: process.env.NEXT_PUBLIC_ABUSE_EMAIL,
});

export function contactLink(role: ContactRole, site: SiteConfig = SITE) {
  const email = site.emails[role] ?? null;
  return email
    ? { href: `mailto:${email}`, label: email, email }
    : { href: `/contact?topic=${role}`, label: 'our contact form', email };
}
