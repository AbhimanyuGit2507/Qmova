/**
 * Navigation model shared by AdminLayout, SettingsLayout and the keyboard
 * command palette. Pure (no React / no DOM) so it can be unit tested.
 */

export interface NavUser {
  role?: string | null;
  allowedPages?: string[] | null;
}

const EXECUTIVE_ROLES = ['SUPER_ADMIN', 'OWNER', 'ADMIN'];

export function isExecutiveRole(role?: string | null): boolean {
  return !!role && EXECUTIVE_ROLES.includes(role);
}

/**
 * Route-level access rule. This is the single source of truth used by
 * AdminLayout (to deny a route), SettingsLayout (to filter nav) and the
 * command palette / go-to shortcuts (to only offer reachable pages).
 * `path` is a Next.js pathname (no query string).
 */
export function canAccessPath(user: NavUser | null | undefined, path: string): boolean {
  if (!user) return true; // Auth context handles unauthenticated users

  const allowed = user.allowedPages || [];
  const has = (...ids: string[]) => ids.some((id) => allowed.includes(id));

  // Everyone with my-desk access (or executives / staff) can open their own Station.
  if (path.startsWith('/dashboard/my-desk') || path.startsWith('/dashboard/station')) {
    if (isExecutiveRole(user.role) || user.role === 'STAFF') return true;
    return !allowed.length || has('my-desk');
  }

  // On-ground STAFF can ONLY access Station (My Desk) and Personal Settings
  if (user.role === 'STAFF') {
    return (
      path.startsWith('/dashboard/my-desk') ||
      path.startsWith('/dashboard/station') ||
      path.startsWith('/dashboard/settings/personal') ||
      path.startsWith('/dashboard/settings/alerts')
    );
  }

  if (isExecutiveRole(user.role)) return true;

  if (path === '/dashboard') return true;

  if (path.startsWith('/dashboard/inbox')) return has('inbox');
  if (path.startsWith('/dashboard/service-desk')) return has('service-desk');
  if (path.startsWith('/dashboard/scan')) return has('service-desk', 'check-in', 'scan');
  if (path.startsWith('/dashboard/appointments')) return has('appointments');
  if (path.startsWith('/dashboard/services')) return has('journeys', 'service-flow', 'settings-operations');
  if (path.startsWith('/dashboard/offerings')) return has('journeys', 'service-flow', 'settings-operations');
  if (path.startsWith('/dashboard/journeys')) return has('journeys', 'service-flow');
  if (path.startsWith('/dashboard/customers')) return has('people', 'customers');
  if (path.startsWith('/dashboard/people')) return has('people', 'customers');
  if (path.startsWith('/dashboard/marketing')) return has('marketing');
  if (path.startsWith('/dashboard/seating')) return has('service-desk', 'check-in', 'journeys');
  if (path.startsWith('/dashboard/payments')) return has('payments', 'payments:record');
  if (path.startsWith('/dashboard/analytics')) return has('analytics');
  if (path.startsWith('/dashboard/queues')) return has('queues');

  if (path.startsWith('/dashboard/settings')) {
    if (path.startsWith('/dashboard/settings/personal')) return true;
    if (path.startsWith('/dashboard/settings/alerts')) return true;
    if (path.startsWith('/dashboard/settings/workspace')) return has('settings-workspace');
    if (path.startsWith('/dashboard/settings/team')) return has('settings-team', 'settings-members', 'settings-staff-view');
    if (path.startsWith('/dashboard/settings/sso')) return has('settings-sso');
    if (path.startsWith('/dashboard/settings/members')) return has('settings-members', 'settings-team');
    if (path.startsWith('/dashboard/settings/operations')) return has('settings-operations');
    if (path.startsWith('/dashboard/settings/branch')) return has('settings-operations');
    if (path.startsWith('/dashboard/settings/lines')) return has('queues', 'settings-operations');
    if (path.startsWith('/dashboard/settings/integrations')) return has('settings-integrations');
    if (path.startsWith('/dashboard/settings/templates')) return has('settings-templates');
    if (path.startsWith('/dashboard/settings/billing')) return has('settings-billing');
    if (path.startsWith('/dashboard/settings/payments')) return has('settings-payments');
    if (path.startsWith('/dashboard/settings/developer')) return has('settings-developer');
    if (path.startsWith('/dashboard/settings/staff-view')) return has('settings-staff-view');
    if (path.startsWith('/dashboard/settings/sla')) return has('settings-sla', 'settings-operations');
    if (path === '/dashboard/settings') return allowed.some((p) => p.startsWith('settings-'));
  }

  return true; // Default allow for unmapped paths
}

