import {
  canAccessPath,
  getAccessibleActions,
  getAccessibleEntries,
  type ActionEntry,
  type NavUser,
} from './navigation.ts';
import {
  buildDynamicEntitySearchItems,
  getVisibleSettingsSearchItems,
  resolveSettingsNavigationTarget,
  scoreSearchableItem,
  type SearchableItemBase,
  type SettingsSearchItem,
  type TextRange,
} from './settings-search.ts';

export type GlobalSearchScope = 'all' | 'pages' | 'settings' | 'actions' | 'records';

export type GlobalEntryKind =
  | 'action'
  | 'record'
  | 'modal'
  | 'page'
  | 'setting'
  | 'toggle'
  | 'section';

export interface GlobalSearchItem extends SearchableItemBase {
  kind: GlobalEntryKind;
  scope: Exclude<GlobalSearchScope, 'all'>;
  href?: string;
  gKey?: string;
  meta?: string;
  actionId?: ActionEntry['id'];
  entityType?: 'service' | 'location' | 'queue' | 'flow' | 'visit' | 'action';
  /** Raw visit/ticket payload so clicking a visit opens the visit drawer in place. */
  visitPayload?: AnyFixMe;
  /** Opens URL in a new tab (e.g. Global TV Display). */
  external?: boolean;
}

export interface GlobalSearchResult {
  item: GlobalSearchItem;
  score: number;
  titleMatches: TextRange[];
  matchedTypo: boolean;
  matchedSemantic?: boolean;
}

const GLOBAL_KIND_PRIORITY: Record<GlobalEntryKind, number> = {
  action: 30,
  record: 27,
  modal: 25,
  page: 20,
  toggle: 16,
  setting: 14,
  section: 10,
};

const PAGE_METADATA: Record<string, { keywords: string[]; description: string }> = {
  dashboard: {
    keywords: ['home', 'overview', 'main'],
    description: 'Workspace home and operational landing view',
  },
  'my-desk': {
    keywords: ['station', 'staff', 'desk', 'counter'],
    description: 'Dedicated staff station and assigned queue cards',
  },
  'service-desk': {
    keywords: ['visits', 'walk-in', 'triage', 'reception', 'patient flow', 'queue', 'serve'],
    description: 'Live customer arrival pool and stage pipeline',
  },
  scan: {
    keywords: ['qr', 'barcode', 'verify', 'check-in', 'checkin', 'scanner', 'pass'],
    description: 'Scan QR passes or look up by ticket ID or phone',
  },
  queues: {
    keywords: ['waitlist', 'line', 'counters', 'ticket', 'token', 'qr poster'],
    description: 'Manage active queues, capacity, and self-check-in QR boards',
  },
  services: {
    keywords: ['offerings', 'flows', 'workflow', 'stages', 'pipeline', 'steps', 'builder', 'journeys'],
    description: 'Manage services, pricing, capacity, and multi-step visit flows',
  },
  journeys: {
    keywords: ['flows', 'workflow', 'stages', 'pipeline', 'steps', 'builder', 'services'],
    description: 'Configure multi-step customer execution stages per service',
  },
  appointments: {
    keywords: ['schedule', 'calendar', 'bookings', 'time', 'slots', 'operating hours'],
    description: 'Day, week, and month calendar for bookings and staff lanes',
  },
  people: {
    keywords: ['customers', 'crm', 'clients', 'visitors', 'reviews', 'ratings', 'history'],
    description: 'Visit timeline, feedback ratings, and customer profiles',
  },
  payments: {
    keywords: ['invoices', 'ledger', 'revenue', 'transactions', 'charges', 'refunds', 'money'],
    description: 'Revenue ledger, tax breakdowns, invoices, and settlements',
  },
  inbox: {
    keywords: ['whatsapp', 'messages', 'chat', 'conversations', 'support', 'replies'],
    description: 'Two-way WhatsApp and customer care inbox',
  },
  analytics: {
    keywords: ['reports', 'insights', 'metrics', 'charts', 'sla', 'csat', 'csv export'],
    description: 'Throughput, wait times, SLA breaches, and branch performance',
  },
  'super-admin': {
    keywords: ['platform', 'tenants', 'admin'],
    description: 'Platform tenant management portal',
  },
};

function settingsItemToGlobal(s: SettingsSearchItem): GlobalSearchItem {
  return {
    id: `gs:${s.id}`,
    title: s.title,
    kind: s.kind,
    scope: s.kind === 'modal' && s.entityType ? 'records' : 'settings',
    breadcrumb: s.breadcrumb,
    href: s.href,
    keywords: s.keywords,
    description: s.description,
    popular: s.popular,
    meta: s.meta,
    entityType:
      s.entityType === 'service' || s.entityType === 'location' || s.entityType === 'action'
        ? s.entityType
        : undefined,
  };
}

