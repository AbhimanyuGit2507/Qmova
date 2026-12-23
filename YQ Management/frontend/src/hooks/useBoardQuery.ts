import { useEffect, useId, useMemo } from 'react';
import { useQuery, type QueryKey } from '@tanstack/react-query';
import { readEntry, saveEntry } from '@/lib/offline/device-cache';
import { reportFreshness, useConnected } from '@/lib/offline/store';

interface BoardQueryOptions<T> {
  queryKey: QueryKey;
  /** Must reject when the load fails. Never turn a failure into an empty list. */
  queryFn: () => Promise<T>;
  /** For the banner: "the queue", "the calendar". Omit for secondary data. */
  what?: string;
  /** Keep the last good copy on this device under this name, reduced by `toDevice`. */
  device?: { name: string; toDevice: (data: T) => unknown };
  enabled?: boolean;
  refetchInterval?: number;
}

/**
 * A query for screens staff work from. A failed load is reported as a failure,
 * the last good data stays on screen with its age, and it survives a reload.
 */
export function useBoardQuery<T>({ queryKey, queryFn, what, device, enabled = true, refetchInterval }: BoardQueryOptions<T>) {
  const id = useId();
  const connected = useConnected();
  const query = useQuery<T>({ queryKey, queryFn, enabled, refetchInterval });
  const { data, dataUpdatedAt, isError, fetchStatus, refetch } = query;

  const stuck = isError || fetchStatus === 'paused' || (!connected && data === undefined);
  const deviceName = device?.name;
  const saved = useMemo(
    () => (enabled && stuck && data === undefined && deviceName ? readEntry<T>(deviceName) : null),
    [enabled, stuck, data, deviceName],
  );

  const toDevice = device?.toDevice;
  useEffect(() => {
    if (deviceName && toDevice && data !== undefined) saveEntry(deviceName, toDevice(data), dataUpdatedAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `toDevice` is a pure picker
  }, [deviceName, data, dataUpdatedAt]);

  const value = data ?? saved?.data;
  const asOf = data !== undefined ? dataUpdatedAt : (saved?.savedAt ?? null);
  const failed = enabled && (stuck || !connected);

  useEffect(() => {
    if (!what || !enabled) return;
    reportFreshness(id, { what, asOf, failed, retry: () => void refetch() });
    return () => reportFreshness(id, null);
  }, [id, what, enabled, asOf, failed, refetch]);

  return {
    data: value,
    asOf,
    /** The latest load did not work. `data` may still hold an older copy. */
    failed,
    /** Nothing to show at all: say so instead of drawing an empty screen. */
    unavailable: failed && value === undefined,
    isLoading: enabled && !failed && value === undefined,
    isFetching: query.isFetching,
    error: query.error,
    refetch,
  };
}