/** Settings page-id of a settings href, e.g. /dashboard/settings/members -> settings-members */
export function settingsPageId(href: string): string {
  return href.split('?')[0].split('/').slice(-2).join('-');
}

export interface SettingsNavItem {
  label: string;
  /** Path only (no query). */
  path: string;
  /** In-page tab selected through `?tab=`. */
  tab?: string;
  keywords?: string[];
  /** One plain-English line shown in the settings hub. */
  description?: string;
}

export interface SettingsNavGroup {
  id: string;
  label: string;
  /** Hub toggle: settings of the selected branch, or of the whole workspace. */
  scope: 'branch' | 'workspace';
  items: SettingsNavItem[];
}

/** Default in-page tab of settings pages that use `?tab=`. */
export const SETTINGS_DEFAULT_TABS: Record<string, string> = {
  '/dashboard/settings/operations': 'locations',
  '/dashboard/settings/integrations': 'whatsapp',
  '/dashboard/settings/team': 'team',
  '/dashboard/settings/branch': 'details',
};

/**
 * Settings information architecture. Every existing settings page / tab is
 * mapped to exactly one entry below; page URLs are unchanged.
 */
export const SETTINGS_GROUPS: SettingsNavGroup[] = [
  {
    id: 'branch',
    label: 'This branch',
    scope: 'branch',
    items: [
      { label: 'Branch details', path: '/dashboard/settings/branch', tab: 'details', description: 'Name, address, map pin and timezone.', keywords: ['location', 'address', 'timezone', 'slug'] },
      { label: 'Opening hours', path: '/dashboard/settings/branch', tab: 'hours', description: 'Weekly hours, breaks and holidays.', keywords: ['schedule', 'holidays', 'closed', 'business hours'] },
      { label: 'Check-in distance', path: '/dashboard/settings/branch', tab: 'checkin', description: 'How close customers must be to check in by phone.', keywords: ['gps', 'geofence', 'radius'] },
      { label: 'Message channels & quiet hours', path: '/dashboard/settings/branch', tab: 'messages', description: 'Which channels this branch uses, and when to stay quiet.', keywords: ['quiet hours', 'whatsapp', 'email', 'push', 'sender'] },
      { label: 'Smart rules', path: '/dashboard/settings/branch', tab: 'rules', description: 'Automations that move customers along for you.', keywords: ['automation', 'auto check-in', 'walk-in cut-off', 'call next'] },
    ],
  },
  {
    id: 'organization',
    label: 'Business',
    scope: 'workspace',
    items: [
      { label: 'Your business', path: '/dashboard/settings/workspace', description: 'Name, web address, logo, and what customers see and answer.', keywords: ['brand', 'company', 'logo'] },
      { label: 'Branches', path: '/dashboard/settings/operations', tab: 'locations', description: 'Add, open or remove branches.', keywords: ['branch', 'site', 'hours'] },
      { label: 'Your profile', path: '/dashboard/settings/personal', description: 'Your profile and password.', keywords: ['profile', 'account', 'me'] },
      { label: 'Alerts and reports', path: '/dashboard/settings/alerts', description: 'Which emails you get: daily report, long waits, bookings and more.', keywords: ['notifications', 'email preferences', 'daily report', 'weekly report', 'sla', 'alerts', 'quiet hours'] },
    ],
  },
  {
    id: 'services',
    label: 'Services',
    scope: 'workspace',
    items: [
      { label: 'Services', path: '/dashboard/services', description: 'What customers book, its price and visit flow.', keywords: ['catalog', 'products', 'journeys', 'flows', 'capacity', 'offerings'] },
      { label: 'Lines and tickets', path: '/dashboard/settings/lines', description: 'Waiting lines, capacity and ticket numbers.', keywords: ['queues', 'tokens', 'capacity', 'ticket format'] },
      { label: 'Finder', path: '/dashboard/seating', description: 'People type their name or number and see their table, room, bus or order.', keywords: ['table finder', 'exam', 'student', 'bus', 'tour', 'collect', 'pickup', 'ready', 'rsvp', 'replies', 'meals', 'allergies', 'kitchen', 'catering', 'seating', 'wedding', 'guest list', 'tables', 'banquet', 'event', 'seats'] },
      { label: 'Rooms and equipment', path: '/dashboard/settings/operations', tab: 'resources', description: 'Rooms, chairs and machines your services need.', keywords: ['rooms', 'chairs', 'equipment'] },
      { label: 'Waiting time alerts', path: '/dashboard/settings/sla', description: 'Tell your team when a wait runs too long.', keywords: ['sla', 'wait time', 'threshold'] },
    ],
  },
  {
    id: 'team',
    label: 'Team',
    scope: 'workspace',
    items: [
      { label: 'Team', path: '/dashboard/settings/team', tab: 'team', description: 'Invite people, choose what they can do and which branches they see.', keywords: ['users', 'members', 'membership', 'providers', 'invite', 'branches', 'suspend'] },
      { label: 'What each role can do', path: '/dashboard/settings/team', tab: 'roles', description: 'What owners, admins, receptionists and staff start with.', keywords: ['rbac', 'access'] },
      { label: 'My Desk layouts', path: '/dashboard/settings/team', tab: 'staff-view', description: 'Layouts for the My Desk screen.', keywords: ['my desk', 'widgets'] },
      { label: 'Single sign-on', path: '/dashboard/settings/sso', description: 'Your team signs in with their work account.', keywords: ['saml', 'oidc', 'okta', 'entra', 'login'] },
      { label: 'Security', path: '/dashboard/settings/team', tab: 'security', description: 'Where you are signed in, two-step sign-in and Google sign-in.', keywords: ['mfa', '2fa', 'password', 'sessions', 'devices'] },
    ],
  },
  {
    id: 'messaging',
    label: 'Messaging',
    scope: 'workspace',
    items: [
      { label: 'WhatsApp', path: '/dashboard/settings/integrations', tab: 'whatsapp', description: 'Connect your number and choose what the assistant answers.', keywords: ['whatsapp', 'chatbot', 'channels', 'providers', 'meta'] },
      { label: 'Email', path: '/dashboard/settings/integrations', tab: 'email', description: 'Who emails come from and how they look.', keywords: ['email', 'smtp', 'ses', 'domain', 'channels'] },
      { label: 'Messages', path: '/dashboard/settings/integrations', tab: 'matrix', description: 'Choose which messages customers get, how, and what they say.', keywords: ['notifications', 'communication matrix', 'templates', 'reminders', 'alerts', 'invoices', 'template studio'] },
      { label: 'Email news', path: '/dashboard/marketing', description: 'Write to customers who asked for your news.', keywords: ['marketing', 'newsletter', 'campaign', 'offers', 'broadcast', 'subscribers'] },
      { label: 'Message log', path: '/dashboard/settings/integrations', tab: 'analytics', description: 'Messages sent and whether they arrived.', keywords: ['analytics', 'delivery'] },
      { label: 'Lobby screen and voice', path: '/dashboard/settings/integrations', tab: 'announcements', description: 'What the TV shows and the voice that calls people.', keywords: ['tv', 'voice', 'speech', 'display'] },
      { label: 'Google', path: '/dashboard/settings/integrations', tab: 'google', description: 'Calendar, reviews and a booking button on Google Maps.', keywords: ['reviews', 'maps', 'calendar'] },
    ],
  },
  {
    id: 'payments',
    label: 'Payments',
    scope: 'workspace',
    items: [
      { label: 'Payments and tax', path: '/dashboard/settings/payments', description: 'How customers pay you, tax rates and invoice numbers.', keywords: ['gateway', 'invoice', 'tax', 'paystack', 'stripe'] },
    ],
  },
  {
    id: 'billing',
    label: 'Billing',
    scope: 'workspace',
    items: [
      { label: 'Your Qmova plan', path: '/dashboard/settings/billing', description: 'What you pay Qmova, your limits and receipts.', keywords: ['plan', 'subscription', 'upgrade'] },
    ],
  },
  {
    id: 'developer',
    label: 'Developer',
    scope: 'workspace',
    items: [
      { label: 'API keys and activity log', path: '/dashboard/settings/developer', description: 'Connect other software, and see who changed what.', keywords: ['api', 'token', 'audit'] },
      { label: 'Webhooks', path: '/dashboard/settings/integrations', tab: 'webhooks', description: 'Send events to your other systems.', keywords: ['events', 'callbacks'] },
    ],
  },
];

