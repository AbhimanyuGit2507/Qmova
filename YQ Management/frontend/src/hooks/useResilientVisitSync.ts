import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getBackendUrl } from '../lib/api';

export type SyncConnectionState = 'live' | 'reconnecting' | 'offline' | 'paused';

/**
 * Bounded exponential backoff with full jitter (`[0, min(cap, base * 2^attempt)]`),
 * avoiding thundering-herd reconnect storms when many mobile clients wake simultaneously.
 */
export function computeFullJitterDelayMs(
  attempt: number,
  baseMs = 1000,
  capMs = 30000,
  rand: () => number = Math.random,
): number {
  const safeAttempt = Math.max(0, Math.min(10, Math.floor(attempt)));
  const ceiling = Math.min(capMs, baseMs * Math.pow(2, safeAttempt));
  return Math.max(250, Math.floor(rand() * ceiling));
}

export interface UseResilientVisitSyncOptions {
  /** Whether tracking should remain active (set true when terminal state reached). */
  isTerminal?: boolean;
  /** Async snapshot fetcher triggered immediately on mount, pocket-wake, online recovery, and push events. */
  onFetchSnapshot: () => Promise<void>;
  /** WebSocket room subscription parameters (optional — pass queueId/visitId/tenantId/accessToken for Socket.IO). */
  socketJoin?: {
    queueId?: string;
    visitId?: string;
    tenantId?: string;
    accessToken?: string;
  } | null;
  /** SSE URL (optional — e.g. for multi-token status stream). */
  sseUrl?: string | null;
  /** Callback when an SSE message arrives. */
  onSseEvent?: (data: AnyFixMe) => void;
  /** Fallback safety polling interval in ms (defaults to 25s, paused when hidden/terminal). */
  pollIntervalMs?: number;
}

