export type SettingsEntryKind = 'page' | 'section' | 'setting' | 'toggle' | 'modal';

export interface SettingsSearchItem {
  id: string;
  title: string;
  kind: SettingsEntryKind;
  /** Hierarchy displayed below the result title (without repeating title) */
  breadcrumb: string[];
  /** Base route path checked against RBAC (`canAccessPath`) */
  path: string;
  /** Target href with optional ?tab / &subtab / &edit */
  href: string;
  /** Visible heading, label, or aria-label string used to locate & spotlight the setting on the target page */
  targetLabel?: string;
  description?: string;
  keywords?: string[];
  popular?: boolean;
  /** Concise inline metadata shown on compact rows (e.g. "15m · ZAR 250" or branch name) */
  meta?: string;
  entityType?: 'service' | 'location' | 'action';
}

export interface TextRange {
  start: number;
  end: number;
}

export interface SettingsSearchResult {
  item: SettingsSearchItem;
  score: number;
  titleMatches: TextRange[];
  matchedTypo: boolean;
  matchedSemantic?: boolean;
}

function itemHref(path: string, id: string, tab?: string, subtab?: string): string {
  const params = new URLSearchParams();
  if (tab) params.set('tab', tab);
  if (subtab) params.set('subtab', subtab);
  params.set('highlight', id);
  return `${path}?${params.toString()}`;
}

function entry(
  spec: Omit<SettingsSearchItem, 'href'> & { href?: string; tab?: string; subtab?: string },
): SettingsSearchItem {
  const { tab, subtab, href, ...rest } = spec;
  return {
    ...rest,
    href: href || itemHref(spec.path, spec.id, tab, subtab),
  };
}

/**
 * Unified searchable index of Settings pages, sections, controls, and toggles.
 * Every route/tab maps 1:1 to `src/pages/dashboard/settings/*`.
 */
