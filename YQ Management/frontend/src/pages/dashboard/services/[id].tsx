import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import AdminLayout from '@/components/AdminLayout';
import { Button, Notice, Skeleton } from '@/components/ui';
import { OfferingStudio, STUDIO_TABS, type StudioTab } from '@/components/offering/OfferingStudio';
import type { PolicyList } from '@/components/offering/offering-model';
import type { JourneyFlow } from '@/types/journey';
import { fetchApi } from '@/lib/api';

const LEAVE_MESSAGE = 'You have unsaved changes. Leave without saving?';

/** Older links used these section names. */
const LEGACY_TAB: Record<string, StudioTab> = {
  stages: 'flow',
  payments: 'basics',
  rules: 'availability',
};

function tabFrom(raw: unknown): StudioTab {
  const t = typeof raw === 'string' ? raw : '';
  if (STUDIO_TABS.some((x) => x.value === t)) return t as StudioTab;
  return LEGACY_TAB[t] ?? 'basics';
}

/** Service Studio: create (`/dashboard/services/new`) or edit one service. */
export default function ServiceStudioPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : undefined;
  const isNew = id === 'new';
  const tab = tabFrom(router.query.tab ?? router.query.section);

  const serviceQuery = useQuery<({ id?: string; name?: string } & Record<string, unknown>) | null>({
    queryKey: ['service', id],
    queryFn: () => fetchApi(`/service/${id}`),
    enabled: Boolean(id) && !isNew,
    retry: false,
  });
  const flowQuery = useQuery<JourneyFlow | null>({
    queryKey: ['service-flow', 'by-service', id],
    queryFn: async () => (await fetchApi(`/service-flows/by-service/${id}`)) ?? null,
    enabled: Boolean(id) && !isNew,
  });
  const policyQuery = useQuery<PolicyList | null>({
    queryKey: ['cancellation-policies'],
    queryFn: async () => (await fetchApi('/cancellation-policies').catch(() => null)) ?? null,
  });
  const locationsQuery = useQuery<Array<{ id: string; name: string } & Record<string, unknown>> | null>({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
  });
  const locations = Array.isArray(locationsQuery.data) ? locationsQuery.data : [];

  // Unsaved-changes guard for in-app navigation and tab close.
  const dirtyRef = React.useRef(false);
  const onDirtyChange = React.useCallback((d: boolean) => {
    dirtyRef.current = d;
  }, []);
  React.useEffect(() => {
    let confirmed = false;
    const leaving = (url: string) =>
      dirtyRef.current && !confirmed && url.split('?')[0] !== router.asPath.split('?')[0];
    // Links: ask before Next.js starts navigating, so cancelling is clean.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || a.origin !== window.location.origin) return;
      if (!leaving(a.pathname + a.search)) return;
      if (window.confirm(LEAVE_MESSAGE)) confirmed = true;
      else {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    // Fallback for programmatic navigation: Next.js aborts when this listener throws.
    const onRoute = (url: string) => {
      if (!leaving(url) || window.confirm(LEAVE_MESSAGE)) return;
      const err = Object.assign(new Error('Navigation cancelled: unsaved service changes'), { cancelled: true });
      router.events.emit('routeChangeError', err, url, { shallow: false });
      throw err;
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) e.preventDefault();
    };
    document.addEventListener('click', onClick, true);
    router.events.on('routeChangeStart', onRoute);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('click', onClick, true);
      router.events.off('routeChangeStart', onRoute);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [router]);

  const setTab = (next: StudioTab) => {
    const query: Record<string, string | string[] | undefined> = { ...router.query, tab: next };
    delete query.section;
    router.replace({ pathname: router.pathname, query }, undefined, { shallow: true });
  };

  const loading =
    !id ||
    locationsQuery.isLoading ||
    policyQuery.isLoading ||
    (!isNew && (serviceQuery.isLoading || flowQuery.isLoading));
  const name = isNew ? 'New service' : serviceQuery.data?.name || 'Service';

  return (
    <AdminLayout pageTitle={name} pageSubtitle="Details, payments, visit flow, booking page and availability">
      <Head>
        <title>{`${name} | Services`}</title>
      </Head>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
        <div>
          <Link
            href="/dashboard/services"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg text-sm font-medium text-on-surface-variant outline-none hover:text-on-surface focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <ArrowLeft className="size-4" aria-hidden /> Services
          </Link>
          <h1 className="text-xl font-semibold text-on-surface">{name}</h1>
        </div>

        {loading ? (
          <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading service">
            <Skeleton className="h-11" />
            <Skeleton className="h-24" />
            <Skeleton className="h-48" />
          </div>
        ) : !isNew && (serviceQuery.isError || !serviceQuery.data) ? (
          <Notice
            tone="danger"
            title="Could not load this service"
            action={
              <Button type="button" size="sm" variant="outline" onClick={() => serviceQuery.refetch()}>
                Try again
              </Button>
            }
          >
            It may have been deleted, or your connection dropped.
          </Notice>
        ) : (
          <>
            {locations.length === 0 && (
              <Notice
                tone="warning"
                title="Add a location first"
                action={
                  <Link href="/dashboard/settings/operations?tab=locations" className="text-sm font-semibold underline">
                    Go to locations
                  </Link>
                }
              >
                A service belongs to a location.
              </Notice>
            )}
            <OfferingStudio
              key={id}
              service={isNew ? null : serviceQuery.data}
              flow={isNew ? null : flowQuery.data ?? null}
              policies={policyQuery.data ?? null}
              locations={locations}
              tab={tab}
              onTabChange={setTab}
              onDirtyChange={onDirtyChange}
              onCreated={(newId) => {
                dirtyRef.current = false;
                router.replace({ pathname: router.pathname, query: { id: newId, tab } });
              }}
            />
          </>
        )}
      </div>
    </AdminLayout>
  );
}
