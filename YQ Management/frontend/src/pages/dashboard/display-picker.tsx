import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ExternalLink, Info, Tv } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import AdminLayout from '../../components/AdminLayout';
import { fetchApi } from '../../lib/api';
import { useAuth } from '../../components/AuthContext';
import { getTenantUrl } from '../../lib/utils';
import { Badge, Button, Card, CardContent, EmptyState, Skeleton } from '../../components/ui';

export default function DisplayPicker() {
  const { user } = useAuth();
  const { data: queues = [], isLoading } = useQuery({
    queryKey: ['queues'],
    queryFn: () => fetchApi('/queue'),
  });

  return (
    <AdminLayout pageTitle="Digital Signage" pageSubtitle="Launch Lobby TV Displays">
      <Head>
        <title>Digital Signage | Qmova</title>
      </Head>

      <div className="w-full space-y-4">
        <h1 className="sr-only">Digital Signage</h1>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-on-surface-variant">
            Select a queue below to launch its dedicated lobby TV view with live ticket tickers, visual state alerts, and audio announcements.
          </p>
          <Link
            href={getTenantUrl(user?.tenant?.subdomain || '', `/tv/${user?.tenantId}`)}
            target="_blank"
          >
            <Button type="button" variant="outline" size="sm">
              <Tv className="size-4 text-primary" />
              Open Global TV
              <ExternalLink className="size-3.5 text-outline" />
            </Button>
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-44 rounded-xl" />
            ))}
          </div>
        ) : queues.length === 0 ? (
          <EmptyState
            icon={<Tv className="size-6" />}
            title="No queues configured"
            description="Create a queue first to launch a dedicated waiting-area TV display."
            action={
              <Link href="/dashboard/queues">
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
              return (
                <Card key={queue.id} className="flex flex-col justify-between">
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3
                          className="truncate text-base font-semibold text-on-surface"
                          title={queue.name}
                        >
                          {queue.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-on-surface-variant">
                          {queue.location?.name || 'Queue Display'}
                        </p>
                      </div>
                      <Badge tone={isActive ? 'success' : 'warning'} dot size="sm">
                        {isActive ? 'Running' : queue.status}
                      </Badge>
                    </div>

                    <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-xs text-on-surface-variant">
                      <Info className="size-4 shrink-0 text-outline mt-0.5" />
                      <span>Includes live ticketing ticker, turn callouts, and audio alerts.</span>
                    </div>

                    <Link
                      href={getTenantUrl(
                        user?.tenant?.subdomain || '',
                        `/tv/${user?.tenantId}?queueId=${queue.id}&locationId=${queue.locationId || ''}`,
                      )}
                      target="_blank"
                      className="block"
                    >
                      <Button type="button" block size="sm">
                        <ExternalLink className="size-3.5" />
                        Launch Display
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