export const SETTINGS_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  // ── Organization > Workspace & Identity ───────────────────────────────────
  entry({
    id: 'workspace-page',
    title: 'Your business',
    kind: 'page',
    path: '/dashboard/settings/workspace',
    tab: 'identity',
    breadcrumb: ['Settings', 'Business'],
    description: 'Name, web address, logo, and what customers see and answer.',
    keywords: ['identity', 'company', 'organization', 'tenant', 'slug', 'workspace settings'],
    popular: true,
  }),
  entry({
    id: 'workspace-name',
    title: 'Business name',
    kind: 'setting',
    path: '/dashboard/settings/workspace',
    tab: 'identity',
    targetLabel: 'Business name',
    breadcrumb: ['Settings', 'Business', 'Your business'],
    description: 'Customers see this on your pages and in messages.',
    keywords: ['workspace name', 'business name', 'company name', 'clinic name', 'brand'],
  }),
  entry({
    id: 'workspace-portal-url',
    title: 'Web address for customers',
    kind: 'setting',
    path: '/dashboard/settings/workspace',
    tab: 'identity',
    targetLabel: 'Web address for customers',
    breadcrumb: ['Settings', 'Business', 'Your business'],
    description: 'The link customers open to book or join a line.',
    keywords: ['portal', 'domain', 'subdomain', 'slug', 'booking link', 'url'],
  }),
  entry({
    id: 'workspace-self-serve',
    title: 'Customers check in by themselves',
    kind: 'toggle',
    path: '/dashboard/settings/workspace',
    tab: 'identity',
    targetLabel: 'Customers check in by themselves',
    breadcrumb: ['Settings', 'Business', 'Your business'],
    description: 'On their own phone, or on a tablet in your lobby.',
    keywords: ['self serve', 'self service', 'walk-in', 'self check-in', 'kiosk', 'qr join', 'toggle'],
    popular: true,
  }),
  entry({
    id: 'workspace-support-info',
    title: 'Show customers how to reach you',
    kind: 'toggle',
    path: '/dashboard/settings/workspace',
    tab: 'identity',
    targetLabel: 'Show customers how to reach you',
    breadcrumb: ['Settings', 'Business', 'Your business'],
    description: 'Your email and phone number at the bottom of customer pages.',
    keywords: ['contact details', 'helpdesk', 'support email', 'support phone'],
  }),
  entry({
    id: 'workspace-tv-display',
    title: 'Lobby screen',
    kind: 'section',
    path: '/dashboard/settings/workspace',
    tab: 'identity',
    targetLabel: 'Lobby screen',
    breadcrumb: ['Settings', 'Business', 'Your business'],
    description: 'Open it on a TV or a computer in your waiting area.',
    keywords: ['digital signage', 'waiting room', 'monitor', 'screen', 'tv'],
  }),
  entry({
    id: 'workspace-custom-branding',
    title: 'Your logo and colours',
    kind: 'toggle',
    path: '/dashboard/settings/workspace',
    tab: 'customer',
    subtab: 'portal',
    targetLabel: 'Use your own logo and colours',
    breadcrumb: ['Settings', 'Business', 'Your business', 'Customer experience'],
    description: 'Logo, brand colour, and the words on your booking page.',
    keywords: ['branding', 'colors', 'white label', 'logo', 'brand color', 'theme', 'welcome title', 'favicon'],
  }),
  entry({
    id: 'workspace-custom-domain',
    title: 'Your own web address',
    kind: 'section',
    path: '/dashboard/settings/workspace',
    tab: 'customer',
    subtab: 'portal',
    targetLabel: 'Your own web address',
    breadcrumb: ['Settings', 'Business', 'Your business', 'Customer experience'],
    description: 'For example book.yourbusiness.co.za instead of a Qmova address.',
    keywords: ['custom domain', 'white label', 'hostinger', 'namecheap', 'cloudflare', 'dns', 'cname', 'ssl'],
  }),
  entry({
    id: 'workspace-intake-form',
    title: 'Questions before a visit',
    kind: 'section',
    path: '/dashboard/settings/workspace',
    tab: 'customer',
    subtab: 'intake',
    targetLabel: 'Questions',
    breadcrumb: ['Settings', 'Business', 'Your business', 'Customer experience'],
    description: 'What customers answer when they book.',
    keywords: ['form', 'questions', 'fields', 'pre-visit', 'intake'],
  }),
  entry({
    id: 'workspace-booking-code',
    title: 'Ask for a code before a booking is made',
    kind: 'toggle',
    path: '/dashboard/settings/workspace',
    tab: 'customer',
    subtab: 'intake',
    targetLabel: 'Ask for a code before a booking is made',
    breadcrumb: ['Settings', 'Business', 'Your business', 'Customer experience'],
    description: 'Stops people from booking with someone else\'s number.',
    keywords: ['otp', 'verification', 'phone verify', 'whatsapp code', 'spam'],
  }),
  entry({
    id: 'workspace-feedback-toggle',
    title: 'Ask customers to rate their visit',
    kind: 'toggle',
    path: '/dashboard/settings/workspace',
    tab: 'customer',
    subtab: 'feedback',
    targetLabel: 'Ask customers to rate their visit',
    breadcrumb: ['Settings', 'Business', 'Your business', 'Customer experience'],
    description: 'Stars, your own questions and your Google review link.',
    keywords: ['feedback', 'google review', 'csat', 'ratings', 'survey', 'reviews'],
  }),
  entry({
    id: 'workspace-qr-codes',
    title: 'QR poster',
    kind: 'section',
    path: '/dashboard/settings/workspace',
    tab: 'info',
    targetLabel: 'QR poster',
    breadcrumb: ['Settings', 'Business', 'Your business'],
    description: 'Print it for your door or front desk.',
    keywords: ['qr code', 'print', 'poster', 'scan', 'barcode', 'checkin'],
  }),

  // ── Organization > Personal ───────────────────────────────────────────────
  entry({
    id: 'personal-page',
    title: 'Your profile',
    kind: 'page',
    path: '/dashboard/settings/personal',
    breadcrumb: ['Settings', 'Business'],
    description: 'Your personal profile, notifications, and password.',
    keywords: ['my account', 'profile', 'me', 'preferences'],
  }),
  entry({
    id: 'personal-notifications',
    title: 'Weekly email report',
    kind: 'toggle',
    path: '/dashboard/settings/personal',
    targetLabel: 'Weekly email report',
    breadcrumb: ['Settings', 'Business', 'Your profile'],
    description: 'Last week in numbers, every Monday.',
    keywords: ['report', 'summary', 'monday'],
  }),
  entry({
    id: 'personal-password',
    title: 'Change your password',
    kind: 'section',
    path: '/dashboard/settings/personal',
    targetLabel: 'Password',
    breadcrumb: ['Settings', 'Business', 'Your profile'],
    description: 'The password you sign in with.',
    keywords: ['change password', 'credentials', 'reset password'],
  }),

  // ── Branches & Services ───────────────────────────────────────────────────
  entry({
    id: 'operations-locations',
    title: 'Locations & Operating Hours',
    kind: 'page',
    path: '/dashboard/settings/operations',
    tab: 'locations',
    targetLabel: 'Business Locations',
    breadcrumb: ['Settings', 'Branches'],
    description: 'Add, open or remove branches.',
    keywords: [
      'branch',
      'hours',
      'time',
      'timing',
      'open',
      'closing',
      'timezone',
      'capacity',
      'cutoff',
      'schedule',
      'address',
      'chime',
    ],
    popular: true,
  }),
  ...(
    [
      ['details', 'Branch details', 'Name, address, map pin and timezone.', ['address', 'timezone', 'slug', 'floors', 'map', 'gps']],
      ['hours', 'Opening hours', 'Weekly hours, breaks and holidays for one branch.', ['hours', 'schedule', 'holidays', 'closed', 'open', 'closing', 'timing']],
      ['checkin', 'Check-in distance', 'How close customers must be to check in by phone.', ['geofence', 'radius', 'gps', 'distance']],
      ['messages', 'Message channels & quiet hours', 'Channels a branch uses and when it stays quiet.', ['quiet hours', 'whatsapp', 'email', 'push', 'sender name']],
      ['rules', 'Smart rules', 'Automatic check-in before start, walk-in cut-off, complete on Call Next.', ['automation', 'auto check-in', 'walk-in cut-off', 'closing', 'call next', 'complete']],
    ] as const
  ).map(([tab, title, description, keywords]) =>
    entry({
      id: `branch-${tab}`,
      title,
      kind: 'section',
      path: '/dashboard/settings/branch',
      href: `/dashboard/settings/branch?tab=${tab}`,
      breadcrumb: ['Settings', 'This branch'],
      description,
      keywords: [...keywords, 'branch', 'location'],
    }),
  ),
  entry({
    id: 'operations-new-location',
    title: 'Create New Location',
    kind: 'modal',
    entityType: 'action',
    path: '/dashboard/settings/operations',
    href: '/dashboard/settings/operations?tab=locations&edit=new',
    breadcrumb: ['Settings', 'Branches'],
    keywords: ['add location', 'new branch', 'create branch', 'hours', 'timezone', 'modal'],
    meta: 'Open Modal',
  }),
  entry({
    id: 'operations-services',
    title: 'Services & Timing',
    kind: 'page',
    path: '/dashboard/services',
    targetLabel: 'Services',
    breadcrumb: ['Settings', 'Services'],
    description: 'Service durations, timing, buffer intervals, availability hours, capacity, and pricing.',
    keywords: [
      'catalog',
      'products',
      'offerings',
      'time',
      'timing',
      'duration',
      'minutes',
      'buffer',
      'appointment',
      'availability',
      'hours',
      'schedule',
      'capacity',
      'concurrent',
      'slots',
      'slot',
      'fee',
    ],
    popular: true,
  }),
  entry({
    id: 'operations-new-service',
    title: 'Create New Service',
    kind: 'modal',
    entityType: 'action',
    path: '/dashboard/services',
    href: '/dashboard/services?edit=new&section=basics',
    breadcrumb: ['Settings', 'Services'],
    keywords: ['add service', 'new offering', 'create service', 'duration', 'timing', 'price', 'modal'],
    meta: 'Open Modal',
  }),
  entry({
    id: 'operations-resources',
    title: 'Rooms and equipment',
    kind: 'page',
    path: '/dashboard/settings/operations',
    tab: 'resources',
    targetLabel: 'Rooms and equipment',
    breadcrumb: ['Settings', 'Services'],
    description: 'Rooms, chairs and equipment, and which services use them.',
    keywords: ['rooms', 'chairs', 'bays', 'equipment', 'assets'],
  }),
  entry({
    id: 'sla-policies',
    title: 'Waiting time alerts',
    kind: 'page',
    path: '/dashboard/settings/sla',
    targetLabel: 'Waiting time alerts',
    breadcrumb: ['Settings', 'Services'],
    description: 'Tell your team when a customer waits too long.',
    keywords: ['wait time', 'time', 'timing', 'warning threshold', 'breach threshold', 'escalation'],
  }),

  // ── Team & Roles ──────────────────────────────────────────────────────────
  entry({
    id: 'team-staff',
    title: 'Team',
    kind: 'page',
    path: '/dashboard/settings/team',
    tab: 'team',
    targetLabel: 'Your team',
    breadcrumb: ['Settings', 'Team'],
    description: 'Add people, and choose what each one can open and do.',
    keywords: ['users', 'invite', 'providers', 'operators', 'doctors', 'barbers'],
    popular: true,
  }),
  entry({
    id: 'team-invite-member',
    title: 'Invite Team Member',
    kind: 'modal',
    entityType: 'action',
    path: '/dashboard/settings/team',
    href: '/dashboard/settings/team?tab=team&modal=invite',
    breadcrumb: ['Settings', 'Team'],
    keywords: ['add user', 'invite staff', 'new member', 'operator', 'specialist', 'modal'],
    meta: 'Open Modal',
  }),
  entry({
    id: 'team-members',
    title: 'Branches per person',
    kind: 'page',
    path: '/dashboard/settings/team',
    tab: 'team',
    targetLabel: 'Your team',
    breadcrumb: ['Settings', 'Team'],
    description: 'Choose which branches a person works in, or pause their access.',
    keywords: ['membership', 'branch access', 'scope', 'permissions', 'suspend'],
  }),
  entry({
    id: 'team-roles',
    title: 'Roles',
    kind: 'page',
    path: '/dashboard/settings/team',
    tab: 'roles',
    targetLabel: 'What each role starts with',
    breadcrumb: ['Settings', 'Team'],
    description: 'What owners, admins, front desk and staff can open and do.',
    keywords: ['rbac', 'acl', 'admin', 'manager', 'staff permissions'],
  }),
  entry({
    id: 'team-staff-view',
    title: 'My Desk layouts',
    kind: 'page',
    path: '/dashboard/settings/team',
    tab: 'staff-view',
    targetLabel: 'Ready-made layouts',
    breadcrumb: ['Settings', 'Team'],
    description: 'Choose what each person sees on My Desk.',
    keywords: ['my desk', 'widgets', 'custom layout', 'clinical notes', 'prescription'],
  }),
  entry({
    id: 'team-sso',
    title: 'Single Sign-On (OIDC & SAML)',
    kind: 'page',
    path: '/dashboard/settings/sso',
    breadcrumb: ['Settings', 'Team'],
    description: 'Configure Okta, Microsoft Entra, Google Workspace, or custom SAML/OIDC SSO.',
    keywords: ['sso', 'saml', 'oidc', 'okta', 'entra', 'identity provider', 'domains'],
  }),
  entry({
    id: 'team-security',
    title: 'Security',
    kind: 'page',
    path: '/dashboard/settings/team',
    tab: 'security',
    targetLabel: 'Where you are signed in',
    breadcrumb: ['Settings', 'Team'],
    description: 'Your devices, password, Google sign-in and deleting your account.',
    keywords: ['mfa', '2fa', 'two factor', 'sessions', 'devices', 'delete account', 'export'],
  }),

  // ── Messaging ─────────────────────────────────────────────────────────────
  entry({
    id: 'integrations-channels',
    title: 'WhatsApp',
    kind: 'page',
    path: '/dashboard/settings/integrations',
    tab: 'whatsapp',
    targetLabel: 'Connect WhatsApp',
    breadcrumb: ['Settings', 'Messaging'],
    description: 'Connect WhatsApp and set up the AI assistant.',
    keywords: ['whatsapp', 'meta', 'channels', 'providers', 'chatbot', 'qr'],
    popular: true,
  }),
  entry({
    id: 'integrations-email',
    title: 'Email',
    kind: 'page',
    path: '/dashboard/settings/integrations',
    tab: 'email',
    breadcrumb: ['Settings', 'Messaging'],
    description: 'Who emails come from, where replies go, and how they look.',
    keywords: ['email', 'smtp', 'ses', 'dkim', 'dns', 'custom domain', 'reply-to', 'channels'],
  }),
  entry({
    id: 'integrations-pause-email',
    title: 'Stop or start emails',
    kind: 'toggle',
    path: '/dashboard/settings/integrations',
    tab: 'email',
    targetLabel: 'Send emails',
    breadcrumb: ['Settings', 'Messaging', 'Email'],
    description: 'Switch all emails to customers off or on.',
    keywords: ['mute email', 'disable email', 'stop emails'],
  }),
  entry({
    id: 'integrations-chatbot-enable',
    title: 'WhatsApp assistant',
    kind: 'toggle',
    path: '/dashboard/settings/integrations',
    tab: 'whatsapp',
    targetLabel: 'Answer customers automatically',
    breadcrumb: ['Settings', 'Messaging', 'WhatsApp'],
    description: 'Let Qmova answer WhatsApp messages and make bookings.',
    keywords: ['ai bot', 'whatsapp bot', 'auto reply', 'assistant', 'chatbot'],
    popular: true,
  }),
  entry({
    id: 'integrations-chatbot-booking',
    title: 'What customers can do on WhatsApp',
    kind: 'toggle',
    path: '/dashboard/settings/integrations',
    tab: 'whatsapp',
    targetLabel: 'They can',
    breadcrumb: ['Settings', 'Messaging', 'WhatsApp'],
    description: 'Book, join a line or both, without leaving WhatsApp.',
    keywords: ['whatsapp booking', 'queue join', 'chatbot bookings'],
  }),
  entry({
    id: 'integrations-chatbot-payments',
    title: 'Paying on WhatsApp',
    kind: 'toggle',
    path: '/dashboard/settings/integrations',
    tab: 'whatsapp',
    targetLabel: 'Paying for a booking',
    breadcrumb: ['Settings', 'Messaging', 'WhatsApp'],
    description: 'Send a link to pay when someone books on WhatsApp.',
    keywords: ['whatsapp checkout', 'stripe whatsapp', 'bot payment'],
  }),
  entry({
    id: 'integrations-matrix',
    title: 'Messages to customers',
    kind: 'page',
    path: '/dashboard/settings/integrations',
    tab: 'matrix',
    targetLabel: 'Rules for all messages',
    breadcrumb: ['Settings', 'Messaging'],
    description: 'Switch booking, reminder, turn, delay and review messages on or off.',
    keywords: ['communication matrix', 'notification rules', 'waterfall', 'push notifications', 'events', 'reminder', 'cost saver'],
  }),
  entry({
    id: 'integrations-templates',
    title: 'Message wording',
    kind: 'page',
    path: '/dashboard/settings/integrations',
    tab: 'templates',
    breadcrumb: ['Settings', 'Messaging'],
    description: 'What your WhatsApp, email and phone alerts say.',
    keywords: ['message templates', 'sms copy', 'email template', 'variables'],
  }),
  entry({
    id: 'integrations-analytics',
    title: 'Message log',
    kind: 'page',
    path: '/dashboard/settings/integrations',
    tab: 'analytics',
    targetLabel: 'Messages sent to customers',
    breadcrumb: ['Settings', 'Messaging'],
    description: 'Which messages were sent, how, and which ones did not arrive.',
    keywords: ['message logs', 'delivery analytics', 'whatsapp logs'],
  }),
  entry({
    id: 'integrations-announcements',
    title: 'Voice that calls people',
    kind: 'toggle',
    path: '/dashboard/settings/integrations',
    tab: 'announcements',
    targetLabel: 'Call people out loud',
    breadcrumb: ['Settings', 'Messaging', 'Lobby screen and voice'],
    description: 'Language, voice and words the lobby screen uses.',
    keywords: ['tts', 'voice', 'audio', 'lobby speaker', 'callout', 'speech'],
  }),
  entry({
    id: 'integrations-google',
    title: 'Google calendar, reviews and Maps',
    kind: 'page',
    path: '/dashboard/settings/integrations',
    tab: 'google',
    targetLabel: 'Google reviews',
    breadcrumb: ['Settings', 'Messaging'],
    description: 'Bookings in your calendar, a review link per branch, and a booking button on Maps.',
    keywords: ['google reviews', 'google calendar', 'csat', 'recovery', 'review shield', 'place id', 'maps'],
    popular: true,
  }),

  // ── Payments & Billing ────────────────────────────────────────────────────
  entry({
    id: 'payments-online-toggle',
    title: 'Let customers pay online',
    kind: 'toggle',
    path: '/dashboard/settings/payments',
    targetLabel: 'Let customers pay online',
    breadcrumb: ['Settings', 'Payments'],
    description: 'Connect your bank account or Stripe to take payments online.',
    keywords: ['stripe', 'paystack', 'payouts', 'bank account', 'online checkout', 'eft'],
    popular: true,
  }),
  entry({
    id: 'payments-tax',
    title: 'Tax and VAT number',
    kind: 'section',
    path: '/dashboard/settings/payments',
    targetLabel: 'Business and tax details',
    breadcrumb: ['Settings', 'Payments'],
    description: 'Your registered name, VAT number and tax rate, as printed on receipts.',
    keywords: ['vat', 'gst', 'tax rate', 'prices are tax inclusive', 'legal name'],
  }),
  entry({
    id: 'payments-invoices',
    title: 'Invoice numbers',
    kind: 'section',
    path: '/dashboard/settings/payments',
    targetLabel: 'Invoice numbers',
    breadcrumb: ['Settings', 'Payments'],
    description: 'What your invoice numbers start with.',
    keywords: ['invoice prefix', 'receipts', 'billing number'],
  }),
  entry({
    id: 'billing-usage',
    title: 'Your Qmova plan',
    kind: 'page',
    path: '/dashboard/settings/billing',
    targetLabel: 'Your plan',
    breadcrumb: ['Settings', 'Billing'],
    description: 'What you pay Qmova, your limits and your invoices.',
    keywords: ['subscription', 'plan', 'upgrade', 'quota', 'ozow', 'invoices'],
    popular: true,
  }),

  // ── Developer ─────────────────────────────────────────────────────────────
  entry({
    id: 'developer-api-keys',
    title: 'API keys and activity log',
    kind: 'page',
    path: '/dashboard/settings/developer',
    targetLabel: 'API keys',
    breadcrumb: ['Settings', 'Developer'],
    description: 'Let another system read your visits, and download who did what.',
    keywords: ['api key', 'secret token', 'audit trail', 'rest api', 'csv export'],
    popular: true,
  }),
  entry({
    id: 'developer-webhooks',
    title: 'Webhooks',
    kind: 'page',
    path: '/dashboard/settings/integrations',
    tab: 'webhooks',
    targetLabel: 'Webhooks',
    breadcrumb: ['Settings', 'Developer'],
    description: 'Tell another system when a visit changes.',
    keywords: ['callbacks', 'http events', 'signing secret', 'endpoint url'],
  }),
];

