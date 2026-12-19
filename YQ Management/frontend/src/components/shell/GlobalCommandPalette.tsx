import React, { useEffect, useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AppWindow,
  ChevronRight,
  Clock,
  CornerDownLeft,
  FileCog,
  LayoutGrid,
  Layers,
  Loader2,
  Search,
  SlidersHorizontal,
  Ticket,
  ToggleLeft,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { fetchApi } from '@/lib/api';
import { canAccessPath, type ActionEntry, type NavUser } from '@/lib/navigation';
import {
  buildGlobalSearchItems,
  clearGlobalRecent,
  loadGlobalRecent,
  recordGlobalRecent,
  resolveGlobalTarget,
  searchGlobalWorkspace,
  type GlobalEntryKind,
  type GlobalSearchItem,
  type GlobalSearchResult,
  type GlobalSearchScope,
  type RecentGlobalEntry,
} from '@/lib/global-search';
import type { TextRange } from '@/lib/settings-search';
import { Dialog, DialogDescription, DialogTitle } from '../ui/dialog';

const SCOPE_OPTIONS: { id: GlobalSearchScope; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pages', label: 'Pages' },
  { id: 'settings', label: 'Settings' },
  { id: 'actions', label: 'Actions' },
  { id: 'records', label: 'Records' },
];

const KIND_META: Record<
  GlobalEntryKind,
  { label: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  action: { label: 'Action', Icon: Zap },
  record: { label: 'Record', Icon: Ticket },
  modal: { label: 'Modal', Icon: AppWindow },
  page: { label: 'Page', Icon: LayoutGrid },
  toggle: { label: 'Toggle', Icon: ToggleLeft },
  setting: { label: 'Setting', Icon: SlidersHorizontal },
  section: { label: 'Section', Icon: Layers },
};

function badgeLabelForItem(item: GlobalSearchItem): string {
  if (item.entityType === 'service') return 'Service Modal';
  if (item.entityType === 'location') return 'Location Modal';
  if (item.entityType === 'queue') return 'Queue';
  if (item.entityType === 'flow') return 'Visit Flow';
  if (item.entityType === 'visit') return 'Visit';
  return KIND_META[item.kind].label;
}

function HighlightedText({ text, ranges }: { text: string; ranges: TextRange[] }) {
  if (!ranges.length) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((r, idx) => {
    const start = Math.max(cursor, r.start);
    const end = Math.min(text.length, r.end);
    if (start > cursor) parts.push(<span key={`t-${idx}`}>{text.slice(cursor, start)}</span>);
    if (end > start) {
      parts.push(
        <mark
          key={`m-${idx}`}
          className="rounded-xs bg-primary/15 px-0.5 font-semibold text-primary"
        >
          {text.slice(start, end)}
        </mark>,
      );
      cursor = end;
    }
  });
  if (cursor < text.length) parts.push(<span key="tail">{text.slice(cursor)}</span>);
  return <>{parts}</>;
}

function KbdChip({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[1.25rem] items-center justify-center rounded border border-border bg-card px-1 py-0.5 font-mono text-[0.625rem] font-semibold leading-none text-outline">
      {children}
    </kbd>
  );
}

export interface GlobalCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: NavUser | null | undefined;
  serviceDeskLabel?: string;
  onNavigate: (href: string, external?: boolean) => void;
  onRunAction: (actionId: ActionEntry['id']) => void;
  onOpenVisit: (visit: AnyFixMe) => void;
}

