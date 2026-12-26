import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';

export interface LineOutlook {
  queueId: string;
  name: string;
  waiting: number;
  late: number;
  warning: string | null;
  stopped: boolean;
  services: { id: string; warning: string | null }[];
}

/** Which lines are full or run past closing time. Follows the lines themselves. */
export function useLineOutlook(locationId: string | null | undefined, enabled = true) {
  const { data } = useQuery<LineOutlook[]>({
    // Under "queues", so whatever refreshes the lines refreshes this too.
    queryKey: ['queues', locationId || 'all', 'outlook'],
    queryFn: async () => (await fetchApi(`/queue/outlook${locationId ? `?locationId=${locationId}` : ''}`)) ?? [],
    enabled,
    refetchInterval: 60_000,
    retry: false,
  });
  return data ?? [];
}

/** What to know before adding a walk-in: null as long as one line can take them. */
export function walkInWarning(lines: LineOutlook[], serviceId?: string, queueId?: string): string | null {
  if (!serviceId) return null;
  const found = lines
    .filter((l) => !queueId || l.queueId === queueId)
    .flatMap((l) => l.services.filter((s) => s.id === serviceId));
  return found.length > 0 && found.every((s) => s.warning) ? found[0].warning : null;
}