/** Filter catalog to entries the current user has role/page access to view. */
export function getVisibleSettingsSearchItems(
  canAccess: (path: string) => boolean,
): SettingsSearchItem[] {
  return SETTINGS_SEARCH_ITEMS.filter((item) => canAccess(item.path));
}

// ---------------------------------------------------------------------------
// Typo-tolerant Fuzzy + Multi-signal Scoring Engine
// ---------------------------------------------------------------------------

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Damerau-Levenshtein distance with adjacent transposition support. */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1, // deletion
        dp[i][j - 1] + 1, // insertion
        dp[i - 1][j - 1] + cost, // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1); // transposition
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function maxAllowedEdits(len: number): number {
  if (len <= 2) return 0;
  if (len <= 5) return 1;
  return 2;
}

/** Merge contiguous matched character indices into clean highlight ranges. */
function compressIndices(indices: number[]): TextRange[] {
  if (indices.length === 0) return [];
  const sorted = [...indices].sort((a, b) => a - b);
  const ranges: TextRange[] = [];
  let start = sorted[0];
  let end = sorted[0] + 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] <= end) {
      end = Math.max(end, sorted[i] + 1);
    } else {
      ranges.push({ start, end });
      start = sorted[i];
      end = sorted[i] + 1;
    }
  }
  ranges.push({ start, end });
  return ranges;
}