export function useResilientVisitSync({
  isTerminal = false,
  onFetchSnapshot,
  socketJoin,
  sseUrl,
  onSseEvent,
  pollIntervalMs = 25000,
}: UseResilientVisitSyncOptions) {
  const [connectionState, setConnectionState] = useState<SyncConnectionState>(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
    return 'live';
  });
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number>(() => Date.now());
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const onFetchRef = useRef(onFetchSnapshot);
  const onSseRef = useRef(onSseEvent);
  const isTerminalRef = useRef(isTerminal);

  useEffect(() => {
    onFetchRef.current = onFetchSnapshot;
    onSseRef.current = onSseEvent;
    isTerminalRef.current = isTerminal;
  });

  const isOfflineRef = useRef(
    typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const sseAttemptRef = useRef(0);
  const sseLastEventIdRef = useRef<string | null>(null);
  const sseReconnectTimerRef = useRef<number | null>(null);
  const sseInstanceRef = useRef<EventSource | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const runSnapshot = useCallback(async () => {
    if (isOfflineRef.current || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      isOfflineRef.current = true;
      setConnectionState('offline');
      return;
    }
    setIsRefreshing(true);
    try {
      await onFetchRef.current();
      setLastUpdatedAt(Date.now());
      setSecondsAgo(0);
      setConnectionState(isTerminalRef.current ? 'paused' : 'live');
    } catch {
      if (isOfflineRef.current || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        setConnectionState('offline');
      } else {
        setConnectionState((prev) => (prev === 'paused' ? 'paused' : 'reconnecting'));
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Keep "Updated Xs ago" accurate while visible and active
  useEffect(() => {
    if (isTerminal) return;
    const tick = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setSecondsAgo(Math.max(0, Math.floor((Date.now() - lastUpdatedAt) / 1000)));
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [isTerminal, lastUpdatedAt]);

  // Socket.IO connection with infinite bounded full-jitter reconnection
  useEffect(() => {
    if (isTerminal || !socketJoin || (!socketJoin.queueId && !socketJoin.visitId && !socketJoin.tenantId)) {
      return;
    }

    const socket = io(getBackendUrl(), {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      randomizationFactor: 1,
    });
    socketRef.current = socket;

    const joinRooms = () => {
      if (socketJoin.accessToken && socketJoin.visitId) {
        socket.emit('subscribeToVisit', {
          visitId: socketJoin.visitId,
          accessToken: socketJoin.accessToken,
        });
      }
      if (socketJoin.queueId) socket.emit('joinQueueRoom', socketJoin.queueId);
      if (socketJoin.tenantId) socket.emit('joinTenantRoom', socketJoin.tenantId);
    };

    // Fires on every connection, also after a break: what was called meanwhile is fetched then.
    let connectedBefore = false;
    socket.on('connect', () => {
      isOfflineRef.current = false;
      joinRooms();
      if (connectedBefore) void runSnapshot();
      else setConnectionState('live');
      connectedBefore = true;
    });

    socket.on('disconnect', () => {
      if (!isTerminalRef.current) {
        const offline = isOfflineRef.current || navigator.onLine === false;
        setConnectionState(offline ? 'offline' : 'reconnecting');
      }
    });

    socket.on('connect_error', () => {
      if (!isTerminalRef.current) {
        const offline = isOfflineRef.current || navigator.onLine === false;
        setConnectionState(offline ? 'offline' : 'reconnecting');
      }
    });

    const handleRealtimePush = () => {
      runSnapshot();
    };

    const events = [
      'queue_status_changed',
      'token_called',
      'token_serving',
      'token_completed',
      'token_missed',
      'visit_updated',
      'visit_created',
      'visit_called',
      'visit_completed',
      'visit_missed',
      'visit_cancelled',
      'visit_checked_in',
      'visit_step_activated',
      'visit_step_updated',
      'step_activated',
      'PAYMENT_RECORDED',
      'VISIT_UPDATED',
      'payment_completed',
    ];
    events.forEach((ev) => socket.on(ev, handleRealtimePush));

    return () => {
      events.forEach((ev) => socket.off(ev, handleRealtimePush));
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTerminal, socketJoin?.queueId, socketJoin?.visitId, socketJoin?.tenantId, socketJoin?.accessToken, runSnapshot]);

  // SSE stream with full-jitter backoff + cursor tracking + clean wake recovery
  useEffect(() => {
    if (isTerminal || !sseUrl || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return;
    }

    let cancelled = false;

    const connectSse = () => {
      if (cancelled || isTerminalRef.current) return;
      if (sseInstanceRef.current) {
        sseInstanceRef.current.close();
        sseInstanceRef.current = null;
      }

      const sep = sseUrl.includes('?') ? '&' : '?';
      const urlWithCursor = sseLastEventIdRef.current
        ? `${sseUrl}${sep}lastEventId=${encodeURIComponent(sseLastEventIdRef.current)}`
        : sseUrl;

      const es = new EventSource(urlWithCursor);
      sseInstanceRef.current = es;

      es.onopen = () => {
        if (cancelled) return;
        sseAttemptRef.current = 0;
        setConnectionState('live');
      };

      es.onmessage = (event) => {
        if (cancelled) return;
        if (event.lastEventId) sseLastEventIdRef.current = event.lastEventId;
        setLastUpdatedAt(Date.now());
        setSecondsAgo(0);
        setConnectionState('live');
        try {
          const payload = JSON.parse(event.data);
          onSseRef.current?.(payload);
        } catch {
          runSnapshot();
        }
      };

      es.onerror = () => {
        if (cancelled) return;
        es.close();
        sseInstanceRef.current = null;
        if (isTerminalRef.current) return;
        if (navigator.onLine === false) {
          setConnectionState('offline');
          return;
        }
        setConnectionState('reconnecting');
        const delay = computeFullJitterDelayMs(sseAttemptRef.current++);
        sseReconnectTimerRef.current = window.setTimeout(() => {
          connectSse();
        }, delay);
      };
    };

    connectSse();

    return () => {
      cancelled = true;
      if (sseReconnectTimerRef.current) window.clearTimeout(sseReconnectTimerRef.current);
      if (sseInstanceRef.current) {
        sseInstanceRef.current.close();
        sseInstanceRef.current = null;
      }
    };
  }, [isTerminal, sseUrl, runSnapshot]);

  // Pocket-wake visibilitychange & online/offline handlers + safety interval
  useEffect(() => {
    if (isTerminal || typeof window === 'undefined') return;

    const handleWakeOrOnline = () => {
      if (document.visibilityState === 'hidden') return;
      if (navigator.onLine === false) {
        isOfflineRef.current = true;
        setConnectionState('offline');
        return;
      }
      isOfflineRef.current = false;
      setConnectionState('reconnecting');
      runSnapshot();
      if (socketRef.current && socketRef.current.disconnected) {
        socketRef.current.connect();
      }
    };

    const handleOffline = () => {
      isOfflineRef.current = true;
      setConnectionState('offline');
    };

    const handleOnline = () => {
      isOfflineRef.current = false;
      handleWakeOrOnline();
    };

    document.addEventListener('visibilitychange', handleWakeOrOnline);
    // Some mobile browsers fire focus but not visibilitychange on app switch.
    window.addEventListener('focus', handleWakeOrOnline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false && !isTerminalRef.current) {
        runSnapshot();
      }
    }, pollIntervalMs);

    return () => {
      document.removeEventListener('visibilitychange', handleWakeOrOnline);
      window.removeEventListener('focus', handleWakeOrOnline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(poll);
    };
  }, [isTerminal, pollIntervalMs, runSnapshot]);

  return {
    connectionState: isTerminal ? 'paused' : connectionState,
    lastUpdatedAt,
    secondsAgo,
    isRefreshing,
    manualRefresh: runSnapshot,
  };
}
