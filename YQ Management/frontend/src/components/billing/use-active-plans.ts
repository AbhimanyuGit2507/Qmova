import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import type { BillingPlan } from './plan-display';

export function useActivePlans(enabled = true) {
  return useQuery({
    queryKey: ['active-plans'],
    queryFn: async () =>
      (await fetchApi<BillingPlan[]>('/billing/plans?status=ACTIVE')) ?? [],
    enabled,
  });
}
