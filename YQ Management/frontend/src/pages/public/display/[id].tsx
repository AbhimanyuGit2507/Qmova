import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';

/**
 * Legacy route `/public/display/[id]` consolidated onto the unified `/tv/[tenantId]` engine.
 */
export default function LegacyQueueDisplayRedirect() {
  const router = useRouter();
  const { id } = router.query;

  const { data: queue } = useQuery({
    queryKey: ['queue', id],
    queryFn: () => fetchApi(`/queue/public/${id}`),
    enabled: typeof id === 'string' && id.length > 0,
  });

  useEffect(() => {
    if (queue?.tenantId && typeof id === 'string') {
      const locParam = queue.locationId ? `&locationId=${queue.locationId}` : '';
      router.replace(`/tv/${queue.tenantId}?queueId=${id}${locParam}`);
    }
  }, [queue, id, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#090B10] text-zinc-400 text-sm">
      Loading waiting room display…
    </div>
  );
}
