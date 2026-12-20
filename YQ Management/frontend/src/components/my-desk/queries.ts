import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { useMyDesk } from './MyDeskContext';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DeskRow = any;
const asList = (res: unknown): DeskRow[] =>
  Array.isArray(res) ? res : ((res as { data?: DeskRow[] } | null)?.data || []);

function deskParams(locationId?: string, staffId?: string) {
  const params: string[] = [];
  if (locationId && locationId !== 'all') params.push(`locationId=${encodeURIComponent(locationId)}`);
  if (staffId) params.push(`staffId=${encodeURIComponent(staffId)}`);
  return params;
}

/** Widgets announce a change with this event; refetch when it fires. */
function useRefetchOnDeskEvent(refetch: () => unknown) {
  useEffect(() => {
    const handler = () => {
      refetch();
    };
    window.addEventListener('my-desk-refetch', handler);
    return () => window.removeEventListener('my-desk-refetch', handler);
  }, [refetch]);
}

/**
 * The visits in the staff member's queues that are still active.
 * Uses WebSocket invalidation primarily, slowing down polling when connected.
 */
export function useDeskVisits(disconnectedPollMs = 12000) {
  const { staffId, locationId, isRealtimeConnected } = useMyDesk();
  const interval = isRealtimeConnected ? Math.max(disconnectedPollMs * 5, 60000) : disconnectedPollMs;
  const query = useQuery({
    queryKey: ['my-desk', 'visits', locationId ?? null, staffId ?? null],
    queryFn: async () => asList(await fetchApi(`/visits?${['status=ACTIVE', ...deskParams(locationId, staffId)].join('&')}`)),
    refetchInterval: interval,
  });
  useRefetchOnDeskEvent(query.refetch);
  return query;
}

/** Today's appointments, soonest first. */
export function useDeskAppointments() {
  const { staffId, locationId } = useMyDesk();
  const query = useQuery({
    queryKey: ['my-desk', 'appointments', locationId ?? null, staffId ?? null],
    queryFn: async () => {
      const params = deskParams(locationId, staffId);
      const list = asList(await fetchApi(`/appointments${params.length ? `?${params.join('&')}` : ''}`));
      const today = new Date().toDateString();
      return list
        .filter((a) => a.scheduledStart && new Date(a.scheduledStart).toDateString() === today)
        .sort((a, b) => new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime());
    },
  });
  useRefetchOnDeskEvent(query.refetch);
  return query;
}