export function settingsItemHref(item: SettingsNavItem): string {
  return item.tab ? `${item.path}?tab=${item.tab}` : item.path;
}

/**
 * Settings groups with only the items this user may open. Groups left
 * empty are dropped. Items sharing a page share its access rule.
 */
export function getVisibleSettingsGroups(user: NavUser | null | undefined): SettingsNavGroup[] {
  return SETTINGS_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) => canAccessPath(user, item.path)),
  })).filter((g) => g.items.length > 0);
}

/** What most owners change. Everything else sits under Advanced. */
const ESSENTIAL_SETTINGS = [
  '/dashboard/settings/workspace',
  '/dashboard/settings/branch?tab=hours',
  '/dashboard/services',
  '/dashboard/settings/team?tab=team',
  '/dashboard/settings/alerts',
  '/dashboard/settings/integrations?tab=whatsapp',
  '/dashboard/settings/payments',
];

/** Branch settings open on the branch in use. */
export function scopedHref(item: ScopedSettingsItem, branchId?: string): string {
  const href = settingsItemHref(item);
  if (item.scope !== 'branch' || !branchId) return href;
  return `${href}${href.includes('?') ? '&' : '?'}locationId=${encodeURIComponent(branchId)}`;
}

export type ScopedSettingsItem = SettingsNavItem & { scope: SettingsNavGroup['scope'] };

