import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '../AuthContext';
import { useWarnBeforeClose } from '@/hooks/useSafeRecord';
import { useConnected, useQueuedActions } from '@/lib/offline/store';
import { flushActions, probeServer } from '@/lib/offline/sync';

const PROBE_MS = 10_000;
const RETRY_MS = 30_000;

/** Notices when the server answers again, sends what waited, then refreshes the screens. */
export function OfflineSync() {
  useWarnBeforeClose();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const connected = useConnected();
  const actions = useQueuedActions();
  const waiting = actions.some((a) => a.status === 'pending');
  const wasConnected = useRef(true);

  useEffect(() => {
    if (connected) return;
    const timer = setInterval(() => void probeServer(), PROBE_MS);
    return () => clearInterval(timer);
  }, [connected]);

  useEffect(() => {
    const cameBack = connected && !wasConnected.current;
    wasConnected.current = connected;
    if (!connected) return;
    let stopped = false;
    const flush = async () => {
      if (!user) return;
      const result = await flushActions();
      if (stopped || !result) return;
      if (result.sent > 0) {
        toast.success(result.sent === 1 ? 'The change you made offline was sent.' : `${result.sent} changes made offline were sent.`);
      }
      if (result.sent > 0 || result.conflicts > 0) await queryClient.invalidateQueries();
    };
    void flush().then(() => {
      if (cameBack && !stopped) void queryClient.invalidateQueries();
    });
    const timer = waiting ? setInterval(() => void flush(), RETRY_MS) : undefined;
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [connected, waiting, user, queryClient]);

  return null;
}
