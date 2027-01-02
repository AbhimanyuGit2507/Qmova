import { compareWaiting } from '@yq/shared';
import { getAwaitingPayment } from '../visit-sheet/helpers';
import { useEffect, useMemo } from 'react';
import { useBranchZone } from '@/hooks/useBranchZone';
import { onWallDay, toBranchWall } from '@/lib/branch-time';
import { useBoardQuery } from '@/hooks/useBoardQuery';
import { overlayActions } from '@/lib/offline/action-queue';
import { boardVisits } from '@/lib/offline/device-cache';
import { useQueuedActions } from '@/lib/offline/store';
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

const inService = (v: DeskRow) => Number(v.currentState === 'IN_SERVICE');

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
  const query = useBoardQuery<DeskRow[]>({
    queryKey: ['my-desk', 'visits', locationId ?? null, staffId ?? null],
    queryFn: async () => asList(await fetchApi(`/visits?${['status=ACTIVE', ...deskParams(locationId, staffId)].join('&')}`)),
    refetchInterval: interval,
    what: 'the queue',
    device: { name: `station.visits.${locationId ?? 'all'}.${staffId ?? 'all'}`, toDevice: boardVisits },
  });
  useRefetchOnDeskEvent(query.refetch);
  const actions = useQueuedActions();
  const data = useMemo(
    () =>
      query.data &&
      overlayActions<DeskRow>(query.data, actions)
        .filter(
          (v) =>
            !['COMPLETED', 'NO_SHOW'].includes(v.currentState) &&
            // Someone who only has to pay is with the front desk now.
            !getAwaitingPayment(v) &&
            // Waiting for a colleague with another job, such as the doctor.
            v.forMe !== false,
        )
        // Being helped first, then the line in the order it is called.
        .sort((a, b) => inService(b) - inService(a) || compareWaiting(a, b)),
    [query.data, actions],
  );
  return { ...query, data };
}

/** Today's appointments, soonest first. */
export function useDeskAppointments() {
  const { staffId, locationId } = useMyDesk();
  const zone = useBranchZone(locationId);
  const query = useBoardQuery<DeskRow[]>({
    queryKey: ['my-desk', 'appointments', locationId ?? null, staffId ?? null, zone ?? null],
    queryFn: async () => {
      const params = deskParams(locationId, staffId);
      const list = asList(await fetchApi(`/appointments${params.length ? `?${params.join('&')}` : ''}`));
      return list
        .filter((a) => onWallDay(a.scheduledStart, toBranchWall(new Date(), zone), zone))
        .sort((a, b) => new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime());
    },
    what: "today's bookings",
    device: { name: `station.bookings.${locationId ?? 'all'}.${staffId ?? 'all'}`, toDevice: boardVisits },
  });
  useRefetchOnDeskEvent(query.refetch);
  return query;
}
