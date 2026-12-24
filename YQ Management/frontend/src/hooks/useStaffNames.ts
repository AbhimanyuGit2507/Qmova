import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';

interface Person {
  id: string;
  name?: string | null;
  userId?: string | null;
}
const asList = (r: Person[] | { data?: Person[] } | null) => (Array.isArray(r) ? r : (r?.data ?? []));

/** Turns a user or staff id into a name. "Someone on the team" when it cannot be told. */
export function useStaffNames(enabled: boolean) {
  const users = useQuery({
    queryKey: ['users', 'names'],
    queryFn: async () => asList(await fetchApi<Person[]>('/users')),
    enabled,
    staleTime: 60_000,
  }).data;
  const staff = useQuery({
    queryKey: ['staff', 'names'],
    queryFn: async () => asList(await fetchApi<Person[]>('/staff')),
    enabled,
    staleTime: 60_000,
  }).data;
  return useCallback(
    (userId?: string | null, staffId?: string | null) =>
      (staffId && staff?.find((s) => s.id === staffId)?.name) ||
      (userId && (users?.find((u) => u.id === userId)?.name || staff?.find((s) => s.userId === userId)?.name)) ||
      'Someone on the team',
    [users, staff],
  );
}