/**
 * Find ordered subsequence match in raw text (case-insensitive) and score gap/boundary tightness.
 */
function fuzzySubsequence(
  rawTarget: string,
  token: string,
): { score: number; ranges: TextRange[] } | null {
  const lowerTarget = rawTarget.toLowerCase();
  const cleanToken = token.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleanToken || cleanToken.length > lowerTarget.length) return null;

  const matched: number[] = [];
  let tIdx = 0;
  for (let i = 0; i < cleanToken.length; i++) {
    const ch = cleanToken[i];
    const found = lowerTarget.indexOf(ch, tIdx);
    if (found === -1) return null;
    matched.push(found);
    tIdx = found + 1;
  }

  let bonus = 0;
  for (let i = 0; i < matched.length; i++) {
    const pos = matched[i];
    const atBoundary = pos === 0 || /[^a-z0-9]/.test(lowerTarget[pos - 1]);
    if (atBoundary) bonus += 26;
    if (i > 0) {
      const gap = pos - matched[i - 1] - 1;
      if (gap === 0) bonus += 22;
      else bonus -= Math.min(18, gap * 3);
    }
  }

  const coverage = cleanToken.length / Math.max(1, lowerTarget.length);
  const score = Math.max(120, 320 + bonus + Math.round(coverage * 90));
  return { score, ranges: compressIndices(matched) };
}

