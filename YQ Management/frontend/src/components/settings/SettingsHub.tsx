import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { useLocation } from '@/components/LocationContext';
import { SettingsSearchBox } from '@/components/shell/SettingsSearchBox';
import { Badge } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import {
  getVisibleSettingsGroups,
  scopedHref,
  settingsItemHref,
  splitSettings,
  type ScopedSettingsItem,
} from '@/lib/navigation';
import { getSettingsStatus } from '@/lib/settings-status';
import { cn } from '@/lib/utils';

/** Settings landing page: one search box, the essentials, and everything else under Advanced. */
export function SettingsHub() {
  const router = useRouter();
  const { user } = useAuth();
  const { activeLocationId } = useLocation();
  const { essentials, advanced } = splitSettings(getVisibleSettingsGroups(user));
  const [opened, setOpened] = useState<boolean | null>(null);
  // Older links to the branch settings point at something that now sits under Advanced.
  const open = opened ?? (router.query.scope === 'branch' || essentials.length === 0);

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    staleTime: 5 * 60 * 1000,
  });
  const { data: locations } = useQuery<AnyFixMe[] | null>({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
  });
  const branch =
    activeLocationId && activeLocationId !== 'all'
      ? locations?.find((l) => l.id === activeLocationId)
      : locations?.length === 1
        ? locations[0]
        : undefined;

  const rows = (items: ScopedSettingsItem[]) => (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {items.map((item) => {
        const href = settingsItemHref(item);
        const status = getSettingsStatus(href, { tenant, location: branch });
        return (
          <li key={href}>
            <Link
              href={scopedHref(item, branch?.id)}
              className="flex min-h-14 items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-surface-container-low"
            >
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block text-[0.9375rem] font-medium text-on-surface">{item.label}</span>
                {item.description && (
                  <span className="block text-[0.8125rem] text-on-surface-variant">{item.description}</span>
                )}
              </span>
              {status && (
                <Badge tone={status === 'Active' ? 'success' : 'neutral'} size="sm">
                  {status}
                </Badge>
              )}
              <ChevronRight className="size-4 shrink-0 text-outline" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="space-y-3">
        <h1 className="text-headline-md font-semibold text-on-surface">Settings</h1>
        <SettingsSearchBox />
      </div>

      {essentials.length > 0 && (
        <section aria-labelledby="settings-essentials" className="space-y-2">
          <h2 id="settings-essentials" className="text-sm font-semibold text-on-surface">
            Essentials
          </h2>
          {rows(essentials)}
        </section>
      )}

      {advanced.length > 0 && (
        <section aria-labelledby="settings-advanced" className="space-y-4">
          <h2 id="settings-advanced">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpened(!open)}
              className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-3 text-left transition-colors hover:bg-surface-container-low"
            >
              <span className="space-y-0.5">
                <span className="block text-[0.9375rem] font-medium text-on-surface">Advanced</span>
                <span className="block text-[0.8125rem] font-normal text-on-surface-variant">
                  Branches, lines, roles, message templates, billing and more
                </span>
              </span>
              <ChevronDown
                className={cn('size-4 shrink-0 text-outline transition-transform', open && 'rotate-180')}
                aria-hidden
              />
            </button>
          </h2>
          {open &&
            advanced.map((group) => (
              <section key={group.id} aria-labelledby={`settings-group-${group.id}`} className="space-y-2">
                <h3 id={`settings-group-${group.id}`} className="text-sm font-semibold text-on-surface-variant">
                  {group.scope === 'branch' && branch ? branch.name : group.label}
                </h3>
                {rows(group.items.map((item) => ({ ...item, scope: group.scope })))}
              </section>
            ))}
        </section>
      )}
    </div>
  );
}
