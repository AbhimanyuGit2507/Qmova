import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, MapPin } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { useLocation } from '@/components/LocationContext';
import { SettingsSearchBox } from '@/components/shell/SettingsSearchBox';
import { Badge } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { getVisibleSettingsGroups, settingsItemHref } from '@/lib/navigation';
import { getSettingsStatus } from '@/lib/settings-status';
import { cn } from '@/lib/utils';

type Scope = 'branch' | 'workspace';

/** Settings landing page: one search box, a Branch / Workspace toggle and plain rows. */
export function SettingsHub() {
  const router = useRouter();
  const { user } = useAuth();
  const { activeLocationId } = useLocation();
  const scope: Scope = router.query.scope === 'branch' ? 'branch' : 'workspace';

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
    staleTime: 5 * 60 * 1000,
  });
  const { data: locations } = useQuery<AnyFixMe[] | null>({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
    enabled: scope === 'branch',
  });
  const branch =
    activeLocationId && activeLocationId !== 'all'
      ? locations?.find((l) => l.id === activeLocationId)
      : locations?.length === 1
        ? locations[0]
        : undefined;

  const groups = getVisibleSettingsGroups(user).filter((g) => g.scope === scope);
  const hasBranchItems = getVisibleSettingsGroups(user).some((g) => g.scope === 'branch');

  const setScope = (next: Scope) =>
    router.replace({ pathname: router.pathname, query: next === 'branch' ? { scope: next } : {} }, undefined, {
      shallow: true,
    });

  const branchCount = getVisibleSettingsGroups(user)
    .filter((g) => g.scope === 'branch')
    .reduce((n, g) => n + g.items.length, 0);
  const workspaceCount = getVisibleSettingsGroups(user)
    .filter((g) => g.scope === 'workspace')
    .reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="space-y-3">
        <h1 className="text-headline-md font-semibold text-on-surface">Settings</h1>
        <SettingsSearchBox />
      </div>

      {hasBranchItems && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Settings scope" className="inline-flex rounded-lg border border-border bg-surface-container-low p-0.5">
            {(['workspace', 'branch'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={scope === s}
                onClick={() => setScope(s)}
                className={cn(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors',
                  scope === s ? 'bg-card text-on-surface shadow-sm' : 'text-on-surface-variant hover:text-on-surface',
                )}
              >
                <span>{s === 'workspace' ? 'Workspace' : 'Branch'}</span>
                <span className="rounded-full bg-surface-container px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-on-surface-variant">
                  {s === 'workspace' ? workspaceCount : branchCount}
                </span>
              </button>
            ))}
          </div>
          {scope === 'branch' ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
              <MapPin className="size-3.5 text-primary" />
              {branch ? branch.name : 'Pick a branch in the header, or on the next screen'}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setScope('branch')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <MapPin className="size-3.5" aria-hidden />
              Hours, GPS check-in &amp; smart rules are under Branch
            </button>
          )}
        </div>
      )}

      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`settings-group-${group.id}`} className="space-y-2">
          <h2 id={`settings-group-${group.id}`} className="text-label-caps text-on-surface-variant">
            {group.label}
          </h2>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {group.items.map((item) => {
              const href = settingsItemHref(item);
              const status = getSettingsStatus(href, { tenant, location: branch });
              const target =
                group.scope === 'branch' && branch ? `${href}&locationId=${encodeURIComponent(branch.id)}` : href;
              return (
                <li key={href}>
                  <Link
                    href={target}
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
        </section>
      ))}
    </div>
  );
}