function matchSingleTokenAgainstText(
  rawText: string,
  token: string,
): { score: number; ranges: TextRange[]; typo: boolean } | null {
  if (!rawText || !token) return null;
  const lower = rawText.toLowerCase();
  const norm = normalize(rawText);
  const normWords = norm.split(' ').filter(Boolean);

  // 1. Exact full string
  if (norm === token) {
    return { score: 1200, ranges: [{ start: 0, end: rawText.length }], typo: false };
  }

  // 2. Starts at index 0
  const idx = lower.indexOf(token);
  if (idx !== -1) {
    const ratio = token.length / Math.max(1, lower.length);
    const isWordBoundary = idx === 0 || /[^a-z0-9]/.test(lower[idx - 1]);
    const base = idx === 0 ? 940 : isWordBoundary ? 790 : 620;
    return {
      score: Math.round(base + ratio * 110 - Math.min(40, idx)),
      ranges: [{ start: idx, end: idx + token.length }],
      typo: false,
    };
  }

  // 3. Acronym match (e.g. "sso", "tts", "mfa", "otp")
  if (token.length >= 2) {
    const initials = normWords.map((w) => w[0]).join('');
    if (initials.includes(token)) {
      return { score: 560, ranges: [], typo: false };
    }
  }

  // 4. Fuzzy ordered subsequence (e.g. "wsp" -> "Workspace")
  const sub = fuzzySubsequence(rawText, token);
  if (sub) {
    return { score: sub.score, ranges: sub.ranges, typo: false };
  }

  // 5. Typo tolerance (Damerau-Levenshtein per word or prefix slice)
  const limit = maxAllowedEdits(token.length);
  if (limit > 0) {
    let bestScore = -1;
    let bestWord = '';
    for (const word of normWords) {
      if (Math.abs(word.length - token.length) > limit + 2) continue;
      // Compare against full word and equal-length prefix of longer words
      const fullDist = damerauLevenshtein(token, word);
      const prefixSlice = word.length > token.length ? word.slice(0, token.length) : word;
      const prefixDist = damerauLevenshtein(token, prefixSlice);
      const dist = Math.min(fullDist, prefixDist);

      if (dist <= limit) {
        const isFull = dist === fullDist;
        const lenPenalty = isFull ? Math.abs(word.length - token.length) * 14 : 24;
        const candScore = Math.max(80, 430 - dist * 135 - lenPenalty);
        if (candScore > bestScore) {
          bestScore = candScore;
          bestWord = word;
        }
      }
    }
    if (bestScore > 0 && bestWord) {
      const wordPos = lower.indexOf(bestWord);
      return {
        score: bestScore,
        ranges: wordPos !== -1 ? [{ start: wordPos, end: wordPos + bestWord.length }] : [],
        typo: true,
      };
    }
  }

  return null;
}