/** The essentials in a fixed order, and the remaining groups without them. Nothing is dropped. */
export function splitSettings(groups: SettingsNavGroup[]): {
  essentials: ScopedSettingsItem[];
  advanced: SettingsNavGroup[];
} {
  const all = groups.flatMap((g) => g.items.map((item) => ({ ...item, scope: g.scope })));
  return {
    essentials: ESSENTIAL_SETTINGS.flatMap((href) => all.find((item) => settingsItemHref(item) === href) ?? []),
    advanced: groups
      .map((g) => ({ ...g, items: g.items.filter((i) => !ESSENTIAL_SETTINGS.includes(settingsItemHref(i))) }))
      .filter((g) => g.items.length > 0),
  };
}

/** Is `item` the active entry for the given pathname / `tab` query value? */
export function isSettingsItemActive(
  item: SettingsNavItem,
  pathname: string,
  tab?: string | null
): boolean {
  if (pathname !== item.path) return false;
  if (!item.tab) return true;
  const fallback = SETTINGS_DEFAULT_TABS[item.path];
  let current = tab || fallback;
  // legacy aliases accepted by the target pages
  if (item.path === '/dashboard/settings/team' && (current === 'staff' || current === 'on-ground')) current = 'team';
  if (item.path === '/dashboard/settings/integrations' && (current === 'channels')) current = 'whatsapp';
  if (item.path === '/dashboard/settings/integrations' && current === 'templates') current = 'matrix';
  return current === item.tab;
}

