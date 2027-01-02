import { tr, useLanguage } from '@/lib/i18n';
import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';
import { isRefused } from '@/components/customer/CouldNotLoad';
import { CustomerPortalShell } from '@/components/customer/CustomerPortalShell';
import { buttonVariants, EmptyState, Spinner } from '@/components/ui';
import { MonitorOff } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Legacy route `/public/display/[id]` consolidated onto the unified `/tv/[tenantId]` engine.
 */
export default function LegacyQueueDisplayRedirect() {
  useLanguage();
  const router = useRouter();
  const { id } = router.query;

  const { data: queue, error } = useQuery({
    queryKey: ['queue', id],
    queryFn: () => fetchApi(`/queue/public/${id}`),
    enabled: typeof id === 'string' && id.length > 0,
    retry: false,
    // Nobody stands at this screen to press a button, so it tries again by itself.
    refetchInterval: (query) => (query.state.error && !isRefused(query.state.error) ? 10_000 : false),
  });

  useEffect(() => {
    if (queue?.tenantId && typeof id === 'string') {
      const locParam = queue.locationId ? `&locationId=${queue.locationId}` : '';
      router.replace(`/tv/${queue.tenantId}?queueId=${id}${locParam}`);
    }
  }, [queue, id, router]);

  return (
    <CustomerPortalShell title={tr('Waiting Room Display')} mode="tv" maxWidth="full">
      <div className="min-h-dvh flex items-center justify-center p-6">
        {isRefused(error) ? (
          <EmptyState
            icon={<MonitorOff />}
            title={tr('Display not found')}
            description={tr('This waiting room display link is invalid or no longer active.')}
            action={
              <Link href="/customer/lookup" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'min-h-11')}>
                {tr('Find your bookings')}
              </Link>
            }
          />
        ) : (
          <div className="flex flex-col items-center gap-3 text-on-surface-variant text-sm" role="status">
            <Spinner />
            <span>{tr('Loading...')}</span>
          </div>
        )}
      </div>
    </CustomerPortalShell>
  );
}