const KIND_PRIORITY: Record<SettingsEntryKind, number> = {
  modal: 28,
  toggle: 24,
  setting: 20,
  section: 14,
  page: 10,
};

/**
 * Bidirectional semantic concept expansion so natural user intents
 * (e.g. "time", "timing", "holiday", "cost", "notify") resolve accurately
 * even when exact field labels use domain terms like "duration", "buffer", or "operating hours".
 */
const SEMANTIC_CONCEPTS: readonly { triggers: readonly string[]; targets: readonly string[] }[] = [
  {
    triggers: ['time', 'timing', 'timings', 'duration', 'length', 'long', 'minutes', 'mins', 'schedule', 'slot', 'slots', 'interval', 'window', 'buffer', 'lead', 'cutoff', 'availability'],
    targets: ['duration', 'timing', 'buffer', 'operating hours', 'hours', 'availability', 'schedule', 'wait time', 'cutoff'],
  },
  {
    triggers: ['open', 'opening', 'close', 'closing', 'closed', 'holiday', 'holidays', 'break', 'lunch', 'weekend', 'hours', 'exception'],
    targets: ['operating hours', 'hours', 'business hours', 'cutoff', 'availability', 'schedule'],
  },
  {
    triggers: ['money', 'price', 'pricing', 'cost', 'fee', 'fees', 'charge', 'charges', 'deposit', 'refund', 'card', 'bank', 'payout', 'payouts', 'checkout', 'stripe', 'paystack', 'ozow', 'billing', 'plan', 'subscription'],
    targets: ['payment', 'payments', 'price', 'deposit', 'fee', 'stripe', 'paystack', 'billing', 'plan'],
  },
  {
    triggers: ['tax', 'vat', 'gst', 'invoice', 'invoices', 'receipt', 'receipts'],
    targets: ['tax', 'vat', 'invoice', 'billing'],
  },
  {
    triggers: ['notify', 'notification', 'notifications', 'alert', 'alerts', 'reminder', 'reminders', 'message', 'messages', 'messaging', 'sms', 'voice', 'audio', 'speech', 'sound', 'chime', 'announce'],
    targets: ['whatsapp', 'email', 'push', 'notifications', 'tts', 'announcement', 'chime', 'escalation', 'communication', 'template'],
  },
  {
    triggers: ['staff', 'employee', 'employees', 'worker', 'doctor', 'barber', 'specialist', 'operator', 'agent', 'team', 'member', 'members', 'login', 'signin', 'password', 'permission', 'permissions', 'role', 'roles'],
    targets: ['team', 'member', 'provider', 'role', 'permissions', 'sso', '2fa', 'mfa', 'security', 'invite', 'password'],
  },
  {
    triggers: ['qr', 'kiosk', 'walkin', 'self', 'portal', 'tv', 'screen', 'monitor', 'signage', 'display', 'checkin', 'booking'],
    targets: ['self-serve', 'qr', 'tv', 'display', 'booking', 'portal', 'checkin', 'signage'],
  },
  {
    triggers: ['queue', 'line', 'waitlist', 'waiting', 'ticket', 'token', 'counter', 'desk'],
    targets: ['queue', 'queues', 'waitlist', 'ticket', 'visit', 'service desk', 'checkin', 'desk'],
  },
  {
    triggers: ['customer', 'customers', 'client', 'clients', 'guest', 'patient', 'person', 'people', 'history'],
    targets: ['customer', 'customers', 'people', 'visit', 'crm', 'history'],
  },
  {
    triggers: ['report', 'reports', 'stats', 'statistics', 'metrics', 'chart', 'charts', 'kpi', 'revenue', 'graph'],
    targets: ['analytics', 'reports', 'payments', 'revenue', 'delivery logs'],
  },
  {
    triggers: ['journey', 'journeys', 'flow', 'flows', 'workflow', 'workflows', 'stage', 'stages', 'step', 'steps'],
    targets: ['journey', 'journeys', 'flow', 'stage', 'stages'],
  },
  {
    triggers: ['book', 'booking', 'bookings', 'appointment', 'appointments', 'calendar', 'reschedule'],
    targets: ['schedule', 'appointments', 'booking', 'calendar'],
  },
];

function semanticTargetsForToken(token: string): string[] {
  if (token.length < 3) return [];
  const targets = new Set<string>();
  for (const cluster of SEMANTIC_CONCEPTS) {
    const matched = cluster.triggers.some(
      (t) => t === token || (token.length >= 4 && t.startsWith(token)),
    );
    if (matched) {
      for (const tgt of cluster.targets) targets.add(tgt);
    }
  }
  return Array.from(targets);
}

export interface SearchableItemBase {
  id: string;
  title: string;
  breadcrumb: string[];
  keywords?: string[];
  description?: string;
  popular?: boolean;
}

export interface ScoredMatch<T extends SearchableItemBase> {
  item: T;
  score: number;
  titleMatches: TextRange[];
  matchedTypo: boolean;
  matchedSemantic?: boolean;
}

/**
 * Shared fuzzy, typo-tolerant, and semantic scoring kernel used across both
 * Settings Search and Global Command Search.
 */
