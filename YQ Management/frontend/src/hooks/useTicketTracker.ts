import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchApi } from '../lib/api';

export interface UseTicketTrackerOptions {
  ticketId: string;
  tenantId: string;
  customerPhone?: string;
  initialStageName?: string;
  isCompleted?: boolean;
  pushEnabled?: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getReadyServiceWorker(timeoutMs = 2500): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (!existing) return null;
    const race = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    return race;
  } catch {
    return null;
  }
}

export function useTicketTracker({
  ticketId,
  tenantId,
  customerPhone,
  isCompleted,
  pushEnabled = true,
}: UseTicketTrackerOptions) {
  const [isPushSupported, setIsPushSupported] = useState(false);
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);
  const [isPushLoading, setIsPushLoading] = useState(false);
  const [permissionState, setPermissionState] = useState<
    'default' | 'granted' | 'denied' | 'unsupported'
  >('unsupported');
  const [pushError, setPushError] = useState<string | null>(null);
  const [chimeMuted, setChimeMuted] = useState(false);
  const [isIOSNonStandalone, setIsIOSNonStandalone] = useState(false);
  const [isWakeLockActive, setIsWakeLockActive] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  // 1. Detect environment capabilities & sync existing browser push subscription to THIS ticket
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    const hasPush =
      pushEnabled &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;
    const isIOS =
      /iPad|iPhone|iPod/.test(navigator.userAgent) &&
      !(window as Window & { MSStream?: unknown }).MSStream;
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

    queueMicrotask(() => {
      if (cancelled) return;
      setIsPushSupported(hasPush);
      setPermissionState(
        'Notification' in window ? (Notification.permission as 'default' | 'granted' | 'denied') : 'unsupported',
      );
      try {
        setChimeMuted(localStorage.getItem('qmova_chime_muted') === '1');
      } catch {
        // ignore storage errors
      }
      if (isIOS && !isStandalone) {
        setIsIOSNonStandalone(true);
      }
    });

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    if (hasPush && Notification.permission === 'granted' && ticketId && tenantId && !isCompleted) {
      getReadyServiceWorker().then(async (reg) => {
        if (!reg || cancelled) return;
        const sub = await reg.pushManager.getSubscription();
        if (!sub || cancelled) return;
        try {
          // Bind the existing device push subscription to THIS specific ticketId
          await fetchApi('/notifications/push-subscription', {
            method: 'POST',
            body: JSON.stringify({
              tenantId,
              ticketId,
              customerPhone,
              subscription: sub.toJSON(),
            }),
          });
          if (!cancelled) setIsPushSubscribed(true);
        } catch {
          if (!cancelled) setIsPushSubscribed(false);
        }
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, [ticketId, tenantId, customerPhone, isCompleted, pushEnabled]);

  // 2. Active Presence Heartbeat ONLY while tab is visible (so pocketed/hidden phones still receive WhatsApp alerts)
  useEffect(() => {
    if (!ticketId || isCompleted || typeof document === 'undefined') return;

    const sendHeartbeat = () => {
      if (document.visibilityState !== 'visible') return;
      fetchApi('/notifications/presence', {
        method: 'POST',
        body: JSON.stringify({ ticketId }),
      }).catch(() => {});
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 15000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') sendHeartbeat();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ticketId, isCompleted]);

  // 3. Screen Wake Lock API (keeps mobile screen awake in queue)
  useEffect(() => {
    if (typeof window === 'undefined' || isCompleted) return;

    const requestWakeLock = async () => {
      if ('wakeLock' in navigator) {
        try {
          const lock = await navigator.wakeLock.request('screen');
          wakeLockRef.current = lock;
          setIsWakeLockActive(true);
          lock.addEventListener('release', () => {
            setIsWakeLockActive(false);
          });
        } catch {
          setIsWakeLockActive(false);
        }
      }
    };

    requestWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isCompleted) {
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, [isCompleted]);

  // 4. Play In-Page Audio Chime on Stage Move (reuses shared AudioContext)
  const audioCtxRef = useRef<AudioContext | null>(null);
  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const playChime = useCallback(() => {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.2);

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.5);

      if ('vibrate' in navigator) {
        navigator.vibrate([200, 100, 200]);
      }
    } catch {
      // Audio context may be restricted by autoplay policy
    }
  }, []);

  const toggleChimeMute = useCallback(() => {
    setChimeMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('qmova_chime_muted', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // 5. Subscribe to Native Web Push
  const subscribeToPush = async () => {
    if (!isPushSupported || !pushEnabled) return false;
    setIsPushLoading(true);
    setPushError(null);

    try {
      const permission = await Notification.requestPermission();
      setPermissionState(permission as 'default' | 'granted' | 'denied');
      if (permission !== 'granted') {
        setPushError(
          permission === 'denied'
            ? 'Notifications are blocked in your browser settings.'
            : null,
        );
        setIsPushLoading(false);
        return false;
      }

      const res = await fetchApi<{ publicKey: string }>('/notifications/vapid-public-key');
      if (!res?.publicKey) {
        throw new Error('VAPID public key not available');
      }

      const reg = await getReadyServiceWorker(4000);
      if (!reg) {
        setPushError('Background alerts require a supported browser session.');
        setIsPushLoading(false);
        return false;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(res.publicKey),
      });

      await fetchApi('/notifications/push-subscription', {
        method: 'POST',
        body: JSON.stringify({
          tenantId,
          ticketId,
          customerPhone,
          subscription: sub.toJSON(),
        }),
      });

      setIsPushSubscribed(true);
      setIsPushLoading(false);
      return true;
    } catch (err) {
      console.error('Failed to subscribe to Web Push:', err);
      setPushError('Could not enable push alerts. Please try again.');
      setIsPushLoading(false);
      return false;
    }
  };

  const promptInstall = async () => {
    if (!installPrompt) return false;
    try {
      await installPrompt.prompt();
      const res = await installPrompt.userChoice;
      setInstallPrompt(null);
      return res.outcome === 'accepted';
    } catch {
      return false;
    }
  };

  return {
    isPushSupported,
    isPushSubscribed,
    isPushLoading,
    permissionState,
    pushError,
    chimeMuted,
    toggleChimeMute,
    isIOSNonStandalone,
    isWakeLockActive,
    canInstallPwa: Boolean(installPrompt),
    promptInstall,
    subscribeToPush,
    playChime,
  };
}