export function findActiveGroup(
  groups: SettingsNavGroup[],
  pathname: string,
  tab?: string | null
): SettingsNavGroup | undefined {
  // staff-view is a redirect alias to team?tab=staff-view
  const effectivePath = pathname === '/dashboard/settings/staff-view' ? '/dashboard/settings/team' : pathname;
  const effectiveTab = pathname === '/dashboard/settings/staff-view' ? 'staff-view' : tab;
  return groups.find((g) => g.items.some((i) => isSettingsItemActive(i, effectivePath, effectiveTab)));
}

// ---------------------------------------------------------------------------
// Primary sidebar: the 7 daily destinations
// ---------------------------------------------------------------------------

export interface PrimaryNavItem {
  id: string;
  label: string;
  href: string;
  icon: string;
  gKey: string;
  keywords?: string[];
  /** DOM id used by the dashboard tour. */
  tourId?: string;
}

export const PRIMARY_NAV: PrimaryNavItem[] = [
  { id: 'service-desk', label: 'Service Desk', href: '/dashboard/service-desk', icon: 'dashboard', gKey: 's', keywords: ['visits', 'queue', 'walk-in', 'live board'], tourId: 'tour-live-board-nav' },
  { id: 'appointments', label: 'Schedule', href: '/dashboard/appointments', icon: 'calendar_today', gKey: 'c', keywords: ['appointments', 'calendar', 'bookings'] },
  { id: 'inbox', label: 'Inbox', href: '/dashboard/inbox', icon: 'support_agent', gKey: 'i', keywords: ['whatsapp', 'messages', 'chat'] },
  { id: 'services', label: 'Services', href: '/dashboard/services', icon: 'services', gKey: 'j', keywords: ['services', 'offerings', 'journeys', 'flows', 'catalog', 'menu'], tourId: 'tour-services-nav' },
  { id: 'customers', label: 'Customers', href: '/dashboard/customers', icon: 'people', gKey: 'p', keywords: ['crm', 'people', 'clients'] },
  { id: 'payments', label: 'Payments', href: '/dashboard/payments', icon: 'payments', gKey: 'f', keywords: ['invoices', 'ledger', 'transactions', 'charges'] },
  { id: 'analytics', label: 'Analytics', href: '/dashboard/analytics', icon: 'analytics', gKey: 'a', keywords: ['reports', 'insights'] },
];

/** Primary items this user may open. STAFF get none: their home is My Desk. */
export function getPrimaryNav(user: NavUser | null | undefined): PrimaryNavItem[] {
  if (!user || user.role === 'STAFF') return [];
  return PRIMARY_NAV.filter((i) => canAccessPath(user, i.href));
}

// ---------------------------------------------------------------------------
// Dashboard pages / palette / go-to shortcuts
// ---------------------------------------------------------------------------

export interface PageEntry {
  id: string;
  label: string;
  href: string; // may contain ?tab=
  section: 'Navigate' | 'Settings' | 'Admin';
  /** `g` then this key. */
  gKey?: string;
  keywords?: string[];
  /** Entry only available to these roles (in addition to path access). */
  roles?: string[];
  /** Entry hidden from these roles (in addition to path access). */
  hideFromRoles?: string[];
}