/** Build the unified global search index (actions, pages, deep settings, and cached live records). */
export function buildGlobalSearchItems({
  user,
  serviceDeskLabel,
  services = [],
  locations = [],
  queues = [],
  flows = [],
  visits = [],
}: {
  user: NavUser | null | undefined;
  serviceDeskLabel?: string;
  services?: readonly AnyFixMe[];
  locations?: readonly AnyFixMe[];
  queues?: readonly AnyFixMe[];
  flows?: readonly AnyFixMe[];
  visits?: readonly AnyFixMe[];
}): GlobalSearchItem[] {
  if (!user) return [];
  const items: GlobalSearchItem[] = [];
  const role = user.role || '';

  // 1. Modal & Quick Actions
  for (const act of getAccessibleActions(user)) {
    items.push({
      id: `act:${act.id}`,
      title: act.label,
      kind: 'action',
      scope: 'actions',
      breadcrumb: ['Actions'],
      keywords: act.keywords,
      actionId: act.id,
      meta: 'Quick Action',
    });
  }

  if (canAccessPath(user, '/dashboard/scan') || canAccessPath(user, '/dashboard/service-desk')) {
    items.push({
      id: 'act:display-picker',
      title: 'Digital Signage & Lobby TVs',
      kind: 'page',
      scope: 'pages',
      breadcrumb: ['Workspace'],
      href: '/dashboard/display-picker',
      keywords: ['tv', 'display', 'signage', 'screen', 'monitor', 'lobby'],
      meta: 'TV Displays',
    });
  }

  if (role === 'OWNER' || role === 'ADMIN' || role === 'SUPER_ADMIN') {
    items.push({
      id: 'act:setup-guide',
      title: 'Workspace Setup Guide',
      kind: 'page',
      scope: 'pages',
      breadcrumb: ['Workspace'],
      href: '/dashboard/setup-guide',
      keywords: ['onboarding', 'checklist', 'getting started', 'setup'],
      meta: 'Checklist',
    });
  }

  // 2. Navigation Pages (with G+key chord badges and rich metadata)
  const navEntries = getAccessibleEntries(user, { serviceDeskLabel }).filter(
    (e) => e.section !== 'Settings',
  );
  for (const entry of navEntries) {
    const metaInfo = PAGE_METADATA[entry.id];
    items.push({
      id: `page:${entry.id}`,
      title: entry.label,
      kind: 'page',
      scope: 'pages',
      breadcrumb: [entry.section === 'Admin' ? 'Platform' : 'Workspace'],
      href: entry.href,
      gKey: entry.gKey,
      keywords: [...(entry.keywords || []), ...(metaInfo?.keywords || [])],
      description: metaInfo?.description,
    });
  }

  // 3. Full Settings Index (pages, sections, fields, toggles, and modal actions)
  const visibleSettings = getVisibleSettingsSearchItems((path) => canAccessPath(user, path));
  for (const s of visibleSettings) {
    items.push(settingsItemToGlobal(s));
  }

  // 4. Live Workspace Entities (Services, Locations, Queues, Journeys)
  if (canAccessPath(user, '/dashboard/settings/operations')) {
    const entitySettings = buildDynamicEntitySearchItems({ services, locations });
    for (const es of entitySettings) {
      items.push({
        ...settingsItemToGlobal(es),
        scope: 'records',
      });
    }
  }

  if (canAccessPath(user, '/dashboard/settings/lines')) {
    for (const q of queues) {
      if (!q?.id || !q?.name) continue;
      items.push({
        id: `entity:queue:${q.id}`,
        title: q.name,
        kind: 'record',
        scope: 'records',
        entityType: 'queue',
        breadcrumb: ['Settings', 'Lines & Tickets'],
        href: `/dashboard/settings/lines/${encodeURIComponent(q.id)}`,
        meta: q.location?.name ? `${q.location.name} · Queue` : 'Queue',
        keywords: ['queue', 'line', 'counter', 'qr', q.status || '', q.location?.name || ''].filter(
          Boolean,
        ),
      });
    }
  }

  if (canAccessPath(user, '/dashboard/services')) {
    for (const f of flows) {
      if (!f?.id || !f?.name) continue;
      const stageCount = Array.isArray(f.steps) ? f.steps.length : 0;
      items.push({
        id: `entity:flow:${f.id}`,
        title: f.name,
        kind: 'record',
        scope: 'records',
        entityType: 'flow',
        breadcrumb: ['Services', 'Visit Flow'],
        href: f.serviceId
          ? `/dashboard/services/${encodeURIComponent(f.serviceId)}?tab=flow`
          : '/dashboard/services',
        meta: stageCount > 0 ? `${stageCount} ${stageCount === 1 ? 'stage' : 'stages'}` : 'Visit flow stages',
        keywords: ['visit flow', 'flow', 'workflow', 'stages', 'steps', 'journey', f.description || ''].filter(Boolean),
      });
    }
  }

  // 5. Live Visits / Tickets / Customers from search query
  for (const v of visits) {
    if (!v?.id) continue;
    const customerName = v.customerName || v.customer?.name || 'Guest Visitor';
    const tokenTag = v.displayId || v.tokenNumber;
    const svcName = v.service?.name || v.serviceName || '';
    const phone = v.customerPhone || v.phone || '';
    items.push({
      id: `entity:visit:${v.id}`,
      title: tokenTag ? `${customerName} (#${tokenTag})` : customerName,
      kind: 'record',
      scope: 'records',
      entityType: 'visit',
      breadcrumb: ['Records', 'Visits & Tickets'],
      meta: [svcName, phone, v.currentState || v.status].filter(Boolean).join(' · ') || 'Visit Dossier',
      keywords: [
        customerName,
        tokenTag ? String(tokenTag) : '',
        phone,
        svcName,
        v.currentState || '',
        'ticket',
        'visit',
        'customer',
      ].filter(Boolean),
      visitPayload: v,
    });
  }

  return items;
}

