import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  CreditCard,
  KeyRound,
  Layers,
  MapPin,
  MessageSquare,
  Receipt,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  isSettingsItemActive,
  settingsItemHref,
  type SettingsNavGroup,
} from '@/lib/navigation';
import { SettingsSearchBox } from './SettingsSearchBox';

interface SettingsSidebarProps {
  groups: SettingsNavGroup[];
  pathname: string;
  activeTab: string | null;
  backHref: string;
  onNavigate?: () => void;
  onCloseMobile?: () => void;
}

function GroupIcon({ groupId }: { groupId: string }) {
  const cls = 'size-3.5 text-outline shrink-0';
  switch (groupId) {
    case 'organization':
      return <Building2 className={cls} strokeWidth={1.75} aria-hidden />;
    case 'branches':
      return <MapPin className={cls} strokeWidth={1.75} aria-hidden />;
    case 'offerings':
      return <Layers className={cls} strokeWidth={1.75} aria-hidden />;
    case 'team':
      return <Users className={cls} strokeWidth={1.75} aria-hidden />;
    case 'messaging':
      return <MessageSquare className={cls} strokeWidth={1.75} aria-hidden />;
    case 'payments':
      return <CreditCard className={cls} strokeWidth={1.75} aria-hidden />;
    case 'billing':
      return <Receipt className={cls} strokeWidth={1.75} aria-hidden />;
    case 'developer':
      return <KeyRound className={cls} strokeWidth={1.75} aria-hidden />;
    default:
      return null;
  }
}

/** Dedicated left settings sidebar (replaces stacked multi-row horizontal tab bars). */
export function SettingsSidebar({
  groups,
  pathname,
  activeTab,
  backHref,
  onNavigate,
  onCloseMobile,
}: SettingsSidebarProps) {
  const effectivePath =
    pathname === '/dashboard/settings/staff-view'
      ? '/dashboard/settings/team'
      : pathname;
  const effectiveTab =
    pathname === '/dashboard/settings/staff-view' ? 'staff-view' : activeTab;

  return (
    <div className="flex h-full w-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Top back bar */}
      <div className="flex h-header-h shrink-0 items-center justify-between border-b border-sidebar-border px-4">
        <Link
          href={backHref}
          onClick={onNavigate}
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-[0.8125rem] font-medium text-on-surface-variant transition-colors hover:bg-sidebar-accent hover:text-on-surface"
        >
          <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden />
          <span>Back to Workspace</span>
        </Link>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close settings menu"
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-sidebar-accent hover:text-on-surface md:hidden cursor-pointer"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Top Quick Search */}
      <SettingsSearchBox onNavigate={onNavigate} />

      {/* Scrollable grouped links */}
      <nav aria-label="Settings navigation" className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {groups.map((group) => (
          <div key={group.id} className="space-y-1">
            <div className="flex items-center gap-1.5 px-2.5 pb-1">
              <GroupIcon groupId={group.id} />
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-outline">
                {group.label}
              </p>
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isSettingsItemActive(item, effectivePath, effectiveTab);
                const href = settingsItemHref(item);
                return (
                  <Link
                    key={`${item.path}-${item.tab || 'default'}`}
                    href={href}
                    onClick={onNavigate}
                    className={cn(
                      'flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[0.8125rem] leading-5 transition-colors',
                      active
                        ? 'bg-info-soft font-semibold text-primary'
                        : 'font-medium text-on-surface-variant hover:bg-sidebar-accent hover:text-on-surface',
                    )}
                  >
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}