export function getPageEntries(): PageEntry[] {
  const nav: PageEntry[] = [
    { id: 'dashboard', label: 'Dashboard', href: '/dashboard', section: 'Navigate', gKey: 'd', hideFromRoles: ['STAFF'] },
    { id: 'my-desk', label: 'My Desk', href: '/dashboard/my-desk', section: 'Navigate', gKey: 'h', keywords: ['staff', 'desk'] },
    ...PRIMARY_NAV.map((i): PageEntry => ({
      id: i.id,
      label: i.label,
      href: i.href,
      section: 'Navigate',
      gKey: i.gKey,
      keywords: i.keywords,
      hideFromRoles: ['STAFF'],
    })),
    { id: 'scan', label: 'Scan to check in', href: '/dashboard/scan', section: 'Navigate', gKey: 'k', keywords: ['scan', 'qr'], hideFromRoles: ['STAFF'] },
  ];

  const gKeys: Record<string, string> = {
    '/dashboard/settings/workspace': 'w',
    '/dashboard/settings/personal': 'u',
    '/dashboard/settings/operations?tab=locations': 'o',
    '/dashboard/settings/team?tab=team': 't',
    '/dashboard/settings/integrations?tab=whatsapp': 'e',
    '/dashboard/settings/payments': 'y',
    '/dashboard/settings/billing': 'b',
    '/dashboard/settings/developer': 'v',
  };

  const settings: PageEntry[] = [];
  for (const group of SETTINGS_GROUPS) {
    for (const item of group.items) {
      const href = settingsItemHref(item);
      settings.push({
        id: `settings:${group.id}:${item.tab || item.path.split('/').pop()}`,
        label: `${group.label}: ${item.label}`,
        href,
        section: 'Settings',
        gKey: gKeys[href],
        keywords: ['settings', ...(item.keywords || [])],
      });
    }
  }

  const admin: PageEntry[] = [
    { id: 'super-admin', label: 'Super Admin Portal', href: '/super-admin', section: 'Admin', roles: ['SUPER_ADMIN'], keywords: ['tenants', 'platform'] },
  ];

  return [...nav, ...settings, ...admin];
}

/** Entries the user can actually open (role + route access rules). */
export function getAccessibleEntries(user: NavUser | null | undefined): PageEntry[] {
  if (!user) return [];
  const role = user.role || '';
  return getPageEntries().filter((e) => {
    if (e.roles && !e.roles.includes(role)) return false;
    if (e.hideFromRoles && e.hideFromRoles.includes(role)) return false;
    const path = e.href.split('?')[0];
    if (path.startsWith('/super-admin')) return role === 'SUPER_ADMIN';
    return canAccessPath(user, path);
  });
}

/** Map of `g` second-key -> href for this user. */
export function getGotoMap(user: NavUser | null | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  for (const e of getAccessibleEntries(user)) {
    if (e.gKey && !map[e.gKey]) map[e.gKey] = e.href;
  }
  return map;
}

export interface ActionEntry {
  id: 'new-visit' | 'new-appointment';
  label: string;
  keywords: string[];
  /** page-access ids (any of) required, executives always allowed */
  requires: string[];
  /** single-key hint shown in help (informational) */
  hint?: string;
}

export const ACTION_ENTRIES: ActionEntry[] = [
  { id: 'new-visit', label: 'New visit', keywords: ['walk-in', 'check in', 'create', 'add'], requires: ['service-desk'] },
  { id: 'new-appointment', label: 'New appointment', keywords: ['booking', 'schedule', 'create', 'add'], requires: ['appointments'] },
];

export function getAccessibleActions(user: NavUser | null | undefined): ActionEntry[] {
  if (!user) return [];
  if (user.role === 'STAFF') return [];
  if (isExecutiveRole(user.role)) return ACTION_ENTRIES;
  const allowed = user.allowedPages || [];
  return ACTION_ENTRIES.filter((a) => a.requires.some((r) => allowed.includes(r)));
}

/** Simple, predictable palette filter + ranking. */
export function filterPaletteItems<T extends { label: string; keywords?: string[] }>(items: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  const terms = q.split(/\s+/);
  const scored: { item: T; score: number; idx: number }[] = [];
  items.forEach((item, idx) => {
    const label = item.label.toLowerCase();
    const hay = `${label} ${(item.keywords || []).join(' ').toLowerCase()}`;
    if (!terms.every((t) => hay.includes(t))) return;
    let score = 0;
    if (label.startsWith(q)) score += 3;
    else if (label.includes(q)) score += 2;
    else score += 1;
    scored.push({ item, score, idx });
  });
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scored.map((s) => s.item);
}
