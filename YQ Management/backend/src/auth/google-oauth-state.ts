import { randomBytes, timingSafeEqual } from 'crypto';

export const GOOGLE_INTENTS = [
  'login',
  'signup',
  'link_user',
  'link_tenant',
  'link_tenant_onboarding',
] as const;
export type GoogleIntent = (typeof GOOGLE_INTENTS)[number];

export const GOOGLE_STATE_COOKIE = 'g_oauth_state';

const BASIC_SCOPES = ['email', 'profile'];
const INTEGRATION_SCOPES = [
  ...BASIC_SCOPES,
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/business.manage',
];

/** Anything unknown is a plain login, which applies every sign-in rule. */
export function toGoogleIntent(value: unknown): GoogleIntent {
  return GOOGLE_INTENTS.find((i) => i === value) ?? 'login';
}

export const connectsWorkspace = (intent: GoogleIntent) =>
  intent === 'link_tenant' || intent === 'link_tenant_onboarding';

/** Signing in needs a name and an email, not the person's calendar. */
export const scopesFor = (intent: GoogleIntent) =>
  connectsWorkspace(intent) ? INTEGRATION_SCOPES : BASIC_SCOPES;

export const createGoogleState = (intent: GoogleIntent) =>
  `${intent}.${randomBytes(24).toString('base64url')}`;

/**
 * The state must match the cookie set in this same browser. Otherwise someone
 * could finish their own Google sign-in inside another person's session.
 */
export function readGoogleState(
  state: unknown,
  cookie: unknown,
): GoogleIntent | null {
  if (typeof state !== 'string' || typeof cookie !== 'string') return null;
  const a = Buffer.from(state);
  const b = Buffer.from(cookie);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const intent = state.split('.')[0];
  return GOOGLE_INTENTS.find((i) => i === intent) ?? null;
}