function PaletteContent({
  onOpenChange,
  user,
  serviceDeskLabel,
  onNavigate,
  onRunAction,
  onOpenVisit,
}: Omit<GlobalCommandPaletteProps, 'open'>) {
  const uid = useId();
  const listId = `${uid}-listbox`;
  const optionId = (i: number) => `${uid}-opt-${i}`;

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [scope, setScope] = useState<GlobalSearchScope>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentEntries, setRecentEntries] = useState<RecentGlobalEntry[]>(() => loadGlobalRecent());

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 180);
    return () => window.clearTimeout(t);
  }, [query]);

  const canOps = Boolean(user && canAccessPath(user, '/dashboard/settings/operations'));
  const canQueues = Boolean(user && canAccessPath(user, '/dashboard/settings/lines'));
  const canServices = Boolean(user && canAccessPath(user, '/dashboard/services'));
  const canVisits = Boolean(
    user &&
      (canAccessPath(user, '/dashboard/customers') ||
        canAccessPath(user, '/dashboard/service-desk')),
  );

  const { data: liveServices = [] } = useQuery<AnyFixMe[] | null>({
    queryKey: ['services'],
    queryFn: () => fetchApi<AnyFixMe[]>('/service'),
    enabled: canOps,
    staleTime: 60000,
  });
  const { data: liveLocations = [] } = useQuery<AnyFixMe[] | null>({
    queryKey: ['locations'],
    queryFn: () => fetchApi<AnyFixMe[]>('/location'),
    enabled: canOps,
    staleTime: 60000,
  });
  const { data: liveQueues = [] } = useQuery<AnyFixMe[] | null>({
    queryKey: ['queues', 'all'],
    queryFn: () => fetchApi<AnyFixMe[]>('/queue'),
    enabled: canQueues,
    staleTime: 60000,
  });
  const { data: liveFlows = [] } = useQuery<AnyFixMe[] | null>({
    queryKey: ['service-flows'],
    queryFn: () => fetchApi<AnyFixMe[]>('/service-flows'),
    enabled: canServices,
    staleTime: 60000,
  });

  const shouldSearchVisits =
    canVisits && debouncedQuery.length >= 2 && (scope === 'all' || scope === 'records');

  const { data: visitSearchData, isFetching: visitsFetching } = useQuery<AnyFixMe>({
    queryKey: ['global-visit-search', debouncedQuery],
    queryFn: () =>
      fetchApi<AnyFixMe>(
        `/visits?scope=records&search=${encodeURIComponent(debouncedQuery)}&limit=6`,
      ),
    enabled: shouldSearchVisits,
    staleTime: 15000,
  });

  const visitRows = useMemo(() => {
    if (!shouldSearchVisits || !visitSearchData) return [];
    if (Array.isArray(visitSearchData)) return visitSearchData;
    if (Array.isArray(visitSearchData.data)) return visitSearchData.data;
    if (Array.isArray(visitSearchData.visits)) return visitSearchData.visits;
    return [];
  }, [shouldSearchVisits, visitSearchData]);

  const catalog = useMemo(
    () =>
      buildGlobalSearchItems({
        user,
        serviceDeskLabel,
        services: Array.isArray(liveServices) ? liveServices : [],
        locations: Array.isArray(liveLocations) ? liveLocations : [],
        queues: Array.isArray(liveQueues) ? liveQueues : [],
        flows: Array.isArray(liveFlows) ? liveFlows : [],
        visits: visitRows,
      }),
    [user, serviceDeskLabel, liveServices, liveLocations, liveQueues, liveFlows, visitRows],
  );

  const trimmedQuery = query.trim();
  const isSearching = Boolean(trimmedQuery);

  const searchResults = useMemo(
    () => (isSearching ? searchGlobalWorkspace(catalog, trimmedQuery, scope, 16) : []),
    [catalog, trimmedQuery, scope, isSearching],
  );

  // When query is empty: show Previously Visited (when scope is All) + Quick Actions / scoped items
  const idleSections = useMemo(() => {
    if (isSearching) return null;

    if (scope === 'all') {
      const recents: GlobalSearchResult[] = recentEntries.slice(0, 6).map((r) => ({
        item: {
          id: r.id,
          title: r.title,
          kind: r.kind,
          scope: r.scope,
          breadcrumb: r.breadcrumb,
          href: r.href,
          gKey: r.gKey,
          meta: r.meta,
          entityType: r.entityType,
        },
        score: 0,
        titleMatches: [],
        matchedTypo: false,
      }));
      const actions = catalog
        .filter((i) => i.scope === 'actions')
        .slice(0, 4)
        .map((item) => ({ item, score: 0, titleMatches: [], matchedTypo: false }));
      const corePages =
        recents.length === 0
          ? catalog
              .filter((i) => i.scope === 'pages')
              .slice(0, 6)
              .map((item) => ({ item, score: 0, titleMatches: [], matchedTypo: false }))
          : [];
      return { recents, actions, scoped: corePages };
    }

    const scoped = catalog
      .filter((i) => i.scope === scope)
      .slice(0, 12)
      .map((item) => ({ item, score: 0, titleMatches: [], matchedTypo: false }));
    return { recents: [], actions: [], scoped };
  }, [isSearching, scope, recentEntries, catalog]);

  const flatOptions: GlobalSearchResult[] = useMemo(() => {
    if (isSearching) return searchResults;
    if (!idleSections) return [];
    return [...idleSections.recents, ...idleSections.actions, ...idleSections.scoped];
  }, [isSearching, searchResults, idleSections]);

  const clampedActive =
    flatOptions.length > 0 ? Math.min(activeIndex, flatOptions.length - 1) : -1;

  useEffect(() => {
    if (clampedActive < 0) return;
    document.getElementById(optionId(clampedActive))?.scrollIntoView({ block: 'nearest' });
  });

  const handleSelect = (res: GlobalSearchResult) => {
    const item = res.item;
    onOpenChange(false);

    if (item.actionId) {
      onRunAction(item.actionId);
      return;
    }
    if (item.entityType === 'visit' && item.visitPayload) {
      onOpenVisit(item.visitPayload);
      return;
    }

    const { href, sectionHint } = resolveGlobalTarget(item, trimmedQuery);
    if (!href) return;

    recordGlobalRecent({
      id: item.id,
      title: item.title,
      kind: item.kind,
      scope: item.scope,
      breadcrumb: item.breadcrumb,
      href,
      gKey: item.gKey,
      meta: sectionHint || item.meta,
      entityType: item.entityType,
    });
    setRecentEntries(loadGlobalRecent());
    onNavigate(href, item.external);
  };

  const handleClearRecent = (e: React.MouseEvent) => {
    e.stopPropagation();
    clearGlobalRecent();
    setRecentEntries([]);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const n = flatOptions.length;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (n) setActiveIndex((i) => (i + 1) % n);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (n) setActiveIndex((i) => (i - 1 + n) % n);
        break;
      case 'Tab': {
        e.preventDefault();
        const curIdx = SCOPE_OPTIONS.findIndex((s) => s.id === scope);
        const dir = e.shiftKey ? -1 : 1;
        const nextScope =
          SCOPE_OPTIONS[(curIdx + dir + SCOPE_OPTIONS.length) % SCOPE_OPTIONS.length].id;
        setScope(nextScope);
        setActiveIndex(0);
        break;
      }
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        if (n) setActiveIndex(n - 1);
        break;
      case 'Enter':
        e.preventDefault();
        if (clampedActive >= 0 && flatOptions[clampedActive]) {
          handleSelect(flatOptions[clampedActive]);
        }
        break;
    }
  };

  const renderRow = (res: GlobalSearchResult, flatIdx: number) => {
    const active = flatIdx === clampedActive;
    const { item } = res;
    const { Icon } = KIND_META[item.kind] || { Icon: FileCog };
    const badge = badgeLabelForItem(item);
    const { sectionHint } = isSearching ? resolveGlobalTarget(item, trimmedQuery) : { sectionHint: undefined };

    return (
      <button
        key={`${item.id}-${item.href || flatIdx}`}
        id={optionId(flatIdx)}
        type="button"
        role="option"
        aria-selected={active}
        onMouseMove={() => {
          if (activeIndex !== flatIdx) setActiveIndex(flatIdx);
        }}
        onClick={() => handleSelect(res)}
        className={cn(
          'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors',
          active ? 'bg-info-soft text-on-surface ring-1 ring-primary/30' : 'hover:bg-surface-container/70',
        )}
      >
        <span
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-md border',
            active
              ? 'border-primary/30 bg-card text-primary'
              : 'border-border bg-muted/40 text-on-surface-variant',
          )}
        >
          <Icon className="size-3.5" aria-hidden />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[0.8125rem] font-medium leading-tight text-on-surface">
              <HighlightedText text={item.title} ranges={res.titleMatches} />
              {sectionHint && (
                <span className="ml-1.5 text-[0.6875rem] font-normal text-primary">
                  · {sectionHint}
                </span>
              )}
            </span>

            <div className="flex shrink-0 items-center gap-1">
              {res.matchedTypo && (
                <span className="rounded bg-warning-soft px-1 py-0.5 text-[0.625rem] font-medium leading-none text-warning">
                  Closest
                </span>
              )}
              {res.matchedSemantic && !res.matchedTypo && (
                <span className="rounded bg-info-soft px-1 py-0.5 text-[0.625rem] font-medium leading-none text-primary">
                  Intent
                </span>
              )}
              <span className="rounded border border-border bg-card px-1.5 py-0.5 text-[0.625rem] font-medium leading-none text-on-surface-variant">
                {badge}
              </span>
              {item.gKey && (
                <span className="hidden items-center gap-0.5 sm:inline-flex" aria-hidden>
                  <KbdChip>G</KbdChip>
                  <KbdChip>{item.gKey.toUpperCase()}</KbdChip>
                </span>
              )}
              {active && <CornerDownLeft className="size-3 text-primary" aria-hidden />}
            </div>
          </div>

          <div className="mt-0.5 flex items-center gap-1 truncate text-[0.6875rem] leading-tight text-on-surface-variant">
            {item.breadcrumb.map((part, pIdx) => (
              <React.Fragment key={`${item.id}-bc-${pIdx}`}>
                {pIdx > 0 && <ChevronRight className="size-2.5 shrink-0 text-outline" aria-hidden />}
                <span className="truncate">{part}</span>
              </React.Fragment>
            ))}
            {item.meta && (
              <>
                <span className="text-outline">·</span>
                <span className="truncate text-on-surface-variant/90">{item.meta}</span>
              </>
            )}
          </div>
        </div>
      </button>
    );
  };

  let runningIndex = 0;

  return (
    <>
      <DialogTitle className="sr-only">Workspace search</DialogTitle>
      <DialogDescription className="sr-only">
        Search workspace pages, settings, services, visit flows, queues, customer visits, and actions.
      </DialogDescription>

      {/* Search Bar */}
      <div className="flex items-center gap-2 border-b border-border px-3.5">
        <Search className="size-4 shrink-0 text-outline" strokeWidth={1.75} aria-hidden />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded={true}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={clampedActive >= 0 ? optionId(clampedActive) : undefined}
          aria-label="Search workspace"
          placeholder="Search pages, services, customers, settings, or actions…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
          className="h-11 min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-outline"
        />
        {visitsFetching && <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" aria-hidden />}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveIndex(0);
            }}
            aria-label="Clear search"
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            <X className="size-3.5" />
          </button>
        )}
        <KbdChip>Esc</KbdChip>
      </div>

      {/* Compact Scope Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-1.5">
        <div role="tablist" aria-label="Search scope" className="flex flex-wrap items-center gap-1">
          {SCOPE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={scope === opt.id}
              onClick={() => {
                setScope(opt.id);
                setActiveIndex(0);
              }}
              className={cn(
                'cursor-pointer rounded-md px-2 py-0.5 text-[0.6875rem] font-medium transition-colors',
                scope === opt.id
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <span className="hidden items-center gap-1 text-[0.6875rem] text-on-surface-variant sm:inline-flex">
          <KbdChip>Tab</KbdChip>
          <span>scope</span>
          <span className="mx-0.5 text-outline">·</span>
          <KbdChip>↑↓</KbdChip>
          <KbdChip>↵</KbdChip>
        </span>
      </div>

      {/* Results List */}
      <div id={listId} role="listbox" aria-label="Search results" className="max-h-[54vh] overflow-y-auto p-1.5">
        {isSearching ? (
          searchResults.length > 0 ? (
            <div className="space-y-0.5">
              {searchResults.map((res) => renderRow(res, runningIndex++))}
            </div>
          ) : (
            <div className="px-4 py-8 text-center text-xs text-on-surface-variant">
              {visitsFetching
                ? `Searching workspace and tickets for “${trimmedQuery}”…`
                : `No matching pages, settings, services, or records for “${trimmedQuery}”.`}
            </div>
          )
        ) : (
          <div className="space-y-2">
            {idleSections && idleSections.recents.length > 0 && (
              <div>
                <div className="flex items-center justify-between px-2.5 pb-1 pt-0.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-outline">
                  <span className="flex items-center gap-1.5">
                    <Clock className="size-3" aria-hidden />
                    Previously visited
                  </span>
                  <button
                    type="button"
                    onClick={handleClearRecent}
                    className="cursor-pointer font-medium normal-case tracking-normal text-on-surface-variant hover:text-on-surface"
                  >
                    Clear
                  </button>
                </div>
                <div className="space-y-0.5">
                  {idleSections.recents.map((res) => renderRow(res, runningIndex++))}
                </div>
              </div>
            )}

            {idleSections && idleSections.actions.length > 0 && (
              <div>
                <div className="px-2.5 pb-1 pt-0.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-outline">
                  Quick Actions
                </div>
                <div className="space-y-0.5">
                  {idleSections.actions.map((res) => renderRow(res, runningIndex++))}
                </div>
              </div>
            )}

            {idleSections && idleSections.scoped.length > 0 && (
              <div>
                <div className="px-2.5 pb-1 pt-0.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-outline">
                  {scope === 'all' ? 'Navigate' : SCOPE_OPTIONS.find((s) => s.id === scope)?.label}
                </div>
                <div className="space-y-0.5">
                  {idleSections.scoped.map((res) => renderRow(res, runningIndex++))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div role="status" aria-live="polite" className="sr-only">
        {flatOptions.length} {flatOptions.length === 1 ? 'result' : 'results'}
      </div>
    </>
  );
}

export function GlobalCommandPalette({
  open,
  onOpenChange,
  ...rest
}: GlobalCommandPaletteProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      aria-label="Workspace search"
      data-kbd-dialog=""
      className="max-w-xl self-start mt-[10vh] p-0 overflow-hidden"
    >
      {open && <PaletteContent onOpenChange={onOpenChange} {...rest} />}
    </Dialog>
  );
}

