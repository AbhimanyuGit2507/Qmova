import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import {
  Building2,
  Copy,
  ExternalLink,
  Globe,
  Megaphone,
  Tv,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import AdminLayout from '../../components/AdminLayout';
import { fetchApi } from '../../lib/api';
import { useAuth } from '../../components/AuthContext';
import { getTenantUrl } from '../../lib/utils';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Skeleton,
} from '../../components/ui';

export default function DisplayPicker() {
  const { user } = useAuth();
  const subdomain = user?.tenant?.subdomain || '';
  const tenantId = user?.tenantId || '';

  const { data: tenantMe } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });
  const verifiedCustomDomain =
    tenantMe?.customPortalDomainStatus === 'VERIFIED'
      ? tenantMe?.customPortalDomain
      : null;

  const { data: queues = [], isLoading: queuesLoading } = useQuery({
    queryKey: ['queues'],
    queryFn: () => fetchApi('/queue'),
  });

  const { data: locations = [], isLoading: locationsLoading } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/locations'),
  });

  const copyDisplayUrl = (path: string) => {
    const url = getTenantUrl(subdomain, path, verifiedCustomDomain);
    navigator.clipboard?.writeText(url);
    toast.success('TV display URL copied');
  };

  const globalPath = `/tv/${tenantId}`;
  const isLoading = queuesLoading || locationsLoading;

  return (
    <AdminLayout
      pageTitle="Digital Signage & Lobby TVs"
      pageSubtitle="Launch Global, Branch, or Queue-Specific TV Displays"
    >
      <Head>
        <title>Digital Signage | Qmova</title>
      </Head>

      <div className="w-full space-y-8">
        <h1 className="sr-only">Digital Signage & Lobby TVs</h1>

        {/* Top Bar: Global TV + Voice/Theme Settings */}
        <Card className="border-primary/20 bg-gradient-to-r from-primary/5 via-surface-container-lowest to-surface-container-lowest">
          <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Globe className="size-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-on-surface">
                    Global Lobby TV
                  </h2>
                  <Badge tone="info" size="sm">All Branches & Queues</Badge>
                </div>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Best for central reception areas. Shows every active callout, waiting ticker, and live QR check-in across your entire workspace.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link href="/dashboard/settings/integrations?tab=announcements">
                <Button type="button" variant="outline" size="sm">
                  <Megaphone className="size-3.5" />
                  Voice & TV Theme
                </Button>
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyDisplayUrl(globalPath)}
              >
                <Copy className="size-3.5" />
                Copy Link
              </Button>
              <Link href={getTenantUrl(subdomain, globalPath, verifiedCustomDomain)} target="_blank">
                <Button type="button" size="sm">
                  <Tv className="size-4" />
                  Launch Global TV
                  <ExternalLink className="size-3.5" />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-44 rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            {/* Branch TVs */}
            {Array.isArray(locations) && locations.length > 0 && (
              <section className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
                    <Building2 className="size-4 text-primary" />
                    Branch / Location TVs
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Dedicated lobby displays filtered to all services inside a single branch.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {locations.map((loc: AnyFixMe) => {
                    const branchPath = `/tv/${tenantId}?locationId=${loc.id}`;
                    return (
                      <Card key={loc.id} className="flex flex-col justify-between">
                        <CardContent className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="truncate text-sm font-semibold text-on-surface">
                                {loc.name}
                              </h4>
                              <p className="truncate text-xs text-on-surface-variant">
                                {loc.address || 'All queues in this branch'}
                              </p>
                            </div>
                            <Badge tone="neutral" size="sm">Branch</Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={getTenantUrl(subdomain, branchPath, verifiedCustomDomain)}
                              target="_blank"
                              className="flex-1"
                            >
                              <Button type="button" block size="sm" variant="outline">
                                <ExternalLink className="size-3.5" />
                                Launch Branch TV
                              </Button>
                            </Link>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Copy ${loc.name} TV link`}
                              onClick={() => copyDisplayUrl(branchPath)}
                            >
                              <Copy className="size-3.5" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Queue / Counter TVs */}
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
                  <Tv className="size-4 text-primary" />
                  Service & Queue Displays
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Focused screens mounted outside a specific room, counter, or service desk.
                </p>
              </div>

              {queues.length === 0 ? (
                <EmptyState
                  icon={<Tv className="size-6" />}
                  title="No queues configured"
                  description="Create a queue first to launch a dedicated service TV display."
                  action={
                    <Link href="/dashboard/settings/lines">
                      <Button type="button" size="sm">
                        Go to Queues
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {queues.map((queue: AnyFixMe) => {
                    const isActive = queue.status === 'ACTIVE';
                    const queuePath = `/tv/${tenantId}?queueId=${queue.id}${
                      queue.locationId ? `&locationId=${queue.locationId}` : ''
                    }`;
                    return (
                      <Card key={queue.id} className="flex flex-col justify-between">
                        <CardContent className="p-5 space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h4
                                className="truncate text-base font-semibold text-on-surface"
                                title={queue.name}
                              >
                                {queue.name}
                              </h4>
                              <p className="mt-0.5 text-xs text-on-surface-variant">
                                {queue.location?.name || 'Queue Display'}
                              </p>
                            </div>
                            <Badge tone={isActive ? 'success' : 'warning'} dot size="sm">
                              {isActive ? 'Running' : queue.status}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-2">
                            <Link
                              href={getTenantUrl(subdomain, queuePath, verifiedCustomDomain)}
                              target="_blank"
                              className="flex-1"
                            >
                              <Button type="button" block size="sm">
                                <ExternalLink className="size-3.5" />
                                Launch Display
                              </Button>
                            </Link>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              aria-label={`Copy ${queue.name} TV link`}
                              onClick={() => copyDisplayUrl(queuePath)}
                            >
                              <Copy className="size-3.5" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
