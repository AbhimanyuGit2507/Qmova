import { formatBranchTime } from '@/lib/branch-time';
import React, { useEffect, useState, useRef, useCallback } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { io } from 'socket.io-client';
import {
  Volume2,
  VolumeX,
  ArrowRight,
  Clock,
  Users,
  CheckCircle2,
  PauseCircle,
  Maximize2,
  Minimize2,
  Sparkles,
} from 'lucide-react';
import QRCode from 'react-qr-code';
import { Logo } from '../../components/Logo';
import { CustomerPortalShell } from '../../components/customer/CustomerPortalShell';
import { DEFAULT_BRAND_COLOR } from '../../lib/brand-theme';
import { getBackendUrl } from '../../lib/api';
import { getTenantUrl } from '../../lib/utils';
import Image from 'next/image';

function formatTvCustomerName(
  rawName: string | undefined,
  mode: 'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY',
): string {
  const clean = (rawName || '').trim();
  if (!clean) return 'Guest';
  if (mode === 'TICKET_ONLY') return '';
  if (mode === 'MASKED_NAME') {
    const parts = clean.split(/\s+/);
    if (parts.length === 1) {
      return parts[0].length <= 1 ? '*' : `${parts[0][0]}***`;
    }
    return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
  }
  return clean;
}
import { motion, AnimatePresence } from 'framer-motion';
import {
  DEFAULT_TTS_CONFIG,
  DEFAULT_TV_DISPLAY_CONFIG,
  normalizeTtsConfig,
  normalizeTvDisplayConfig,
  type TtsAnnouncementConfig,
  type TvDisplayConfig,
} from '@yq/shared';
import { playAnnouncementSequence, playChimeSound } from '../../lib/tts-player';

interface CalledToken {
  id: string;
  displayId?: string;
  customerName?: string;
  queueName?: string;
  resourceName?: string;
  serviceName?: string;
  locationName?: string;
  currentState?: string;
  calledAt?: number;
}

interface UpcomingToken {
  id: string;
  displayId?: string;
  customerName?: string;
  queueName?: string;
  serviceName?: string;
  priority?: number;
  currentState?: string;
  createdAt?: string;
  scheduledTime?: string;
  expectedDuration?: number;
  emaExpectedDuration?: number;
}

