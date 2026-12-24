import React from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import SettingsLayout from '@/components/SettingsLayout';
import { useLocation } from '@/components/LocationContext';
import { BranchSettings } from '@/components/settings/BranchSettings';
import { fetchApi } from '@/lib/api';
import { Button, EmptyState, Spinner } from '@/components/ui';

/** Settings of one branch. Branch comes from `?locationId=`, else the header's branch. */
export default function BranchSettingsPage() {
  const router = useRouter();
  const { activeLocationId, allowedLocations } = useLocation();
  const { data: all, isLoading } = useQuery<AnyFixMe[] | null>({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
  });

  const allowedIds = new Set(allowedLocations.map((l: AnyFixMe) => l.id));
  const locations = (all ?? []).filter((l: AnyFixMe) => allowedIds.size === 0 || allowedIds.has(l.id));
  const queryId = typeof router.query.locationId === 'string' ? router.query.locationId : null;
  const wantedId =
    queryId ||
    (activeLocationId && activeLocationId !== 'all' ? activeLocationId : null) ||
    (locations.length === 1 ? locations[0].id : null);
  const location = locations.find((l: AnyFixMe) => l.id === wantedId);
  const section = typeof router.query.tab === 'string' ? router.query.tab : null;

  const pick = (id: string) =>
    router.replace({ pathname: router.pathname, query: { ...router.query, locationId: id } }, undefined, {
      shallow: true,
    });

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (locations.length === 0) {
    return (
      <EmptyState
        icon={<MapPin />}
        title="No branches yet"
        description="Create a branch first, then set its hours and messages here."
        action={
          <Button size="sm" onClick={() => router.push('/dashboard/settings/operations?tab=locations&edit=new')}>
            Create branch
          </Button>
        }
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-on-surface">
            {location ? location.name : 'Pick a branch'}
          </h1>
          <p className="text-xs text-on-surface-variant">
            {location ? 'These settings apply to this branch only.' : 'Branch settings apply to one branch at a time.'}
          </p>
        </div>
        {locations.length > 1 && (
          <label className="flex items-center gap-2 text-xs text-on-surface-variant">
            Branch
            <select
              value={location?.id ?? ''}
              onChange={(e) => pick(e.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-2 text-sm text-on-surface"
            >
              {!location && <option value="">Choose…</option>}
              {locations.map((l: AnyFixMe) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {location ? (
        <BranchSettings location={location} section={section} />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {locations.map((l: AnyFixMe) => (
            <button
              key={l.id}
              type="button"
              onClick={() => pick(l.id)}
              className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-surface-container-low"
            >
              <MapPin className="size-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-on-surface">{l.name}</span>
                <span className="block truncate text-xs text-on-surface-variant">
                  {[l.address, l.city].filter(Boolean).join(', ') || l.timezone}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

BranchSettingsPage.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <SettingsLayout>
      <Head>
        <title>Branch settings | Qmova</title>
      </Head>
      {page}
    </SettingsLayout>
  );
};
