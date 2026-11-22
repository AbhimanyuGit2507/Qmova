import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchApi } from '../lib/api';

export interface UseTicketTrackerOptions {
  ticketId: string;
  tenantId: string;
  customerPhone?: string;
  initialStageName?: string;
  isCompleted?: boolean;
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

export function useTicketTracker({
  ticketId,
  tenantId,
  customerPhone,
  initialStageName,
  isCompleted,
}: UseTicketTrackerOptions) {
  const [isPushSupported, setIsPushSupported] = useState(false);
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);
  const [isPushLoading, setIsPushLoading] = useState(false);
  const [isIOSNonStandalone, setIsIOSNonStandalone] = useState(false);
  const [isWakeLockActive, setIsWakeLockActive] = useState(false);
  const wakeLockRef = useRef<any>(null);

  // 1. Detect Environment Capabilities
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const hasPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    setIsPushSupported(hasPush);

    // iOS detection (iOS 16.4+ outside standalone mode requires Add to Home Screen for Push)
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
    if (isIOS && !isStandalone) {
      setIsIOSNonStandalone(true);
    }

    // Check existing push subscription
    if (hasPush && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then(async (reg) => {
        const sub = await reg.pushManager.getSubscription();
        setIsPushSubscribed(!!sub);
      }).catch(() => {});
    }
  }, []);

  // 2. 15-Second Active Presence Heartbeat (suppresses paid WhatsApp when tab is open)
  useEffect(() => {
    if (!ticketId || isCompleted) return;

    const sendHeartbeat = () => {
      fetchApi('/notifications/presence', {
        method: 'POST',
        body: JSON.stringify({ ticketId }),
      }).catch(() => {});
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 15000);
    return () => clearInterval(interval);
  }, [ticketId, isCompleted]);

  // 3. Screen Wake Lock API (keeps mobile screen awake in queue)
  useEffect(() => {
    if (typeof window === 'undefined' || isCompleted) return;

    const requestWakeLock = async () => {
      if ('wakeLock' in navigator) {
        try {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
          setIsWakeLockActive(true);
          wakeLockRef.current.addEventListener('release', () => {
            setIsWakeLockActive(false);
          });
        } catch {
          setIsWakeLockActive(false);
        }
      }
    };

    requestWakeLock();

    // Re-acquire when page visibility returns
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

  // 4. Play In-Page Audio Chime on Stage Move
  const playChime = useCallback(() => {
    try {
      if (typeof window === 'undefined') return;
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.2); // A5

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

  // 5. Subscribe to Native Web Push
  const subscribeToPush = async () => {
    if (!isPushSupported) return false;
    setIsPushLoading(true);

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setIsPushLoading(false);
        return false;
      }

      // Fetch VAPID Public Key from backend
      const res = await fetchApi<{ publicKey: string }>('/notifications/vapid-public-key');
      if (!res?.publicKey) {
        throw new Error('VAPID public key not available');
      }
      const reg = await navigator.serviceWorker.ready;

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(res.publicKey),
      });

      // Transmit subscription to backend with SSRF-safe allowlist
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
      setIsPushLoading(false);
      return false;
    }
  };

  return {
    isPushSupported,
    isPushSubscribed,
    isPushLoading,
    isIOSNonStandalone,
    isWakeLockActive,
    subscribeToPush,
    playChime,
  };
}
