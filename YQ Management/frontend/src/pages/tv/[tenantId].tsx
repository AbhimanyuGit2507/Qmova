import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import Head from 'next/head';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { io } from 'socket.io-client';
import { Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import {
  DEFAULT_TTS_CONFIG,
  DEFAULT_TV_DISPLAY_CONFIG,
  normalizeTtsConfig,
  normalizeTvDisplayConfig,
  type TtsAnnouncementConfig,
  type TvDisplayConfig,
  wantsNoBadge,
} from '@yq/shared';
import { Logo } from '../../components/Logo';
import { CustomerPortalShell } from '../../components/customer/CustomerPortalShell';
import { ConnectionBanner } from '../../components/offline/ConnectionBanner';
import { TvBeingHelped, TvCallPanel, TvJoin, TvNextInLine } from '../../components/tv/TvBoard';
import css from '../../components/tv/tv-board.module.css';
import { TV_THEMES, callColours } from '../../components/tv/tv-colours';
import type {
  CalledToken,
  TvBranding,
  TvPlanFeatures,
  TvPrivacyMode,
  TvQueueInfo,
  TvQueueStatusEvent,
  TvRawVisitRecord,
  TvVisitSocketPayload,
  UpcomingToken,
} from '../../components/tv/tv-types';
import { fetchApi, getBackendUrl } from '../../lib/api';
import { formatBranchTime } from '../../lib/branch-time';
import { readEntry, saveEntry } from '../../lib/offline/device-cache';
import { playAnnouncementSequence, playChimeSound } from '../../lib/tts-player';
import { getTenantUrl } from '../../lib/utils';

const ticketOf = (d: TvRawVisitRecord) => d.displayId || d.ticketNumber || `#${d.id?.substring(0, 5)}`;

export default function TVDisplay() {
  const router = useRouter();
  const { tenantId, queueId, locationId, serviceId } = router.query;
  const department = typeof router.query.department === 'string' ? router.query.department : '';

  // State
  const [upcomingTokens, setUpcomingTokens] = useState<UpcomingToken[]>([]);
  /** Called and being helped, newest first, as the server last said. */
  const [calledTokens, setCalledTokens] = useState<CalledToken[]>([]);

  const [isMuted, setIsMuted] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [announcementQueue, setAnnouncementQueue] = useState<CalledToken[]>([]);

  const [ttsConfig, setTtsConfig] = useState<TtsAnnouncementConfig>(DEFAULT_TTS_CONFIG);
  const [tvDisplay, setTvDisplay] = useState<Required<TvDisplayConfig>>(
    DEFAULT_TV_DISPLAY_CONFIG,
  );
  const [tvPrivacyMode, setTvPrivacyMode] = useState<TvPrivacyMode>('TICKET_ONLY');

  const [branding, setBranding] = useState<TvBranding>(null);
  const [hidesQmova, setHidesQmova] = useState(true);
  const [planFeatures, setPlanFeatures] = useState<TvPlanFeatures>(null);
  const [tenantName, setTenantName] = useState<string>('Queue Display');
  const [tenantSubdomain, setTenantSubdomain] = useState<string>('');
  const [customPortalDomain, setCustomPortalDomain] = useState<string | null>(null);
  const [selfServeModeEnabled, setSelfServeModeEnabled] = useState(false);
  const [queueInfo, setQueueInfo] = useState<TvQueueInfo | null>(null);
  /** Shown while nobody can join, for example during a break. */
  const [pausedNote, setPausedNote] = useState('');
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date | null>(null);

  const isMutedRef = useRef(isMuted);
  const audioEnabledRef = useRef(audioEnabled);
  const isSpeakingRef = useRef(false);
  /** The last call seen for each visit. Empty until the first list has arrived. */
  const knownCallsRef = useRef<Map<string, string> | null>(null);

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
    const interval = setInterval(syncClock, 5000);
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

    playAnnouncementSequence(
      ttsConfig,
      {
        token: nextToken.displayId || 'A1',
        name: nextToken.customerName || 'Customer',
        service: nextToken.serviceName || 'your visit',
        resource: nextToken.resourceName || 'the front desk',
        location: nextToken.locationName || queueInfo?.locationName || '',
      },
      tvPrivacyMode,
    )
      .catch(() => {})
      .finally(() => {
        isSpeakingRef.current = false;
        setAnnouncementQueue((prev) => prev.slice(1));
      });
  }, [announcementQueue, audioEnabled, ttsConfig, tvPrivacyMode, queueInfo?.locationName]);

  const buildFilterQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (typeof locationId === 'string' && locationId) qs.set('locationId', locationId);
    if (typeof serviceId === 'string' && serviceId) qs.set('serviceId', serviceId);
    if (department) qs.set('department', department);
    const str = qs.toString();
    return str ? `?${str}` : '';
  }, [locationId, serviceId, department]);

  // The last board is kept on this device, without names, so a reload offline still shows the line.
  const deviceEntry = `tv.${[tenantId, queueId, locationId, serviceId, department].map((v) => v || 'all').join('.')}`;
  const [asOf, setAsOf] = useState<number | null>(null);
  const [failedParts, setFailedParts] = useState<Record<string, boolean>>({});
  const settle = useCallback((part: string, ok: boolean) => {
    setFailedParts((prev) => (Boolean(prev[part]) === !ok ? prev : { ...prev, [part]: !ok }));
  }, []);

  // The waiting list
  const fetchUpcomingTokens = useCallback(() => {
    if (!tenantId) return;
    const url = queueId
      ? `/queue/public/${queueId}/tokens`
      : `/tenant/public/${tenantId}/upcoming-tokens${buildFilterQuery()}`;

    fetchApi(url)
      .then((data) => {
        if (Array.isArray(data)) {
          const list: UpcomingToken[] = (data as TvRawVisitRecord[])
            .filter((d) =>
              ['WAITING', 'CHECKED_IN', 'SCHEDULED', 'CREATED'].includes(d.currentState || ''),
            )
            .map((d) => ({
              id: d.id,
              displayId: ticketOf(d),
              customerName: d.customer?.name,
              serviceName: d.service?.name,
              currentState: d.currentState,
              scheduledTime: d.scheduledTime,
              waitMinutes: d.waitMinutes,
              joinWaitMinutes: d.joinWaitMinutes,
            }));
          setUpcomingTokens(list);
          setAsOf(Date.now());
          settle('upcoming', true);
          saveEntry(`${deviceEntry}.next`, list.map((t) => ({ ...t, customerName: undefined })));
        } else settle('upcoming', false);
      })
      .catch(() => settle('upcoming', false));
  }, [queueId, tenantId, buildFilterQuery, deviceEntry, settle]);

  /** Says a call out loud once, whether the live connection or the list brought it. */
  const noteCall = useCallback((call: CalledToken) => {
    const known = knownCallsRef.current;
    if (!known || !call.calledAt || (known.get(call.id) ?? '') >= call.calledAt) return;
    known.set(call.id, call.calledAt);
    if (!audioEnabledRef.current || isMutedRef.current) return;
    setAnnouncementQueue((prev) => (prev.some((t) => t.id === call.id) ? prev : [...prev, call]));
  }, []);

  // Who is called and who is being helped
  const fetchCalled = useCallback(() => {
    if (!tenantId) return;
    const url = queueId
      ? `/queue/public/${queueId}/recently-called`
      : `/tenant/public/${tenantId}/recently-called${buildFilterQuery()}`;

    fetchApi(url)
      .then((data) => {
        if (!Array.isArray(data)) return settle('called', false);
        const tokens: CalledToken[] = (data as TvRawVisitRecord[]).map((d) => ({
          id: d.id,
          displayId: ticketOf(d),
          customerName: d.customer?.name,
          resourceName: d.calledTo ?? undefined,
          serviceName: d.service?.name,
          locationName: d.location?.name,
          currentState: d.currentState,
          calledAt: d.calledAt ?? undefined,
        }));
        setCalledTokens(tokens);
        // A screen that was just switched on shows open calls but does not read them out again.
        knownCallsRef.current ??= new Map(tokens.map((t) => [t.id, t.calledAt ?? '']));
        tokens.forEach(noteCall);
        settle('called', true);
        saveEntry(`${deviceEntry}.called`, tokens.map((t) => ({ ...t, customerName: undefined })));
      })
      .catch(() => settle('called', false));
  }, [queueId, tenantId, buildFilterQuery, deviceEntry, settle, noteCall]);

  // Nothing loaded yet and the server is out of reach: show what this screen last had.
  const boardFailed = Boolean(failedParts.upcoming || failedParts.called);
  useEffect(() => {
    if (!boardFailed || asOf !== null) return;
    const next = readEntry<UpcomingToken[]>(`${deviceEntry}.next`);
    const called = readEntry<CalledToken[]>(`${deviceEntry}.called`);
    if (!next) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- device storage is only readable after mount
    setUpcomingTokens(next.data);
    // A call from before the connection dropped may be long over.
    if (called) setCalledTokens(called.data.filter((t) => t.currentState !== 'CALLED'));
    setAsOf(next.savedAt);
  }, [boardFailed, asOf, deviceEntry]);

  // Workspace name, colours, privacy and voice. A lobby screen stays on for
  // weeks, so look again every minute: a change must not need a reload.
  const [settingsTry, setSettingsTry] = useState(0);
  const settingsFailed = Boolean(failedParts.settings);
  useEffect(() => {
    const timer = setInterval(() => setSettingsTry((n) => n + 1), settingsFailed ? 15_000 : 60_000);
    return () => clearInterval(timer);
  }, [settingsFailed]);
  useEffect(() => {
    if (!tenantId) return;

    Promise.all([
      fetchApi(`/tenant/public/id/${tenantId}`),
      queueId ? fetchApi(`/queue/public/${queueId}`) : null,
    ])
      .then(([data, line]) => {
        const experience = data?.customerExperience;
        setTtsConfig(normalizeTtsConfig(experience?.ttsAnnouncements));
        setTvDisplay(normalizeTvDisplayConfig(experience?.tvDisplay));
        setTvPrivacyMode(data?.tvPrivacyMode ?? 'TICKET_ONLY');
        setBranding(data?.branding ?? null);
        setPlanFeatures(data?.planFeatures ?? null);
        setHidesQmova(wantsNoBadge(experience));
        if (data?.name) setTenantName(data.name);
        if (data?.subdomain) setTenantSubdomain(data.subdomain);
        setCustomPortalDomain(data?.customPortalDomainVerified ? data.customPortalDomain : null);
        setSelfServeModeEnabled(Boolean(data?.selfServeModeEnabled));
        setPausedNote(data?.isPaused ? 'Paused right now' : (line?.closedBecause ?? ''));
        if (line) {
          setQueueInfo({
            name: line.name,
            locationName: line.location?.name,
            timezone: line.location?.timezone,
          });
        }
        settle('settings', true);
      })
      .catch(() => settle('settings', false));
  }, [tenantId, queueId, settingsTry, settle]);

  useEffect(() => {
    fetchUpcomingTokens();
    fetchCalled();
  }, [fetchUpcomingTokens, fetchCalled]);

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

    socket.on('queue_status_changed', (data: TvQueueStatusEvent) => {
      if (queueId && data.queueId === queueId) setSettingsTry((n) => n + 1);
    });

    // Calls do not say which department they are for, so a department screen looks it up.
    const isForThisDepartment = async (visitId: string) => {
      if (!department || queueId) return true;
      try {
        const lists = await Promise.all(
          ['upcoming-tokens', 'recently-called'].map((list) =>
            fetchApi<{ id: string }[]>(`/tenant/public/${tenantId}/${list}${buildFilterQuery()}`),
          ),
        );
        return lists.flat().some((visit) => visit?.id === visitId);
      } catch {
        // An extra call on this screen is better than a patient nobody called.
        return true;
      }
    };

    const refresh = () => {
      fetchUpcomingTokens();
      fetchCalled();
    };

    const handleVisitCalled = async (payload: TvVisitSocketPayload) => {
      if (!payload?.visitId) return;
      if (queueId && payload.queueId && payload.queueId !== queueId) return;
      if (locationId && payload.locationId && payload.locationId !== locationId) return;
      if (serviceId && payload.serviceId && payload.serviceId !== serviceId) return;
      if (!(await isForThisDepartment(payload.visitId))) return;

      const call: CalledToken = {
        id: payload.visitId,
        displayId: payload.displayId || `#${payload.visitId.substring(0, 5).toUpperCase()}`,
        customerName: payload.customerName,
        resourceName: payload.resourceName,
        serviceName: payload.serviceName,
        locationName: payload.locationName,
        currentState: 'CALLED',
        calledAt: payload.calledAt || new Date().toISOString(),
      };
      setCalledTokens((prev) => [call, ...prev.filter((t) => t.id !== call.id)]);
      noteCall(call);
      refresh();
    };

    const handleVisitRemoved = (payload: TvVisitSocketPayload) => {
      const visitId = payload?.visitId || payload?.id;
      if (visitId) {
        setCalledTokens((prev) => prev.filter((t) => t.id !== visitId));
        setAnnouncementQueue((prev) => prev.filter((t) => t.id !== visitId));
      }
      refresh();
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
    socket.on('visit_updated', refresh);
    socket.on('visit_step_activated', refresh);

    const pollInterval = setInterval(refresh, 12000);

    return () => {
      socket.disconnect();
      clearInterval(pollInterval);
    };
  }, [tenantId, queueId, locationId, serviceId, department, buildFilterQuery, fetchUpcomingTokens, fetchCalled, noteCall]);

  // A lobby screen on a tablet or laptop must not go to sleep. A browser that
  // cannot do this simply says no.
  useEffect(() => {
    const stayAwake = () => {
      if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').catch(() => {});
    };
    stayAwake();
    document.addEventListener('visibilitychange', stayAwake);
    return () => document.removeEventListener('visibilitychange', stayAwake);
  }, []);

  const calls = calledTokens.filter((t) => t.currentState === 'CALLED');
  const beingHelped = calledTokens.filter((t) => t.currentState === 'IN_SERVICE');
  const calledIds = new Set(calls.map((t) => t.id));
  const waiting = upcomingTokens.filter((t) => !calledIds.has(t.id));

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

  const theme = TV_THEMES[tvDisplay.theme] ?? TV_THEMES.obsidian;
  const isDaylight = tvDisplay.theme === 'daylight';
  const call = useMemo(() => callColours(branding?.primaryColor, theme.bg), [branding?.primaryColor, theme.bg]);
  const colours = {
    '--tv-bg': theme.bg,
    '--tv-panel': theme.panel,
    '--tv-line': theme.line,
    '--tv-text': theme.text,
    '--tv-muted': theme.muted,
    '--tv-call': call.fill,
    '--tv-call-text': call.text,
  } as React.CSSProperties;

  const showNames = tvPrivacyMode !== 'TICKET_ONLY';
  const nothingKnown = boardFailed && asOf === null;
  const joinWait = Math.max(0, ...upcomingTokens.map((t) => t.joinWaitMinutes ?? 0));
  const showsQmova = !(planFeatures?.whiteLabeling && hidesQmova);
  const place = [queueInfo?.locationName, queueInfo?.name || department].filter(Boolean).join(', ');

  const turnSoundOn = () => {
    setAudioEnabled(true);
    playChimeSound(ttsConfig.chimeStyle || 'classic').catch(() => {});
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance('');
      u.volume = 0;
      window.speechSynthesis.speak(u);
    }
  };

  return (
    <CustomerPortalShell
      tenant={{
        name: tenantName,
        subdomain: tenantSubdomain,
        customPortalDomain,
        customPortalDomainVerified: Boolean(customPortalDomain),
        branding,
        planFeatures,
      }}
      title={`${tenantName} | Waiting room screen`}
      mode="tv"
      maxWidth="full"
    >
      <Head>
        <style>{`body { margin: 0; background: ${theme.bg}; }`}</style>
      </Head>
      <div className={css.board} style={colours}>
        {(boardFailed || settingsFailed) && (
          <div className="shrink-0 overflow-hidden rounded-2xl">
            <ConnectionBanner
              freshness={{
                what: 'the queue',
                asOf,
                failed: boardFailed,
                retry: () => {
                  fetchUpcomingTokens();
                  fetchCalled();
                },
              }}
            />
          </div>
        )}

        <header className={css.header}>
          <div className={css.brand}>
            {branding?.logoUrl && (
              <Image
                src={branding.logoUrl}
                alt=""
                width={320}
                height={80}
                style={{ width: 'auto', height: 'calc(var(--u) * 4.4)', maxWidth: 'calc(var(--u) * 20)', objectFit: 'contain' }}
                unoptimized
              />
            )}
            <div className="min-w-0">
              <h1 className={css.brandName}>{tenantName}</h1>
              {place && <p className={css.muted}>{place}</p>}
            </div>
          </div>
          <div className={css.tools}>
            {!isSocketConnected && !boardFailed && asOf !== null && (
              <span className={css.muted}>Connecting again…</span>
            )}
            {tvDisplay.showClock && currentTime && (
              <p className={css.clock}>{formatBranchTime(currentTime, queueInfo?.timezone)}</p>
            )}
            {audioEnabled ? (
              <button
                type="button"
                className={css.tool}
                onClick={() => {
                  setIsMuted((m) => !m);
                  if (!isMuted) window.speechSynthesis?.cancel();
                }}
                aria-label={isMuted ? 'Turn the sound on' : 'Turn the sound off'}
              >
                {isMuted ? <VolumeX className="size-[1.6em]" /> : <Volume2 className="size-[1.6em]" />}
              </button>
            ) : (
              <button type="button" data-testid="tv-audio-unlock" className={`${css.tool} ${css.turnOn}`} onClick={turnSoundOn}>
                <Volume2 className="size-[1.4em]" aria-hidden />
                Turn on sound
              </button>
            )}
            <button
              type="button"
              className={css.tool}
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Leave full screen' : 'Full screen'}
            >
              {isFullscreen ? <Minimize2 className="size-[1.4em]" /> : <Maximize2 className="size-[1.4em]" />}
            </button>
          </div>
        </header>

        <main className={css.main}>
          <div className={css.column}>
            <TvCallPanel calls={calls} showNames={showNames} />
            {tvDisplay.showRecentlyServed && <TvBeingHelped tickets={beingHelped} />}
          </div>
          <div className={css.column}>
            <TvNextInLine
              tickets={waiting}
              unavailable={nothingKnown}
              showNames={showNames}
              display={tvDisplay}
              timezone={queueInfo?.timezone}
            />
            {tvDisplay.showQrCode && (
              <TvJoin
                url={joinUrl}
                checkIn={selfServeModeEnabled}
                wait={tvDisplay.showEstimatedWait && !nothingKnown ? joinWait : null}
                paused={pausedNote}
              />
            )}
          </div>
        </main>

        {(tvDisplay.tickerMessage || showsQmova) && (
          <footer className={css.footer}>
            <p className={css.message}>{tvDisplay.tickerMessage}</p>
            {showsQmova && (
              <span className={css.by}>
                Runs on <Logo width={86} height={16} forceTheme={isDaylight ? 'light' : 'dark'} />
              </span>
            )}
          </footer>
        )}
      </div>
    </CustomerPortalShell>
  );
}
