import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import {
  AppWindow,
  ChevronRight,
  Clock,
  CornerDownLeft,
  FileCog,
  Layers,
  Search,
  SlidersHorizontal,
  ToggleLeft,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { fetchApi } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { canAccessPath } from '@/lib/navigation';
import {
  buildDynamicEntitySearchItems,
  clearRecentSettings,
  getVisibleSettingsSearchItems,
  loadRecentSettings,
  recordRecentSetting,
  resolveSettingsNavigationTarget,
  searchSettings,
  type RecentSettingEntry,
  type SettingsEntryKind,
  type SettingsSearchResult,
  type TextRange,
} from '@/lib/settings-search';

interface SettingsSearchBoxProps {
  onNavigate?: () => void;
}

const KIND_META: Record<
  SettingsEntryKind,
  { label: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  modal: { label: 'Modal', Icon: AppWindow },
  toggle: { label: 'Toggle', Icon: ToggleLeft },
  setting: { label: 'Setting', Icon: SlidersHorizontal },
  section: { label: 'Section', Icon: Layers },
  page: { label: 'Page', Icon: FileCog },
};

function HighlightedText({
  text,
  ranges,
}: {
  text: string;
  ranges: TextRange[];
}) {
  if (!ranges.length) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((r, idx) => {
    const start = Math.max(cursor, r.start);
    const end = Math.min(text.length, r.end);
    if (start > cursor) {
      parts.push(<span key={`t-${idx}`}>{text.slice(cursor, start)}</span>);
    }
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
  if (cursor < text.length) {
    parts.push(<span key="tail">{text.slice(cursor)}</span>);
  }
  return <>{parts}</>;
}

/**
 * VS Code-inspired live quick search for Settings.
 * Renders floating Quick Pick results via a portal so sidebar `overflow-hidden` never clips it.
 */
export function SettingsSearchBox({ onNavigate }: SettingsSearchBoxProps) {
  const router = useRouter();
  const { user } = useAuth();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentEntries, setRecentEntries] = useState<RecentSettingEntry[]>(() =>
    loadRecentSettings((path) => canAccessPath(user, path)),
  );
  const [anchorRect, setAnchorRect] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const canAccessOperations = canAccessPath(user, '/dashboard/settings/operations');
  const { data: liveServices = [] } = useQuery<AnyFixMe[] | null>({
    queryKey: ['services'],
    queryFn: () => fetchApi<AnyFixMe[]>('/service'),
    enabled: Boolean(user && canAccessOperations),
    staleTime: 60000,
  });
  const { data: liveLocations = [] } = useQuery<AnyFixMe[] | null>({
    queryKey: ['locations'],
    queryFn: () => fetchApi<AnyFixMe[]>('/location'),
    enabled: Boolean(user && canAccessOperations),
    staleTime: 60000,
  });

  const visibleItems = useMemo(() => {
    const staticItems = getVisibleSettingsSearchItems((path) => canAccessPath(user, path));
    const entityItems = canAccessOperations
      ? buildDynamicEntitySearchItems({
          services: Array.isArray(liveServices) ? liveServices : [],
          locations: Array.isArray(liveLocations) ? liveLocations : [],
        })
      : [];
    return [...entityItems, ...staticItems];
  }, [user, canAccessOperations, liveServices, liveLocations]);

  const trimmedQuery = query.trim();
  const matches = useMemo(
    () => (trimmedQuery ? searchSettings(visibleItems, trimmedQuery, 12) : []),
    [visibleItems, trimmedQuery],
  );

  const recentResults: SettingsSearchResult[] = useMemo(
    () =>
      recentEntries.map((r) => ({
        item: {
          id: r.id,
          title: r.title,
          kind: r.kind,
          breadcrumb: r.breadcrumb,
          path: r.path,
          href: r.href,
          meta: r.meta,
          entityType: r.entityType,
        },
        score: 0,
        titleMatches: [],
        matchedTypo: false,
      })),
    [recentEntries],
  );

  const showingRecent = !trimmedQuery;
  const displayedResults: SettingsSearchResult[] = showingRecent ? recentResults : matches;
  const isEmptyMatch = Boolean(trimmedQuery) && matches.length === 0;
  const clampedActive =
    displayedResults.length > 0 ? Math.min(activeIndex, displayedResults.length - 1) : -1;

  const measureAnchor = useCallback(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxWidth = Math.max(240, vw - 24);
    const width = Math.min(Math.max(rect.width, 320), maxWidth);
    const centeredLeft = rect.left + (rect.width - width) / 2;
    const left = Math.max(12, Math.min(centeredLeft, vw - width - 12));
    const top = rect.bottom + 6;
    const maxHeight = Math.max(200, Math.min(370, vh - top - 16));
    setAnchorRect({ top, left, width, maxHeight });
  }, []);

  const openPanel = useCallback(() => {
    measureAnchor();
    setRecentEntries(loadRecentSettings((path) => canAccessPath(user, path)));
    setOpen(true);
  }, [measureAnchor, user]);

  // Keep popup anchored cleanly on viewport resize
  useEffect(() => {
    if (!open) return;
    const onResize = () => measureAnchor();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open, measureAnchor]);

  // Press `/` inside Settings (outside inputs) to jump to Settings Search
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
      openPanel();
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [openPanel]);

  // Close when clicking outside search input and popup portal
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (popupRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  // Ensure highlighted item stays scrolled into view
  useEffect(() => {
    if (!open || clampedActive < 0 || !popupRef.current) return;
    const activeEl = popupRef.current.querySelector<HTMLElement>(
      `[data-option-index="${clampedActive}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, clampedActive]);

  const handleSelect = (res: SettingsSearchResult) => {
    const { href, sectionHint } = resolveSettingsNavigationTarget(res.item, trimmedQuery);
    recordRecentSetting({
      id: res.item.id,
      title: res.item.title,
      kind: res.item.kind,
      breadcrumb: res.item.breadcrumb,
      path: res.item.path,
      href,
      meta: sectionHint || res.item.meta,
      entityType: res.item.entityType,
    });
    setRecentEntries(loadRecentSettings((path) => canAccessPath(user, path)));
    setOpen(false);
    router.push(href);
    onNavigate?.();
  };

  const handleClearRecent = (e: React.MouseEvent) => {
    e.stopPropagation();
    clearRecentSettings();
    setRecentEntries([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      openPanel();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (displayedResults.length > 0) {
        setActiveIndex((i) => (i + 1) % displayedResults.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (displayedResults.length > 0) {
        setActiveIndex((i) => (i - 1 + displayedResults.length) % displayedResults.length);
      }
    } else if (e.key === 'Enter' && open && clampedActive >= 0) {
      e.preventDefault();
      handleSelect(displayedResults[clampedActive]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (query) {
        setQuery('');
        setActiveIndex(0);
      } else {
        setOpen(false);
        inputRef.current?.blur();
      }
    }
  };

  const activeOptionId =
    open && clampedActive >= 0 ? `${listboxId}-opt-${clampedActive}` : undefined;

  return (
    <div ref={containerRef} className="shrink-0 border-b border-sidebar-border px-2.5 py-2">
      <div
        className={cn(
          'flex h-8 items-center gap-1.5 rounded-lg border bg-surface-container-lowest px-2.5 transition-colors',
          open
            ? 'border-primary ring-2 ring-ring/25'
            : 'border-input hover:border-outline',
        )}
      >
        <Search className="size-3.5 shrink-0 text-outline" strokeWidth={1.75} aria-hidden />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search settings"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          placeholder="Search settings…"
          value={query}
          onFocus={openPanel}
          onClick={openPanel}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
            if (!open) openPanel();
          }}
          onKeyDown={handleKeyDown}
          className="min-w-0 flex-1 bg-transparent text-[0.8125rem] text-on-surface placeholder:text-outline outline-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveIndex(0);
              inputRef.current?.focus();
            }}
            aria-label="Clear settings search"
            className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            <X className="size-3" />
          </button>
        ) : (
          <kbd
            title="Press / to search settings"
            className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[0.6875rem] leading-none text-outline"
          >
            /
          </kbd>
        )}
      </div>

      {open &&
        anchorRect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popupRef}
            id={listboxId}
            role="listbox"
            aria-label="Settings search results"
            style={{
              position: 'fixed',
              top: anchorRect.top,
              left: anchorRect.left,
              width: anchorRect.width,
              maxHeight: anchorRect.maxHeight,
            }}
            className="z-[150] flex flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl"
          >
            {/* Status Bar */}
            <div className="flex shrink-0 items-center justify-between border-b border-border bg-muted/40 px-3 py-1.5 text-[0.6875rem] text-on-surface-variant">
              <span className="flex items-center gap-1.5 truncate">
                {showingRecent ? (
                  <>
                    <Clock className="size-3 shrink-0 text-outline" aria-hidden />
                    <span>
                      {recentResults.length > 0 ? 'Previously visited' : 'Recent settings'}
                    </span>
                  </>
                ) : isEmptyMatch ? (
                  <span className="truncate">
                    No matching settings for{' '}
                    <strong className="text-on-surface">&ldquo;{trimmedQuery}&rdquo;</strong>
                  </span>
                ) : (
                  <span>
                    <strong className="font-semibold text-on-surface">{matches.length}</strong>{' '}
                    {matches.length === 1 ? 'match' : 'matches'}
                  </span>
                )}
              </span>

              <div className="flex shrink-0 items-center gap-2">
                {showingRecent && recentResults.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearRecent}
                    className="cursor-pointer text-[0.6875rem] font-medium text-on-surface-variant hover:text-on-surface"
                  >
                    Clear
                  </button>
                )}
                <span className="hidden items-center gap-1 sm:inline-flex">
                  <kbd className="rounded border border-border bg-card px-1 py-0.5 font-mono text-[0.625rem]">↑↓</kbd>
                  <kbd className="rounded border border-border bg-card px-1 py-0.5 font-mono text-[0.625rem]">↵</kbd>
                  <kbd className="rounded border border-border bg-card px-1 py-0.5 font-mono text-[0.625rem]">Esc</kbd>
                </span>
              </div>
            </div>

            {/* Results List */}
            <div className="min-h-0 flex-1 overflow-y-auto p-1 space-y-0.5">
              {displayedResults.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-on-surface-variant">
                  {showingRecent
                    ? 'Visited settings and edited service modals will appear here for quick reopening.'
                    : 'Try searching by timing, price, location, service name, or channel.'}
                </div>
              ) : (
                displayedResults.map((res, idx) => {
                  const active = idx === clampedActive;
                  const { label: kindLabel, Icon } = KIND_META[res.item.kind];
                  const { sectionHint } = showingRecent
                    ? { sectionHint: undefined }
                    : resolveSettingsNavigationTarget(res.item, trimmedQuery);
                  const badgeLabel =
                    res.item.entityType === 'service'
                      ? 'Service Modal'
                      : res.item.entityType === 'location'
                        ? 'Location Modal'
                        : kindLabel;

                  return (
                    <button
                      key={`${res.item.id}-${res.item.href}`}
                      id={`${listboxId}-opt-${idx}`}
                      data-option-index={idx}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelect(res)}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors',
                        active
                          ? 'bg-info-soft text-on-surface ring-1 ring-primary/30'
                          : 'hover:bg-surface-container/70',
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
                        {/* Primary row: Highlighted Title + Kind/Modal Chip */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[0.8125rem] font-medium leading-tight text-on-surface">
                            <HighlightedText text={res.item.title} ranges={res.titleMatches} />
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
                              {badgeLabel}
                            </span>
                            {active && (
                              <CornerDownLeft className="size-3 text-primary" aria-hidden />
                            )}
                          </div>
                        </div>

                        {/* Secondary compact trail without duplicating the title */}
                        <div className="mt-0.5 flex items-center gap-1 truncate text-[0.6875rem] leading-tight text-on-surface-variant">
                          {res.item.breadcrumb.map((part, pIdx) => (
                            <React.Fragment key={`${res.item.id}-bc-${pIdx}`}>
                              {pIdx > 0 && <ChevronRight className="size-2.5 shrink-0 text-outline" aria-hidden />}
                              <span className="truncate">{part}</span>
                            </React.Fragment>
                          ))}
                          {res.item.meta && (
                            <>
                              <span className="text-outline">·</span>
                              <span className="truncate text-on-surface-variant/90">{res.item.meta}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