export default function TVDisplay() {
  const router = useRouter();
  const { tenantId, queueId, locationId, serviceId } = router.query;

  // State
  const [nowCallingTickets, setNowCallingTickets] = useState<CalledToken[]>([]);
  const [callingIndex, setCallingIndex] = useState(0);
  const [upcomingTokens, setUpcomingTokens] = useState<UpcomingToken[]>([]);
  const [recentlyServed, setRecentlyServed] = useState<CalledToken[]>([]);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [announcementQueue, setAnnouncementQueue] = useState<CalledToken[]>([]);

  const [ttsConfig, setTtsConfig] = useState<TtsAnnouncementConfig>({
    ...DEFAULT_TTS_CONFIG,
    enabled: true,
  });
  const [tvDisplay, setTvDisplay] = useState<Required<TvDisplayConfig>>(
    DEFAULT_TV_DISPLAY_CONFIG,
  );
  const [tvPrivacyMode, setTvPrivacyMode] = useState<
    'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY'
  >('FULL_NAME');

  const [branding, setBranding] = useState<AnyFixMe>(null);
  const [planFeatures, setPlanFeatures] = useState<AnyFixMe>(null);
  const [tenantName, setTenantName] = useState<string>('Queue Display');
  const [tenantSubdomain, setTenantSubdomain] = useState<string>('');
  const [customPortalDomain, setCustomPortalDomain] = useState<string | null>(null);
  const [selfServeModeEnabled, setSelfServeModeEnabled] = useState(false);
  const [queueInfo, setQueueInfo] = useState<{
    name: string;
    serviceName?: string;
    locationName?: string;
    timezone?: string;
    status?: string;
  } | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date | null>(null);

  const isMutedRef = useRef(isMuted);
  const audioEnabledRef = useRef(audioEnabled);
  const isSpeakingRef = useRef(false);
  const lastAnnouncedMapRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Live Clock (hydrated client-side to prevent SSR/CSR #418 text mismatch)
  useEffect(() => {
    const syncClock = () => setCurrentTime(new Date());
    queueMicrotask(syncClock);
    const interval = setInterval(syncClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Process Announcement Queue sequentially using Free Neural TTS + Chime + Browser fallback
  useEffect(() => {
    if (
      !audioEnabled ||
      isMutedRef.current ||
      !ttsConfig.enabled ||
      isSpeakingRef.current ||
      announcementQueue.length === 0
    ) {
      return;
    }

    const nextToken = announcementQueue[0];
    isSpeakingRef.current = true;
    setIsSpeaking(true);

    playAnnouncementSequence(
      ttsConfig,
      {
        token: nextToken.displayId || 'A1',
        name: nextToken.customerName || 'Customer',
        service: nextToken.serviceName || nextToken.queueName || 'Service',
        resource: nextToken.resourceName || 'Service Desk',
        location: nextToken.locationName || queueInfo?.locationName || '',
      },
      tvPrivacyMode,
    )
      .catch(() => {})
      .finally(() => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        setAnnouncementQueue((prev) => prev.slice(1));
      });
  }, [announcementQueue, audioEnabled, ttsConfig, tvPrivacyMode, queueInfo?.locationName]);

  // Periodic rotation between multiple active "Now Calling" tickets
  useEffect(() => {
    if (nowCallingTickets.length <= 1) {
      return;
    }

    const interval = setInterval(() => {
      setCallingIndex((prev) => (prev + 1) % nowCallingTickets.length);
    }, 7000);

    return () => clearInterval(interval);
  }, [nowCallingTickets.length]);

  const buildFilterQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (typeof locationId === 'string' && locationId) qs.set('locationId', locationId);
    if (typeof serviceId === 'string' && serviceId) qs.set('serviceId', serviceId);
    const str = qs.toString();
    return str ? `?${str}` : '';
  }, [locationId, serviceId]);

  // Fetch upcoming tokens (Next Up in Queue)
  const fetchUpcomingTokens = useCallback(() => {
    if (!tenantId) return;
    const apiBase = getBackendUrl();
    const url = queueId
      ? `${apiBase}/queue/public/${queueId}/tokens`
      : `${apiBase}/tenant/public/${tenantId}/upcoming-tokens${buildFilterQuery()}`;

    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          const list: UpcomingToken[] = data
            .filter((d: AnyFixMe) =>
              ['WAITING', 'CHECKED_IN', 'SCHEDULED', 'CREATED'].includes(d.currentState),
            )
            .map((d: AnyFixMe) => ({
              id: d.id,
              displayId: d.displayId || d.ticketNumber || `#${d.id?.substring(0, 5)}`,
              customerName: d.customer?.name || 'Customer',
              queueName: d.queue?.name,
              serviceName: d.service?.name,
              priority: d.priority,
              currentState: d.currentState,
              createdAt: d.createdAt,
              scheduledTime: d.scheduledTime,
              expectedDuration: d.service?.expectedDuration,
              emaExpectedDuration: d.service?.emaExpectedDuration,
            }))
            .sort((a, b) => {
              const timeA = a.scheduledTime
                ? new Date(a.scheduledTime).getTime()
                : new Date(a.createdAt || 0).getTime();
              const timeB = b.scheduledTime
                ? new Date(b.scheduledTime).getTime()
                : new Date(b.createdAt || 0).getTime();
              if ((b.priority || 0) !== (a.priority || 0)) {
                return (b.priority || 0) - (a.priority || 0);
              }
              return timeA - timeB;
            });
          setUpcomingTokens(list);
        }
      })
      .catch(() => {});
  }, [queueId, tenantId, buildFilterQuery]);

  // Fetch recently called tokens (history)
  const fetchRecentlyCalled = useCallback(() => {
    if (!tenantId) return;
    const apiBase = getBackendUrl();
    const url = queueId
      ? `${apiBase}/queue/public/${queueId}/recently-called`
      : `${apiBase}/tenant/public/${tenantId}/recently-called${buildFilterQuery()}`;

    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          const tokens: CalledToken[] = data.map((d: AnyFixMe) => ({
            id: d.id,
            displayId: d.displayId || `#${d.id?.substring(0, 5)}`,
            customerName: d.customer?.name,
            queueName: d.queue?.name,
            resourceName:
              d.resource?.name || d.resourceName || d.service?.name || 'Service Desk',
            serviceName: d.service?.name,
            locationName: d.location?.name,
            currentState: d.currentState,
          }));
          setRecentlyServed(tokens);

          const finishedIds = new Set(
            tokens.filter((t) => t.currentState === 'COMPLETED').map((t) => t.id),
          );
          setNowCallingTickets((prev) => prev.filter((t) => !finishedIds.has(t.id)));
        }
      })
      .catch(() => {});
  }, [queueId, tenantId, buildFilterQuery]);

  // Initial Load & Tenant Metadata
  useEffect(() => {
    if (!tenantId) return;

    const apiBase = getBackendUrl();

    fetch(`${apiBase}/tenant/public/id/${tenantId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.customerExperience?.ttsAnnouncements) {
          setTtsConfig(normalizeTtsConfig(data.customerExperience.ttsAnnouncements));
        }
        if (data?.customerExperience?.tvDisplay) {
          setTvDisplay(normalizeTvDisplayConfig(data.customerExperience.tvDisplay));
        }
        if (data?.tvPrivacyMode) {
          setTvPrivacyMode(data.tvPrivacyMode);
        } else if (data?.strictPrivacyMode) {
          setTvPrivacyMode('TICKET_ONLY');
        }
        if (data?.branding) setBranding(data.branding);
        if (data?.planFeatures) setPlanFeatures(data.planFeatures);
        if (data?.name) setTenantName(data.name);
        if (data?.subdomain) setTenantSubdomain(data.subdomain);
        if (data?.customPortalDomainVerified && data?.customPortalDomain) {
          setCustomPortalDomain(data.customPortalDomain);
        }
        if (data?.selfServeModeEnabled) setSelfServeModeEnabled(true);
        if (data?.isPaused) setIsPaused(true);
      })
      .catch(() => {});

    if (queueId) {
      fetch(`${apiBase}/queue/public/${queueId}`)
        .then((r) => r.json())
        .then((data) => {
          if (data) {
            setQueueInfo({
              name: data.name,
              serviceName: data.service?.name,
              locationName: data.location?.name,
              timezone: data.location?.timezone,
              status: data.status,
            });
            setIsPaused(
              data.status === 'PAUSED' || data.status === 'PAUSED_FOR_EMERGENCY',
            );
          }
        })
        .catch(() => {});
    }

    fetchUpcomingTokens();
    fetchRecentlyCalled();
  }, [tenantId, queueId, fetchUpcomingTokens, fetchRecentlyCalled]);

  // WebSocket Live Listeners
  useEffect(() => {
    if (!tenantId) return;

    const socketUrl = process.env.NEXT_PUBLIC_WS_URL || getBackendUrl();
    const socket = io(socketUrl, {
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    const joinRooms = () => {
      setIsSocketConnected(true);
      socket.emit('joinTenantRoom', tenantId);
      if (queueId) {
        socket.emit('joinQueueRoom', queueId);
      }
    };
    socket.on('connect', joinRooms);
    socket.on('disconnect', () => setIsSocketConnected(false));
    socket.on('connect_error', () => setIsSocketConnected(false));

    socket.on('queue_status_changed', (data: AnyFixMe) => {
      if (!queueId || data.queueId === queueId) {
        setIsPaused(
          data.status === 'PAUSED' || data.status === 'PAUSED_FOR_EMERGENCY',
        );
        setQueueInfo((prev) => (prev ? { ...prev, status: data.status } : null));
      }
    });

    const handleVisitCalled = (payload: AnyFixMe) => {
      if (!payload?.visitId) return;
      if (queueId && payload.queueId && payload.queueId !== queueId) return;
      if (locationId && payload.locationId && payload.locationId !== locationId) return;
      if (serviceId && payload.serviceId && payload.serviceId !== serviceId) return;

      const calledToken: CalledToken = {
        id: payload.visitId,
        displayId:
          payload.displayId || `#${payload.visitId.substring(0, 5).toUpperCase()}`,
        customerName: payload.customerName || 'Customer',
        queueName: payload.queueName,
        resourceName:
          payload.resourceName || payload.serviceName || 'Service Desk',
        serviceName: payload.serviceName,
        locationName: payload.locationName,
        currentState: 'CALLED',
        calledAt: Date.now(),
      };

      setNowCallingTickets((prev) => {
        const filtered = prev.filter((t) => t.id !== calledToken.id);
        return [calledToken, ...filtered].slice(0, 5);
      });

      const now = Date.now();
      // Prune stale announcement timestamps older than 5 minutes for 24/7 screens
      for (const [k, ts] of lastAnnouncedMapRef.current.entries()) {
        if (now - ts > 300000) lastAnnouncedMapRef.current.delete(k);
      }
      const lastAnnouncedAt =
        lastAnnouncedMapRef.current.get(payload.visitId) || 0;
      if (now - lastAnnouncedAt < 10000) {
        return;
      }
      lastAnnouncedMapRef.current.set(payload.visitId, now);

      if (audioEnabledRef.current && !isMutedRef.current) {
        setAnnouncementQueue((prev) => {
          if (prev.some((t) => t.id === calledToken.id)) return prev;
          return [...prev, calledToken];
        });
      }

      fetchUpcomingTokens();
      fetchRecentlyCalled();
    };

    const handleVisitRemoved = (payload: AnyFixMe) => {
      const visitId = payload?.visitId || payload?.id;
      if (visitId) {
        setNowCallingTickets((prev) => prev.filter((t) => t.id !== visitId));
        setAnnouncementQueue((prev) => prev.filter((t) => t.id !== visitId));
      }
      fetchUpcomingTokens();
      fetchRecentlyCalled();
    };

    socket.on('visit_called', handleVisitCalled);
    socket.on('VISIT_CALLED', handleVisitCalled);
    socket.on('visit_started', handleVisitRemoved);
    socket.on('VISIT_STARTED', handleVisitRemoved);
    socket.on('visit_completed', handleVisitRemoved);
    socket.on('visit_cancelled', handleVisitRemoved);
    socket.on('visit_missed', handleVisitRemoved);
    socket.on('visit_created', fetchUpcomingTokens);
    socket.on('visit_checked_in', fetchUpcomingTokens);
    socket.on('visit_updated', () => {
      fetchUpcomingTokens();
      fetchRecentlyCalled();
    });
    socket.on('visit_step_activated', () => {
      fetchUpcomingTokens();
      fetchRecentlyCalled();
    });

    const pollInterval = setInterval(() => {
      fetchUpcomingTokens();
      fetchRecentlyCalled();
    }, 12000);

    return () => {
      socket.disconnect();
      clearInterval(pollInterval);
    };
  }, [tenantId, queueId, locationId, serviceId, fetchUpcomingTokens, fetchRecentlyCalled]);

  const activeCallingIndex =
    nowCallingTickets.length > 0 ? callingIndex % nowCallingTickets.length : 0;
  const activeSpotlightToken =
    nowCallingTickets.length > 0 ? nowCallingTickets[activeCallingIndex] : null;

  const timeStr = currentTime
    ? currentTime.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '--:--:--';
  const dateStr = currentTime
    ? currentTime.toLocaleDateString([], {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  const bookingPath = selfServeModeEnabled ? '/checkin' : '/booking';
  const qrParams = new URLSearchParams();
  if (typeof serviceId === 'string' && serviceId) qrParams.set('serviceId', serviceId);
  if (typeof queueId === 'string' && queueId) qrParams.set('queueId', queueId);
  if (typeof locationId === 'string' && locationId) qrParams.set('locationId', locationId);
  const qrQs = qrParams.toString();

  const joinUrl =
    tenantSubdomain || customPortalDomain
      ? `${getTenantUrl(tenantSubdomain, bookingPath, customPortalDomain)}${qrQs ? `?${qrQs}` : ''}`
      : '';

  const isDaylight = tvDisplay.theme === 'daylight';
  const isMidnight = tvDisplay.theme === 'midnight';

  const shellClass = isDaylight
    ? 'bg-slate-100 text-slate-900'
    : isMidnight
      ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white'
      : 'bg-[#07090E] text-white';

  const cardClass = isDaylight
    ? 'bg-white border-slate-200/90 shadow-sm'
    : isMidnight
      ? 'bg-slate-900/75 border-indigo-400/20 backdrop-blur-md shadow-xl'
      : 'bg-zinc-900/90 border-zinc-800 shadow-xl';

  const mutedText = isDaylight ? 'text-slate-500' : 'text-zinc-400';
  const subtleSurface = isDaylight
    ? 'bg-slate-100/80 border-slate-200'
    : 'bg-zinc-800/60 border-zinc-700/50';

  const totalWaitMins = upcomingTokens.reduce(
    (acc, t) => acc + (t.emaExpectedDuration || t.expectedDuration || 12),
    0,
  );

  const tvPortalTenant = {
    name: tenantName,
    subdomain: tenantSubdomain,
    customPortalDomain,
    customPortalDomainVerified: Boolean(customPortalDomain),
    branding,
    planFeatures,
  };
  const isWhiteLabeled = Boolean(planFeatures?.whiteLabeling || planFeatures?.poweredByBadge === false);

  return (
    <CustomerPortalShell
      tenant={tvPortalTenant}
      title={`${tenantName} | Live Queue Display`}
      mode="tv"
      maxWidth="full"
    >
    <div
      className={`min-h-dvh lg:w-screen lg:h-screen lg:overflow-hidden overflow-y-auto select-none flex flex-col justify-between p-4 sm:p-5 lg:p-6 transition-colors ${shellClass}`}
    >
      <Head>
        <style>{`
          body { margin: 0; background: ${isDaylight ? '#f1f5f9' : '#07090e'}; }
          @media (min-width: 1024px) { body { overflow: hidden; } }
          .ticker-scroll { animation: ticker 32s linear infinite; }
          @keyframes ticker { 0% { transform: translateX(100vw); } 100% { transform: translateX(-100%); } }
          .wave-bar { animation: wave 1.1s ease-in-out infinite; }
          @keyframes wave { 0%, 100% { transform: scaleY(0.3); } 50% { transform: scaleY(1); } }
          :root { --primary-color: ${branding?.primaryColor || DEFAULT_BRAND_COLOR}; }
        `}</style>
      </Head>

      {/* Non-blocking corner audio activation prompt (keeps unattended TV displays readable on boot) */}
      {!audioEnabled && (
        <button
          type="button"
          data-testid="tv-audio-unlock"
          onClick={() => {
            setAudioEnabled(true);
            playChimeSound(ttsConfig.chimeStyle || 'classic').catch(() => {});
            if ('speechSynthesis' in window) {
              const u = new SpeechSynthesisUtterance('');
              u.volume = 0;
              window.speechSynthesis.speak(u);
            }
          }}
          className="fixed bottom-16 right-4 z-50 inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-500/40 bg-zinc-900/95 px-4 py-2 text-xs font-bold text-amber-400 shadow-lg backdrop-blur-md transition-colors hover:bg-zinc-800 cursor-pointer"
        >
          <Volume2 className="size-4 shrink-0" />
          <span>Enable Voice &amp; Chime Audio</span>
        </button>
      )}

      {/* Top Header Bar */}
      <header
        className={`flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 rounded-2xl border backdrop-blur-md shrink-0 mb-4 ${cardClass}`}
      >
        <div className="flex items-center gap-4 min-w-0">
          {branding?.logoUrl ? (
            <Image
              src={branding.logoUrl}
              alt="Logo"
              width={200}
              height={44}
              className="h-10 w-auto object-contain"
              unoptimized
            />
          ) : isWhiteLabeled ? (
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-xl font-black text-lg"
              style={{
                backgroundColor: 'var(--brand, var(--primary-color))',
                color: 'var(--brand-fg, #ffffff)',
              }}
              aria-hidden="true"
            >
              {(tenantName || 'Q').trim().charAt(0).toUpperCase()}
            </div>
          ) : (
            <Logo width={140} height={26} forceTheme={isDaylight ? 'light' : 'dark'} />
          )}

          <div className={`h-8 w-px ${isDaylight ? 'bg-slate-200' : 'bg-zinc-800'}`} />

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="font-extrabold text-lg tracking-tight truncate">{tenantName}</h1>
              <span
                className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider shrink-0 ${
                  isSocketConnected
                    ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isSocketConnected ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {isSocketConnected ? 'Live' : 'Reconnecting'}
              </span>
              {ttsConfig.enabled && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 text-[10px] font-bold uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" />
                  {ttsConfig.bilingualEnabled ? 'Bilingual AI Voice' : 'AI Voice'}
                </span>
              )}
            </div>
            <p className={`text-xs font-medium truncate ${mutedText}`}>
              {queueInfo?.serviceName ? (
                <>
                  <span className="text-amber-500 font-semibold">{queueInfo.serviceName}</span>
                  {queueInfo.name && <span className="mx-2 opacity-50">•</span>}
                  <span>{queueInfo.name}</span>
                </>
              ) : queueInfo?.name ? (
                <span>{queueInfo.name}</span>
              ) : locationId ? (
                'Branch Waiting Room Display'
              ) : (
                'Central Lobby Queue Management'
              )}
            </p>
          </div>
        </div>

        {isPaused && (
          <div className="flex items-center gap-2 bg-amber-500/15 border border-amber-500/40 text-amber-500 px-4 py-1.5 rounded-xl animate-pulse">
            <PauseCircle className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Service Temporarily Paused
            </span>
          </div>
        )}

        <div className="flex items-center gap-3">
          {tvDisplay.showClock && (
            <div className="text-right mr-1">
              <p className="font-mono font-black text-2xl tracking-tight tabular-nums leading-none">
                {timeStr}
              </p>
              <p className={`text-[11px] font-medium mt-0.5 ${mutedText}`}>{dateStr}</p>
            </div>
          )}

          <button
            onClick={() => {
              setIsMuted((m) => !m);
              if (!isMuted) window.speechSynthesis?.cancel();
            }}
            className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${subtleSurface}`}
            title={isMuted ? 'Unmute announcements' : 'Mute announcements'}
          >
            {isMuted ? (
              <VolumeX className="w-5 h-5 text-rose-500" />
            ) : (
              <Volume2 className="w-5 h-5 text-emerald-500" />
            )}
          </button>

          <button
            onClick={toggleFullscreen}
            className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${subtleSurface}`}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen display'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Grid */}
      <main className="grid grid-cols-12 gap-5 flex-1 min-h-0">
        {/* LEFT COLUMN */}
        <section className="col-span-12 lg:col-span-7 flex flex-col gap-4 min-h-0 h-full">
          {/* 1. NOW CALLING SPOTLIGHT CARD */}
          <div
            className={`rounded-3xl border-2 flex flex-col p-6 transition-all duration-500 relative overflow-hidden ${
              tvDisplay.showQrCode ? 'shrink-0' : 'flex-1'
            } ${
              activeSpotlightToken
                ? isDaylight
                  ? 'bg-gradient-to-br from-amber-50 via-white to-amber-50/40 border-amber-400 shadow-[0_12px_40px_rgba(245,158,11,0.16)]'
                  : 'bg-gradient-to-br from-amber-950/40 via-zinc-900/90 to-zinc-950 border-amber-500/80 shadow-[0_0_60px_rgba(245,158,11,0.22)]'
                : cardClass
            }`}
            style={{ minHeight: activeSpotlightToken ? '340px' : '240px' }}
          >
            <div className="absolute -top-24 -left-24 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex items-center justify-between mb-2 z-10">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-3.5 h-3.5 rounded-full ${
                    activeSpotlightToken ? 'bg-amber-400 animate-ping' : 'bg-zinc-500'
                  }`}
                />
                <h2
                  className={`text-sm font-black uppercase tracking-[0.2em] ${
                    activeSpotlightToken ? 'text-amber-500' : mutedText
                  }`}
                >
                  {activeSpotlightToken ? 'Now Calling' : 'Lobby Status'}
                </h2>
              </div>

              <div className="flex items-center gap-3">
                {isSpeaking && (
                  <div className="flex items-center gap-1 bg-amber-500/15 border border-amber-500/30 px-3 py-1 rounded-full">
                    <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest mr-1">
                      Announcing
                    </span>
                    {[2, 4, 6, 8, 5, 3, 7, 4].map((h, i) => (
                      <div
                        key={i}
                        className="wave-bar w-1 bg-amber-500 rounded-full"
                        style={{ height: `${h * 2.2}px`, animationDelay: `${i * 0.12}s` }}
                      />
                    ))}
                  </div>
                )}

                {nowCallingTickets.length > 1 && (
                  <div className={`flex items-center gap-2 border px-3 py-1 rounded-full ${subtleSurface}`}>
                    <span className="text-xs text-amber-500 font-bold">
                      Call {activeCallingIndex + 1} of {nowCallingTickets.length}
                    </span>
                    <div className="flex items-center gap-1">
                      {nowCallingTickets.map((_, i) => (
                        <div
                          key={i}
                          className={`h-1.5 rounded-full transition-all ${
                            i === activeCallingIndex ? 'w-4 bg-amber-500' : 'w-1.5 bg-zinc-500'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 flex flex-col justify-center items-center py-2 z-10">
              <AnimatePresence mode="wait">
                {activeSpotlightToken ? (
                  <motion.div
                    key={activeSpotlightToken.id}
                    initial={{ opacity: 0, scale: 0.92, y: 15 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -15 }}
                    transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                    className="flex flex-col items-center text-center w-full"
                  >
                    <div className="text-7xl sm:text-8xl lg:text-9xl font-black font-mono tracking-tight text-amber-500 drop-shadow-[0_0_24px_rgba(245,158,11,0.3)] leading-none my-1">
                      {activeSpotlightToken.displayId}
                    </div>

                    <div className="mt-2 mb-4 max-w-full px-4">
                      {tvPrivacyMode === 'TICKET_ONLY' ? (
                        <p className="text-2xl sm:text-3xl font-extrabold text-amber-500/90 tracking-wider uppercase">
                          {activeSpotlightToken.queueName ||
                            activeSpotlightToken.serviceName ||
                            'Now Serving'}
                        </p>
                      ) : (
                        <p className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-wide truncate">
                          {formatTvCustomerName(activeSpotlightToken.customerName, tvPrivacyMode)}
                        </p>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-3 bg-amber-500/15 border-2 border-amber-500/40 rounded-2xl px-8 py-3.5 shadow-lg">
                      <ArrowRight className="w-6 h-6 text-amber-500 shrink-0" strokeWidth={3} />
                      <span className="text-xl sm:text-2xl font-black text-amber-500 tracking-wide">
                        {activeSpotlightToken.resourceName || 'Service Desk'}
                      </span>
                    </div>

                    {activeSpotlightToken.serviceName && (
                      <p className={`text-xs font-semibold uppercase tracking-widest mt-3 ${mutedText}`}>
                        Service: <span className="font-bold">{activeSpotlightToken.serviceName}</span>
                      </p>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center justify-center text-center py-6"
                  >
                    <div className={`w-16 h-16 rounded-2xl border flex items-center justify-center mb-3 ${subtleSurface}`}>
                      <Clock className="w-8 h-8 text-amber-500" />
                    </div>
                    <h3 className="text-2xl font-bold mb-1">Queue Calling Ready</h3>
                    <p className={`text-sm max-w-sm ${mutedText}`}>
                      Please have your ticket ready. When your number is called, proceed to the designated desk.
                    </p>
                    <div className={`mt-4 flex items-center gap-4 text-xs font-mono ${mutedText}`}>
                      <span>
                        Waiting: <strong>{upcomingTokens.length}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Desks: <strong className="text-emerald-500">Active</strong>
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {nowCallingTickets.length > 1 && (
              <div className={`pt-3 border-t z-10 ${isDaylight ? 'border-slate-200' : 'border-zinc-800/80'}`}>
                <p className={`text-[10px] font-bold uppercase tracking-wider mb-1.5 ${mutedText}`}>
                  Currently Summoned Across Desks:
                </p>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {nowCallingTickets.map((t, idx) => (
                    <div
                      key={t.id}
                      onClick={() => setCallingIndex(idx)}
                      className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs cursor-pointer transition-all ${
                        idx === activeCallingIndex
                          ? 'bg-amber-500/20 border-amber-500 font-bold ring-1 ring-amber-500/30'
                          : `${subtleSurface} opacity-80 hover:opacity-100`
                      }`}
                    >
                      <span className="font-mono font-bold text-amber-500">{t.displayId}</span>
                      {tvPrivacyMode !== 'TICKET_ONLY' && (
                        <span className="truncate max-w-[90px]">
                          {formatTvCustomerName(t.customerName, tvPrivacyMode)}
                        </span>
                      )}
                      <span className={`font-medium ${mutedText}`}>→ {t.resourceName}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. LOBBY SELF CHECK-IN & SMART QR CARD */}
          {tvDisplay.showQrCode && (
            <div
              className={`flex-[1.2] rounded-3xl border flex flex-col sm:flex-row items-stretch justify-between relative overflow-hidden ${cardClass}`}
              style={{ minHeight: '260px' }}
            >
              <div className="flex-1 z-10 flex flex-col justify-between p-5 sm:p-7 min-w-0 sm:pr-4 gap-4">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-500 text-xs font-bold uppercase tracking-wider w-fit">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {selfServeModeEnabled ? 'Self-Serve Check-In' : 'Join Queue Mobile'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                      {selfServeModeEnabled
                        ? 'Scan QR Code to Check In'
                        : 'Scan to Take Your Ticket'}
                    </h3>
                    <p className={`text-xs sm:text-sm mt-1 leading-relaxed ${mutedText}`}>
                      Scan with your phone camera to join, track live queue progress, and get turn alerts.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  {tvDisplay.showEstimatedWait && (
                    <div className={`p-3 rounded-2xl border text-xs ${subtleSurface}`}>
                      <span className={`block text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                        Estimated Wait
                      </span>
                      <span className="text-emerald-500 font-mono font-bold text-base sm:text-lg">
                        {upcomingTokens.length > 0 ? `~${totalWaitMins} mins` : 'Immediate'}
                      </span>
                    </div>
                  )}
                  <div className={`p-3 rounded-2xl border text-xs ${subtleSurface}`}>
                    <span className={`block text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                      In Line / Booked
                    </span>
                    <span className="text-amber-500 font-mono font-bold text-base sm:text-lg">
                      {upcomingTokens.length} Customer
                      {upcomingTokens.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="sm:w-52 lg:w-auto lg:h-full aspect-square shrink-0 bg-white flex flex-col items-center justify-center p-4 relative select-none shadow-2xl">
                {joinUrl ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <QRCode
                      value={joinUrl}
                      size={320}
                      fgColor="#09090b"
                      bgColor="#ffffff"
                      style={{
                        height: '100%',
                        width: '100%',
                        maxHeight: '100%',
                        maxWidth: '100%',
                        objectFit: 'contain',
                      }}
                    />
                  </div>
                ) : (
                  <div className="w-full h-full bg-zinc-100 flex items-center justify-center text-zinc-500 font-mono text-xs">
                    Loading QR...
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN */}
        <section className="col-span-12 lg:col-span-5 flex flex-col gap-4 min-h-0 h-full">
          {/* 1. NEXT UP IN QUEUE */}
          <div className={`flex-1 rounded-3xl border p-5 flex flex-col overflow-hidden ${cardClass}`}>
            <div
              className={`flex items-center justify-between pb-3 mb-3 border-b shrink-0 ${
                isDaylight ? 'border-slate-200' : 'border-zinc-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-500" />
                <h3 className="text-xs font-black uppercase tracking-[0.2em]">
                  Next Up in Queue
                </h3>
              </div>
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-500 border border-sky-500/30">
                {upcomingTokens.length} in Line
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-0">
              <AnimatePresence initial={false}>
                {upcomingTokens.slice(0, 6).map((t, idx) => {
                  const isScheduled =
                    t.currentState === 'SCHEDULED' ||
                    t.currentState === 'CREATED' ||
                    !!t.scheduledTime;
                  const schedDate = t.scheduledTime ? new Date(t.scheduledTime) : null;
                  const minsUntil =
                    schedDate && currentTime
                      ? Math.round((schedDate.getTime() - currentTime.getTime()) / 60000)
                      : null;
                  const timeFormatted = schedDate
                    ? formatBranchTime(schedDate, queueInfo?.timezone, { hour: '2-digit', minute: '2-digit' })
                    : null;

                  return (
                    <motion.div
                      key={t.id}
                      layout
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.2 }}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${subtleSurface}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 font-mono ${
                            idx === 0
                              ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                              : isScheduled
                                ? 'bg-sky-500/20 text-sky-500 border border-sky-500/30'
                                : 'bg-zinc-500/15 opacity-80'
                          }`}
                        >
                          #{idx + 1}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-black font-mono text-base text-amber-500 tabular-nums">
                              {t.displayId}
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                                isScheduled
                                  ? 'bg-sky-500/15 text-sky-500 border border-sky-500/30'
                                  : t.currentState === 'CHECKED_IN'
                                    ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                                    : 'bg-zinc-500/15 opacity-80'
                              }`}
                            >
                              {isScheduled
                                ? `Slot: ${timeFormatted || 'Booked'}`
                                : t.currentState === 'CHECKED_IN'
                                  ? 'Checked In'
                                  : 'Waiting'}
                            </span>
                          </div>
                          <p className="text-base font-bold truncate mt-0.5">
                            {tvPrivacyMode === 'TICKET_ONLY'
                              ? t.serviceName || t.queueName || 'Waiting Visitor'
                              : formatTvCustomerName(t.customerName, tvPrivacyMode)}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className={`text-xs font-semibold block truncate max-w-[130px] ${mutedText}`}>
                          {t.serviceName || t.queueName || 'General'}
                        </span>
                        {tvDisplay.showEstimatedWait && (
                          <span className={`text-[11px] font-mono font-medium ${mutedText}`}>
                            {isScheduled && minsUntil !== null
                              ? minsUntil <= 0
                                ? 'Ready now'
                                : `in ${minsUntil}m`
                              : idx === 0
                                ? 'Next caller'
                                : `~${upcomingTokens
                                    .slice(0, idx)
                                    .reduce(
                                      (sum, u) => sum + (u.emaExpectedDuration || u.expectedDuration || 10),
                                      0,
                                    )}m wait`}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {upcomingTokens.length === 0 && (
                <div className={`h-full flex flex-col items-center justify-center text-center p-6 ${mutedText}`}>
                  <Users className="w-8 h-8 mb-2 opacity-40" />
                  <p className="text-sm font-semibold">No customers waiting</p>
                  <p className="text-xs opacity-75 mt-0.5">The queue is currently clear</p>
                </div>
              )}
            </div>
          </div>

          {/* 2. RECENTLY PROCESSED */}
          {tvDisplay.showRecentlyServed && (
            <div className={`h-[38%] rounded-3xl border p-5 flex flex-col overflow-hidden ${cardClass}`}>
              <div
                className={`flex items-center justify-between pb-2.5 mb-2.5 border-b shrink-0 ${
                  isDaylight ? 'border-slate-200' : 'border-zinc-800'
                }`}
              >
                <h3 className={`text-xs font-black uppercase tracking-[0.2em] ${mutedText}`}>
                  At Desks / Recent
                </h3>
                <span className={`text-xs font-mono ${mutedText}`}>
                  {recentlyServed.length} history
                </span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
                <AnimatePresence initial={false}>
                  {recentlyServed.slice(0, 4).map((t, idx) => (
                    <motion.div
                      key={t.id + idx}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.9 }}
                      exit={{ opacity: 0 }}
                      className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${subtleSurface}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono font-bold text-sm">{t.displayId}</span>
                        {tvPrivacyMode !== 'TICKET_ONLY' && (
                          <span className={`font-medium truncate max-w-[100px] ${mutedText}`}>
                            {formatTvCustomerName(t.customerName, tvPrivacyMode)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-[10px] font-medium ${mutedText}`}>
                          → {t.resourceName}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                            t.currentState === 'COMPLETED'
                              ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/20'
                              : t.currentState === 'IN_SERVICE'
                                ? 'bg-amber-500/15 text-amber-500 border border-amber-500/20'
                                : 'bg-zinc-500/15 opacity-75'
                          }`}
                        >
                          {t.currentState === 'COMPLETED'
                            ? 'Done'
                            : t.currentState === 'IN_SERVICE'
                              ? 'In Service'
                              : 'Called'}
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {recentlyServed.length === 0 && (
                  <div className={`h-full flex items-center justify-center text-xs italic ${mutedText}`}>
                    No recent activity recorded
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* BOTTOM TICKER TAPE */}
      <footer
        className="h-10 mt-3 rounded-xl border flex items-center overflow-hidden relative shrink-0"
        style={{
          backgroundColor: 'var(--brand-soft)',
          borderColor: 'var(--brand-border)',
        }}
      >
        <div
          className="flex items-center gap-6 whitespace-nowrap ticker-scroll font-bold text-xs relative z-10"
          style={{ color: isDaylight ? 'var(--brand-ink)' : (branding?.primaryColor || '#60A5FA') }}
        >
          {tvDisplay.tickerMessage ? (
            <>
              <span>{tvDisplay.tickerMessage}</span>
              <span>•</span>
              <span>{tvDisplay.tickerMessage}</span>
            </>
          ) : (
            <>
              <span>Welcome to {tenantName}</span>
              <span>•</span>
              <span>Please proceed promptly to your assigned desk when your ticket is announced</span>
              <span>•</span>
              <span>Scan the QR code on screen to check in or track your live turn progress</span>
              <span>•</span>
              <span>Thank you for your patience</span>
            </>
          )}
        </div>
      </footer>
    </div>
    </CustomerPortalShell>
  );
}