export function scoreSearchableItem<T extends SearchableItemBase>(
  item: T,
  query: string,
  priorityBoost = 0,
): ScoredMatch<T> | null {
  const normQuery = normalize(query);
  if (!normQuery) return null;

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return null;

  // Whole-phrase fast boost on title
  const fullTitleHit = tokens.length > 1 ? matchSingleTokenAgainstText(item.title, normQuery) : null;

  const breadcrumbText = item.breadcrumb.join(' ');
  const keywordTexts = item.keywords ?? [];

  let totalScore = 0;
  let titleHits = 0;
  let anyTypo = false;
  let anySemantic = false;
  const titleRanges: TextRange[] = [];

  for (const token of tokens) {
    let bestFieldScore = -1;
    let tokenUsedTypo = false;
    let tokenUsedSemantic = false;

    const titleHit = matchSingleTokenAgainstText(item.title, token);
    if (titleHit) {
      bestFieldScore = titleHit.score * 1.0;
      titleHits += 1;
      tokenUsedTypo = titleHit.typo;
      titleRanges.push(...titleHit.ranges);
    }

    for (const kw of keywordTexts) {
      const kwHit = matchSingleTokenAgainstText(kw, token);
      if (kwHit) {
        const weighted = kwHit.score * 0.84;
        if (weighted > bestFieldScore) {
          bestFieldScore = weighted;
          tokenUsedTypo = kwHit.typo;
        }
      }
    }

    const crumbHit = matchSingleTokenAgainstText(breadcrumbText, token);
    if (crumbHit) {
      const weighted = crumbHit.score * 0.66;
      if (weighted > bestFieldScore) {
        bestFieldScore = weighted;
        tokenUsedTypo = crumbHit.typo;
      }
    }

    if (item.description) {
      const descHit = matchSingleTokenAgainstText(item.description, token);
      if (descHit) {
        const weighted = descHit.score * 0.45;
        if (weighted > bestFieldScore) {
          bestFieldScore = weighted;
          tokenUsedTypo = descHit.typo;
        }
      }
    }

    // Semantic fallback when direct literal / typo score is absent or weak (< 380)
    const semanticTargets = semanticTargetsForToken(token);
    if (semanticTargets.length > 0 && bestFieldScore < 380) {
      let semanticBest = -1;
      for (const syn of semanticTargets) {
        const titleSyn = matchSingleTokenAgainstText(item.title, syn);
        if (titleSyn && !titleSyn.typo) {
          semanticBest = Math.max(semanticBest, 460);
        }
        for (const kw of keywordTexts) {
          if (normalize(kw).includes(syn)) {
            semanticBest = Math.max(semanticBest, 420);
          }
        }
        if (item.description && normalize(item.description).includes(syn)) {
          semanticBest = Math.max(semanticBest, 340);
        }
      }
      if (semanticBest > bestFieldScore) {
        bestFieldScore = semanticBest;
        tokenUsedTypo = false;
        tokenUsedSemantic = true;
      }
    }

    if (bestFieldScore < 0) return null;
    if (tokenUsedTypo) anyTypo = true;
    if (tokenUsedSemantic) anySemantic = true;
    totalScore += bestFieldScore;
  }

  let finalScore = totalScore / tokens.length;

  // Phrase cohesion bonus when multi-word query hits title contiguously or hits all tokens in title
  if (fullTitleHit) {
    finalScore += fullTitleHit.score * 0.35;
    titleRanges.push(...fullTitleHit.ranges);
  } else if (tokens.length > 1 && titleHits === tokens.length) {
    finalScore += 180;
  }

  finalScore += priorityBoost;
  if (item.popular) finalScore += 6;

  // Merge overlapping highlight spans cleanly
  const mergedRanges = titleRanges
    .filter((r) => r.end > r.start)
    .sort((a, b) => a.start - b.start)
    .reduce<TextRange[]>((acc, r) => {
      const prev = acc[acc.length - 1];
      if (!prev || r.start > prev.end) {
        acc.push({ ...r });
      } else {
        prev.end = Math.max(prev.end, r.end);
      }
      return acc;
    }, []);

  return {
    item,
    score: Math.round(finalScore),
    titleMatches: mergedRanges,
    matchedTypo: anyTypo,
    matchedSemantic: anySemantic && titleHits === 0,
  };
}

/**
 * Score a single item against a query string and return dynamic score + highlight ranges.
 * Every token must match directly or via semantic concept expansion in title, keywords, breadcrumb, or description.
 */
export function scoreSettingsItem(
  item: SettingsSearchItem,
  query: string,
): SettingsSearchResult | null {
  return scoreSearchableItem(item, query, KIND_PRIORITY[item.kind]);
}

/** Build searchable modal entries from live tenant services and branch locations. */
export function buildDynamicEntitySearchItems({
  services = [],
  locations = [],
}: {
  services?: readonly AnyFixMe[];
  locations?: readonly AnyFixMe[];
}): SettingsSearchItem[] {
  const locationNames = new Map<string, string>();
  const dynamic: SettingsSearchItem[] = [];

  for (const loc of locations) {
    if (!loc?.id || !loc?.name) continue;
    locationNames.set(loc.id, loc.name);
    dynamic.push({
      id: `entity-location-${loc.id}`,
      title: loc.name,
      kind: 'modal',
      entityType: 'location',
      path: '/dashboard/settings/branch',
      href: `/dashboard/settings/branch?locationId=${encodeURIComponent(loc.id)}`,
      breadcrumb: ['Settings', 'Branches'],
      meta: [loc.city, loc.timezone].filter(Boolean).join(' · ') || 'Branch hours & info',
      description: 'Open this branch to change its hours, timezone, address and messages.',
      keywords: [
        'location',
        'branch',
        'operating hours',
        'hours',
        'time',
        'timing',
        'schedule',
        'open',
        'closing',
        'timezone',
        'address',
        'chime',
        'quiet hours',
        loc.city || '',
      ].filter(Boolean),
    });
  }

  for (const svc of services) {
    if (!svc?.id || !svc?.name || svc.isArchived || svc.name === 'Archived Services') continue;
    const dur = svc.expectedDuration ? `${svc.expectedDuration}m` : '15m';
    const price = svc.basePrice
      ? `${svc.priceCurrency || 'ZAR'} ${(Number(svc.basePrice) / 100).toFixed(0)}`
      : 'Free';
    const branch = (svc.locationId && locationNames.get(svc.locationId)) || '';
    dynamic.push({
      id: `entity-service-${svc.id}`,
      title: svc.name,
      kind: 'modal',
      entityType: 'service',
      path: '/dashboard/services',
      href: `/dashboard/services?edit=${encodeURIComponent(svc.id)}&section=basics`,
      breadcrumb: ['Settings', 'Services'],
      meta: [dur, price, branch].filter(Boolean).join(' · '),
      description: svc.description || 'Open service modal to configure timing, capacity, and pricing.',
      keywords: [
        'service',
        'offering',
        'duration',
        'time',
        'timing',
        'minutes',
        'buffer',
        'availability',
        'hours',
        'schedule',
        'capacity',
        'concurrent',
        'slots',
        'price',
        'deposit',
        'payment',
        'booking',
        'rules',
        'stages',
        branch,
        svc.description || '',
      ].filter(Boolean),
    });
  }

  return dynamic;
}

