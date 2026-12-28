import { useQuery } from '@tanstack/react-query';
import { HELP_GUIDES } from '@/content/help/guides';
import { fetchApi } from '@/lib/api';

export type SetupState = 'on' | 'off' | 'locked';

export const ESSENTIALS = HELP_GUIDES.filter((g) => g.essential);

/** What works already. Read from the data of the business, by the server. */
export function useSetupStatus(tenant: AnyFixMe, enabled = true) {
  const { data, isLoading, isError, refetch } = useQuery<Record<string, SetupState> | null>({
    queryKey: ['setup-status'],
    queryFn: () => fetchApi('/tenant/me/setup-status'),
    enabled,
    staleTime: 60_000,
  });
  const skipped: string[] = tenant?.customerExperience?.completedSetupSteps ?? [];
  const isDone = (id: string) => data?.[id] === 'on' || skipped.includes(id);
  return {
    states: data ?? {},
    skipped,
    isDone,
    doneCount: ESSENTIALS.filter((g) => isDone(g.id)).length,
    isLoading,
    isError,
    isReady: Boolean(data),
    refetch,
  };
}
