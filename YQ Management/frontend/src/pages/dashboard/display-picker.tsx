import Head from 'next/head';
import Link from 'next/link';
import { Copy, ExternalLink, Megaphone, Tv } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import AdminLayout from '../../components/AdminLayout';
import { useAuth } from '../../components/AuthContext';
import { Button, EmptyState, SectionCard, SectionCardHeader, Skeleton } from '../../components/ui';
import { fetchApi } from '../../lib/api';
import { getTenantUrl } from '../../lib/utils';

interface Screen {
  id: string;
  name: string;
  note?: string;
  path: string;
}

const list = (raw: AnyFixMe): AnyFixMe[] => (Array.isArray(raw) ? raw : []);

export default function DisplayPicker() {
  const { user } = useAuth();
  const { data: tenant } = useQuery<AnyFixMe>({ queryKey: ['tenant', 'me'], queryFn: () => fetchApi('/tenant/me') });
  const lines = useQuery<AnyFixMe>({ queryKey: ['queues'], queryFn: () => fetchApi('/queue') });
  const branches = useQuery<AnyFixMe>({ queryKey: ['locations'], queryFn: () => fetchApi('/location') });

  const base = `/tv/${user?.tenantId || ''}`;
  const urlOf = (path: string) =>
    getTenantUrl(
      user?.tenant?.subdomain || '',
      path,
      tenant?.customPortalDomainStatus === 'VERIFIED' ? tenant.customPortalDomain : null,
    );
  const copy = async (path: string) => {
    try {
      await navigator.clipboard.writeText(urlOf(path));
      toast.success('Link copied. Open it on the TV.');
    } catch {
      toast.error('Could not copy. Press Open and copy the address.');
    }
  };

  const everything: Screen[] = [
    { id: 'all', name: 'The whole business', note: 'Every branch and every line on one screen.', path: base },
  ];
  const perBranch: Screen[] = list(branches.data).map((b) => ({
    id: b.id,
    name: b.name,
    note: b.address || undefined,
    path: `${base}?locationId=${b.id}`,
  }));
  const perLine: Screen[] = list(lines.data).map((q) => ({
    id: q.id,
    name: q.name,
    note: [q.location?.name, q.status === 'ACTIVE' ? '' : 'Paused'].filter(Boolean).join(', ') || undefined,
    path: `${base}?queueId=${q.id}${q.locationId ? `&locationId=${q.locationId}` : ''}`,
  }));

  const screens = (items: Screen[]) => (
    <ul>
      {items.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5 last:border-b-0">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-on-surface">{s.name}</p>
            {s.note && <p className="truncate text-[13px] text-on-surface-variant">{s.note}</p>}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" aria-label={`Copy the link for ${s.name}`} onClick={() => copy(s.path)}>
              <Copy className="size-3.5" />
              Copy link
            </Button>
            <Button
              type="button"
              size="sm"
              aria-label={`Open the screen for ${s.name}`}
              render={<a href={urlOf(s.path)} target="_blank" rel="noreferrer" />}
              nativeButton={false}
            >
              <ExternalLink className="size-3.5" />
              Open
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <AdminLayout pageTitle="Lobby screens" pageSubtitle="Copy a link and open it on the TV">
      <Head>
        <title>Lobby screens | Qmova</title>
      </Head>
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <h1 className="sr-only">Lobby screens</h1>
        <SectionCard>
          <SectionCardHeader
            icon={<Tv strokeWidth={1.75} />}
            title="One screen for everything"
            description="Best for a central reception."
            actions={
              <Button
                type="button"
                variant="outline"
                size="sm"
                render={<Link href="/dashboard/settings/integrations?tab=announcements" />}
                nativeButton={false}
              >
                <Megaphone className="size-3.5" />
                Voice and colours
              </Button>
            }
          />
          {screens(everything)}
        </SectionCard>
        {lines.isLoading || branches.isLoading ? (
          <Skeleton className="h-44 rounded-xl" />
        ) : (
          <>
            {perBranch.length > 1 && (
              <SectionCard>
                <SectionCardHeader title="One branch" description="Shows only the people at that branch." />
                {screens(perBranch)}
              </SectionCard>
            )}
            <SectionCard>
              <SectionCardHeader title="One line" description="For a screen outside a room or above a counter." />
              {perLine.length ? (
                screens(perLine)
              ) : (
                <EmptyState
                  icon={<Tv className="size-6" />}
                  title="No lines yet"
                  description="Every service has its own line. Add a service first."
                  action={
                    <Button type="button" size="sm" render={<Link href="/dashboard/services" />} nativeButton={false}>
                      Open services
                    </Button>
                  }
                />
              )}
            </SectionCard>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