/** Score and filter global search items by scope and query with fuzzy, typo, and semantic matching. */
export function searchGlobalWorkspace(
  items: readonly GlobalSearchItem[],
  query: string,
  scope: GlobalSearchScope = 'all',
  limit = 16,
): GlobalSearchResult[] {
  const scoped = scope === 'all' ? items : items.filter((i) => i.scope === scope);
  const q = query.trim();

  if (!q) {
    return scoped.slice(0, limit).map((item) => ({
      item,
      score: 0,
      titleMatches: [],
      matchedTypo: false,
    }));
  }

  const results: GlobalSearchResult[] = [];
  for (const item of scoped) {
    const scored = scoreSearchableItem(item, q, GLOBAL_KIND_PRIORITY[item.kind]);
    if (scored) {
      results.push({
        item: scored.item,
        score: scored.score,
        titleMatches: scored.titleMatches,
        matchedTypo: scored.matchedTypo,
        matchedSemantic: scored.matchedSemantic,
      });
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.title.localeCompare(b.item.title);
  });

  return results.slice(0, limit);
}

/** Resolve final URL / section hint when launching a global search item (e.g. Service -> Timing & Availability tab). */
export function resolveGlobalTarget(
  item: GlobalSearchItem,
  query: string,
): { href?: string; sectionHint?: string } {
  if (!item.href) return {};
  if (item.entityType === 'service') {
    return resolveSettingsNavigationTarget(
      {
        id: item.id,
        title: item.title,
        kind: 'modal',
        entityType: 'service',
        breadcrumb: item.breadcrumb,
        path: '/dashboard/services',
        href: item.href,
      },
      query,
    );
  }
  return { href: item.href };
}

export const GLOBAL_RECENT_STORAGE_KEY = 'qmova_global_recent_v1';
export const MAX_GLOBAL_RECENT = 8;

export interface RecentGlobalEntry {
  id: string;
  title: string;
  kind: GlobalEntryKind;
  scope: Exclude<GlobalSearchScope, 'all'>;
  breadcrumb: string[];
  href?: string;
  gKey?: string;
  meta?: string;
  entityType?: GlobalSearchItem['entityType'];
  visitedAt: number;
}

export function loadGlobalRecent(): RecentGlobalEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GLOBAL_RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is RecentGlobalEntry => Boolean(r && r.id && r.title && r.href))
      .slice(0, MAX_GLOBAL_RECENT);
  } catch {
    return [];
  }
}

export function recordGlobalRecent(entry: Omit<RecentGlobalEntry, 'visitedAt'>): void {
  if (typeof window === 'undefined' || !entry.href) return;
  try {
    const existing = loadGlobalRecent();
    const next: RecentGlobalEntry[] = [
      { ...entry, visitedAt: Date.now() },
      ...existing.filter((e) => e.id !== entry.id && e.href !== entry.href),
    ].slice(0, MAX_GLOBAL_RECENT);
    window.localStorage.setItem(GLOBAL_RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function clearGlobalRecent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GLOBAL_RECENT_STORAGE_KEY);
  } catch {
    // ignore
  }
}
