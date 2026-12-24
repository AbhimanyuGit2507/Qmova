import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/components/AuthContext';
import { fetchApi } from '@/lib/api';

type Samples = { samples: number };
const KEY = ['sample-customers'];
const MADE_OF = ['visits', 'visit-detail', 'customers', 'queues', 'schedule-view', 'analytics'];

/** Made-up customers an owner can look at before the first real one arrives. */
export function useSampleCustomers() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const allowed = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const { data } = useQuery<Samples | null>({
    queryKey: KEY,
    queryFn: () => fetchApi('/onboarding/sample-data'),
    enabled: allowed,
    staleTime: 60_000,
    retry: false,
  });
  const refresh = () => [KEY, ...MADE_OF.map((k) => [k])].forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
  const failed = (fallback: string) => (e: unknown) => {
    toast.error(e instanceof Error && e.message ? e.message : fallback);
    refresh(); // someone else may have added or removed them already
  };

  const add = useMutation({
    mutationFn: () => fetchApi('/onboarding/sample-data', { method: 'POST', expectedStatuses: [400, 409] }),
    onSuccess: () => {
      toast.success('Sample customers added');
      refresh();
    },
    onError: failed('Could not add the sample customers. Try again.'),
  });
  const remove = useMutation({
    mutationFn: () => fetchApi('/onboarding/sample-data', { method: 'DELETE', expectedStatuses: [409] }),
    onSuccess: () => {
      toast.success('Sample customers removed');
      refresh();
    },
    onError: failed('Could not remove the sample customers. Try again.'),
  });

  /** Unknown (still loading, or not allowed) offers nothing. */
  const samples = allowed ? (data?.samples ?? null) : null;
  return { samples, canAdd: samples === 0, add, remove };
}