/** Pick the ideal modal href & sub-section for a result given the user's current search intent. */
export function resolveSettingsNavigationTarget(
  item: SettingsSearchItem,
  query: string,
): { href: string; sectionHint?: string } {
  if (item.entityType !== 'service' || !item.href.includes('edit=')) {
    return { href: item.href };
  }

  const tokens = normalize(query).split(' ').filter(Boolean);
  let section = 'basics';
  let sectionHint: string | undefined;

  if (
    tokens.some((t) =>
      [
        'time',
        'timing',
        'timings',
        'schedule',
        'hours',
        'hour',
        'availability',
        'available',
        'buffer',
        'capacity',
        'slot',
        'slots',
        'lead',
        'cutoff',
        'open',
        'close',
      ].includes(t),
    )
  ) {
    section = 'availability';
    sectionHint = 'Timing & Availability';
  } else if (
    tokens.some((t) =>
      ['price', 'pricing', 'cost', 'pay', 'payment', 'payments', 'deposit', 'fee', 'stripe', 'counter'].includes(t),
    )
  ) {
    section = 'payments';
    sectionHint = 'Payments & Deposit';
  } else if (tokens.some((t) => ['booking', 'book', 'form', 'intake', 'question'].includes(t))) {
    section = 'booking';
    sectionHint = 'Booking Page';
  } else if (tokens.some((t) => ['rule', 'rules', 'cancel', 'cancellation', 'reschedule', 'noshow', 'alert'].includes(t))) {
    section = 'rules';
    sectionHint = 'Rules & Alerts';
  } else if (tokens.some((t) => ['stage', 'stages', 'journey', 'flow', 'step'].includes(t))) {
    section = 'stages';
    sectionHint = 'Stages';
  }

  const base = item.href.replace(/([?&])section=[^&]*/, `$1section=${section}`);
  return { href: base, sectionHint };
}

export const SETTINGS_RECENT_STORAGE_KEY = 'qmova_settings_recent_v1';
export const MAX_RECENT_SETTINGS = 8;

export interface RecentSettingEntry {
  id: string;
  title: string;
  kind: SettingsEntryKind;
  breadcrumb: string[];
  path: string;
  href: string;
  meta?: string;
  entityType?: SettingsSearchItem['entityType'];
  visitedAt: number;
}

export function loadRecentSettings(canAccess?: (path: string) => boolean): RecentSettingEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SETTINGS_RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is RecentSettingEntry => Boolean(r && r.id && r.title && r.href && r.path))
      .filter((r) => (canAccess ? canAccess(r.path) : true))
      .slice(0, MAX_RECENT_SETTINGS);
  } catch {
    return [];
  }
}

export function recordRecentSetting(entryItem: Omit<RecentSettingEntry, 'visitedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadRecentSettings();
    const next: RecentSettingEntry[] = [
      { ...entryItem, visitedAt: Date.now() },
      ...existing.filter((e) => e.id !== entryItem.id && e.href !== entryItem.href),
    ].slice(0, MAX_RECENT_SETTINGS);
    window.localStorage.setItem(SETTINGS_RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage failures in private browsing
  }
}

export function clearRecentSettings(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SETTINGS_RECENT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function findSettingsPageItemForRoute(
  pathname: string,
  tab: string | null,
): SettingsSearchItem | undefined {
  const effPath = pathname === '/dashboard/settings/staff-view' ? '/dashboard/settings/team' : pathname;
  const effTab =
    pathname === '/dashboard/settings/staff-view'
      ? 'staff-view'
      : tab ||
        (effPath === '/dashboard/settings/operations'
          ? 'locations'
          : effPath === '/dashboard/settings/team'
            ? 'team'
            : effPath === '/dashboard/settings/integrations'
              ? 'whatsapp'
              : effPath === '/dashboard/settings/workspace'
                ? 'identity'
                : null);

  return SETTINGS_SEARCH_ITEMS.find((i) => {
    if (i.kind !== 'page' || i.path !== effPath) return false;
    const url = new URL(i.href, 'http://localhost');
    const itemTab = url.searchParams.get('tab');
    return effTab ? !itemTab || itemTab === effTab : true;
  });
}

/** Search visible settings entries, sorting closest & exact matches highest first. */
export function searchSettings(
  items: readonly SettingsSearchItem[],
  query: string,
  limit = 14,
): SettingsSearchResult[] {
  const norm = normalize(query);
  if (!norm) {
    return items
      .filter((i) => i.popular)
      .slice(0, limit)
      .map((item) => ({ item, score: 0, titleMatches: [], matchedTypo: false }));
  }

  const results: SettingsSearchResult[] = [];
  for (const item of items) {
    const scored = scoreSettingsItem(item, norm);
    if (scored) results.push(scored);
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.title.localeCompare(b.item.title);
  });

  return results.slice(0, limit);
}
