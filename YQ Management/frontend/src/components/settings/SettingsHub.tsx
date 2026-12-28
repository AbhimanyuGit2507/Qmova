import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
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

/** Settings landing page: one search box, what most owners change, then everything else by subject. */
export function SettingsHub() {
  const { user } = useAuth();
  const { activeLocationId } = useLocation();
  const { essentials, advanced } = splitSettings(getVisibleSettingsGroups(user));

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
            Used most
          </h2>
          {rows(essentials)}
        </section>
      )}

      {advanced.map((group) => (
        <section key={group.id} aria-labelledby={`settings-group-${group.id}`} className="space-y-2">
          <h2 id={`settings-group-${group.id}`} className="text-sm font-semibold text-on-surface">
            {group.scope === 'branch' && branch ? branch.name : group.label}
          </h2>
          {rows(group.items.map((item) => ({ ...item, scope: group.scope })))}
        </section>
      ))}
    </div>
  );
}
