import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronLeft, MapPin, Search, X } from 'lucide-react';
import AdminLayout from './AdminLayout';
import { useAuth } from './AuthContext';
import { useLocation } from './LocationContext';
import { fetchApi } from '../lib/api';
import {
  getVisibleSettingsGroups,
  isSettingsItemActive,
  settingsItemHref,
  scopedHref,
  splitSettings,
  type ScopedSettingsItem,
  type SettingsNavItem,
} from '../lib/navigation';
import { spotlightSettingById } from '../lib/settings-highlight';
import { findSettingsPageItemForRoute, recordRecentSetting } from '../lib/settings-search';
import { cn } from '../lib/utils';

interface SettingsLayoutProps {
  children: React.ReactNode;
  pageTitle?: string;
  pageSubtitle?: string;
  hideNavTabs?: boolean;
  hideHeader?: boolean;
  headerAction?: React.ReactNode;
  noPadding?: boolean;
}

export default function SettingsLayout({
  children,
  pageTitle = 'Settings',
  hideNavTabs = false,
  headerAction = null,
  noPadding = false,
}: SettingsLayoutProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { activeLocationId } = useLocation();
  const [navFilter, setNavFilter] = useState('');

  const groups = useMemo(() => getVisibleSettingsGroups(user), [user]);
  const tab = typeof router.query.tab === 'string' ? router.query.tab : null;
  const highlight = typeof router.query.highlight === 'string' ? router.query.highlight : null;
  const isHub = router.pathname === '/dashboard/settings';
  const isStaff = user?.role === 'STAFF';
  const showSidebar = !hideNavTabs && !isStaff && groups.length > 0;

  const { data: locations } = useQuery<Array<{ id: string; name: string }> | null>({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
    enabled: showSidebar,
    staleTime: 5 * 60 * 1000,
  });

  const branch =
    activeLocationId && activeLocationId !== 'all'
      ? locations?.find((l) => l.id === activeLocationId)
      : locations?.length === 1
        ? locations[0]
        : undefined;

  useEffect(() => {
    const pageItem = findSettingsPageItemForRoute(router.pathname, tab);
    if (pageItem) {
      recordRecentSetting({
        id: pageItem.id,
        title: pageItem.title,
        kind: pageItem.kind,
        breadcrumb: pageItem.breadcrumb,
        path: pageItem.path,
        href: pageItem.href,
      });
    }
  }, [router.pathname, tab]);

  useEffect(() => {
    if (!highlight) return;
    return spotlightSettingById(highlight);
  }, [highlight, router.asPath]);

  const effectivePath =
    router.pathname === '/dashboard/settings/staff-view' ? '/dashboard/settings/team' : router.pathname;
  const effectiveTab =
    router.pathname === '/dashboard/settings/staff-view' ? 'staff-view' : tab;

  const displayTitle =
    pageTitle === 'Settings'
      ? groups
          .flatMap((g) => g.items)
          .find((i) => isSettingsItemActive(i, effectivePath, effectiveTab))?.label || 'Settings'
      : pageTitle;

  // For screen readers: the visible title sits in the bar above. Some pages have their own.
  const ownTitle = /^\/dashboard\/settings(\/lines(\/\[id\])?|\/branch)?$/.test(router.pathname);
  const title = !ownTitle && <h1 className="sr-only">{displayTitle}</h1>;

  const filteredGroups = useMemo(() => {
    const q = navFilter.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (i) =>
            i.label.toLowerCase().includes(q) ||
            (i.description || '').toLowerCase().includes(q) ||
            (i.keywords || []).some((k) => k.toLowerCase().includes(q)) ||
            g.label.toLowerCase().includes(q),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, navFilter]);

  const filtering = navFilter.trim() !== '';
  const { essentials, advanced } = useMemo(() => splitSettings(groups), [groups]);
  const [advancedOpen, setAdvancedOpen] = useState<boolean | null>(null);
  // Opens by itself when the current page lives there.
  const showAdvanced =
    advancedOpen ??
    advanced.some((g) => g.items.some((i) => isSettingsItemActive(i, effectivePath, effectiveTab)));
  const navProps = {
    branchId: branch?.id,
    isActive: (item: SettingsNavItem) => isSettingsItemActive(item, effectivePath, effectiveTab),
  };

  return (
    <AdminLayout
      pageTitle={displayTitle}
      settingsMode
      settingsNavGroups={groups}
      settingsHeaderAction={headerAction}
      hideSettingsTabs={hideNavTabs}
      noPadding={noPadding || showSidebar}
    >
      {showSidebar ? (
        <div className="flex h-full min-h-0 flex-1 w-full overflow-hidden">
          <aside
            aria-label="Settings navigation"
            className="hidden lg:flex h-full w-[264px] shrink-0 flex-col border-r border-border bg-card overflow-hidden"
          >
            <div className="shrink-0 space-y-2 border-b border-border bg-card p-3">
              <div className="flex flex-col gap-0.5">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[0.8125rem] font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                >
                  <ChevronLeft className="size-3.5" aria-hidden />
                  Back to dashboard
                </Link>
                {!isHub && (
                  <Link
                    href="/dashboard/settings"
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-outline transition-colors hover:bg-surface-container hover:text-on-surface"
                  >
                    All Settings
                  </Link>
                )}
              </div>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-outline"
                  aria-hidden
                />
                <input
                  type="search"
                  value={navFilter}
                  onChange={(e) => setNavFilter(e.target.value)}
                  placeholder="Filter settings..."
                  aria-label="Filter settings navigation"
                  className="h-9 w-full rounded-lg border border-border bg-surface-container-low pl-8 pr-7 text-[0.8125rem] text-on-surface placeholder:text-outline outline-none transition-colors focus:border-primary/50 focus:bg-card"
                />
                {navFilter && (
                  <button
                    type="button"
                    onClick={() => setNavFilter('')}
                    aria-label="Clear filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </div>

            <nav className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-4">
              {filteredGroups.length === 0 ? (
                <p className="px-2 py-4 text-center text-xs text-on-surface-variant">
                  No matching settings.
                </p>
              ) : (
                <>
                  {!filtering && essentials.length > 0 && <NavGroup label="Used most" items={essentials} {...navProps} />}
                  {!filtering && advanced.length > 0 && (
                    <button
                      type="button"
                      aria-expanded={showAdvanced}
                      onClick={() => setAdvancedOpen(!showAdvanced)}
                      className="flex min-h-9 w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                    >
                      More settings
                      <ChevronDown className={cn('size-4 transition-transform', showAdvanced && 'rotate-180')} aria-hidden />
                    </button>
                  )}
                  {(filtering ? filteredGroups : showAdvanced ? advanced : []).map((group) => (
                    <NavGroup
                      key={group.id}
                      label={group.scope === 'branch' && branch ? branch.name : group.label}
                      items={group.items.map((item) => ({ ...item, scope: group.scope }))}
                      {...navProps}
                    />
                  ))}
                </>
              )}
            </nav>
          </aside>

          <div
            className={cn(
              'min-w-0 flex-1 h-full overflow-y-auto w-full',
              !noPadding && 'p-5 sm:p-6 lg:p-8',
            )}
          >
            {headerAction && (
              <div className="mb-4 flex items-center justify-end">{headerAction}</div>
            )}
            <div className="w-full">
              {title}
              {children}
            </div>
          </div>
        </div>
      ) : (
        <div className="w-full">
          {headerAction && (
            <div className="mb-4 flex items-center justify-end">{headerAction}</div>
          )}
          <div className="w-full">
            {title}
            {children}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

function NavGroup({
  label,
  items,
  branchId,
  isActive,
}: {
  label: string;
  items: ScopedSettingsItem[];
  branchId?: string;
  isActive: (item: SettingsNavItem) => boolean;
}) {
  return (
    <div className="space-y-1">
      <p className="flex items-center gap-1.5 px-3 text-xs font-semibold text-on-surface-variant">
        {items.every((i) => i.scope === 'branch') && <MapPin className="size-3 text-primary shrink-0" aria-hidden />}
        <span className="truncate">{label}</span>
      </p>
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = isActive(item);
          return (
            <li key={settingsItemHref(item)}>
              <Link
                href={scopedHref(item, branchId)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-9 items-center rounded-lg px-3 py-2 text-sm transition-colors',
                  active
                    ? 'bg-primary/10 font-semibold text-info'
                    : 'font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
                )}
              >
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
