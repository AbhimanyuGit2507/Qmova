import { tr, trn, useLanguage } from '@/lib/i18n';
import { isTicketCalled } from '@/lib/called';
import { customerTax } from '@/lib/tax-defaults';
import { formatBranchDate, formatBranchTime } from '@/lib/branch-time';
import { fetchApi, getBackendUrl } from "../../../../lib/api";
import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import dynamic from 'next/dynamic';
import { detectCountryCode, getInitialCountryIso } from '../../../../lib/country-codes';
const QRCode = dynamic(() => import('react-qr-code'), { ssr: false });
import {
  Download,
  Maximize2,
  CheckCircle2,
  Calendar,
  CalendarClock,
  Clock,
  MapPin,
  Route,
  RefreshCw,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { CustomerLiveAlertsBar } from '../../../../components/CustomerLiveAlertsBar';
import { downloadIcsCalendar } from '../../../../lib/calendarExport';
import { CustomerPortalShell } from '../../../../components/customer/CustomerPortalShell';
import { PhoneLookupForm } from '../../../../components/customer/PhoneLookupForm';
import { OtpVerifyForm } from '../../../../components/customer/OtpVerifyForm';
import { RescheduleModal } from '../../../../components/customer/RescheduleModal';
import { useResilientVisitSync } from '../../../../hooks/useResilientVisitSync';
import { buildTenantPortalPath } from '../../../../lib/portal-routes';
import { formatMinorCurrency } from '../../../../lib/currency';
import {
  Button,
  Dialog,
  DialogBody,
  DialogHeader,
  DialogTitle,
  Notice,
  Spinner,
} from '@/components/ui';

function maskContactValue(mode: 'phone' | 'email', val: string): string {
  const v = (val || '').trim();
  if (!v) return '';
  if (mode === 'email') {
    const [local, domain] = v.split('@');
    if (!domain) return '***';
    return `${local.slice(0, 2)}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
  }
  const digits = v.replace(/\s+/g, '');
  if (digits.length <= 4) return '••••';
  return `${digits.slice(0, Math.min(4, digits.length - 4))}••••${digits.slice(-4)}`;
}

const baseUrl = getBackendUrl();

// Helper functions for cookie and localStorage persistence
function getCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp('(^|;\\s*)' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[2]) : '';
}

function setCookie(name: string, value: string, days = 7) {
  if (typeof document === 'undefined') return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function getStoredTokens(subdomain?: string): string[] {
  if (typeof window === 'undefined') return [];
  const tokensSet = new Set<string>();

  // 1. General localStorage
  try {
    const raw = localStorage.getItem('qmova_active_tokens');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) parsed.forEach(t => t && tokensSet.add(String(t).trim()));
    }
  } catch {}

  // 2. Tenant-specific localStorage
  if (subdomain) {
    try {
      const rawSub = localStorage.getItem(`qmova_active_tokens_${subdomain}`);
      if (rawSub) {
        const parsed = JSON.parse(rawSub);
        if (Array.isArray(parsed)) parsed.forEach(t => t && tokensSet.add(String(t).trim()));
      }
    } catch {}
  }

  // 3. Document cookie
  try {
    const cookieVal = getCookie('qmova_session');
    if (cookieVal) {
      cookieVal.split(',').forEach(t => t && tokensSet.add(t.trim()));
    }
  } catch {}

  return Array.from(tokensSet).filter(Boolean);
}

function persistTokens(tokens: string[], subdomain?: string) {
  if (typeof window === 'undefined' || !tokens || tokens.length === 0) return;
  const cleanTokens = Array.from(new Set(tokens.map(t => String(t).trim()))).filter(Boolean);
  if (cleanTokens.length === 0) return;

  try {
    const existing = getStoredTokens(subdomain);
    const merged = Array.from(new Set([...existing, ...cleanTokens]));

    localStorage.setItem('qmova_active_tokens', JSON.stringify(merged));
    if (subdomain) {
      localStorage.setItem(`qmova_active_tokens_${subdomain}`, JSON.stringify(merged));
    }
    setCookie('qmova_session', merged.join(','), 7);
  } catch (e) {
    console.error('Failed to persist tokens:', e);
  }
}

export default function StatusPage() {
  useLanguage();
  const router = useRouter();
  const { subdomain } = router.query;
  const subStr = typeof subdomain === 'string' ? subdomain : undefined;

  const [activeTokens, setActiveTokens] = useState<string>('');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryChannel, setRecoveryChannel] = useState<'phone' | 'email'>('phone');
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [defaultCountry, setDefaultCountry] = useState<AnyFixMe>(() => getInitialCountryIso());
  const [otpCooldown, setOtpCooldown] = useState(0);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryOtp, setRecoveryOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const [isRecovering, setIsRecovering] = useState(false);
  const [expandedVisit, setExpandedVisit] = useState<AnyFixMe | null>(null);
  const [rescheduleVisit, setRescheduleVisit] = useState<AnyFixMe | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [visits, setVisits] = useState<AnyFixMe[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(tick);
  }, []);

  const downloadTicket = async (elementId: string, filename: string) => {
    const el = document.getElementById(elementId);
    if (!el) return;
    try {
      const dataUrl = await toPng(el, {
        cacheBust: true,
        pixelRatio: 2,
        filter: (node) =>
          !(node instanceof HTMLElement && node.dataset?.exportHide === 'true'),
      });
      const link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to download ticket', err);
    }
  };

  // Fetch Tenant logic just to get branding/colors
  const { data: tenant } = useQuery({
    queryKey: ['tenant', subdomain],
    queryFn: async () => {
      if (!subdomain) return null;
      const res = await fetch(`${baseUrl}/tenant/public/${subdomain}`);
      if (!res.ok) throw new Error(tr('Tenant not found'));
      return res.json();
    },
    enabled: !!subdomain,
  });

  useEffect(() => {
    detectCountryCode(tenant?.operatingCountries?.[0]).then((c) => {
      if (c?.country) setDefaultCountry(c.country);
    });
  }, [tenant?.operatingCountries]);

  // 1. Resolve tokens from URL and device storage on router ready
  useEffect(() => {
    if (!router.isReady) return;
    let active = true;

    queueMicrotask(() => {
      if (!active) return;

      if (router.query.recover === 'true') {
        setRecoveryMode(true);
        setIsLoading(false);
        setIsReady(true);
        return;
      }

      // A. Query tokens from URL
      let urlTokens: string[] = [];
      if (router.query.tokens) {
        if (typeof router.query.tokens === 'string') {
          urlTokens = router.query.tokens.split(',').map(s => s.trim()).filter(Boolean);
        } else if (Array.isArray(router.query.tokens)) {
          urlTokens = router.query.tokens.map(s => String(s).trim()).filter(Boolean);
        }
      }

      if (urlTokens.length > 0) {
        persistTokens(urlTokens, subStr);
        const tokenStr = urlTokens.join(',');
        setActiveTokens(tokenStr);
        setRecoveryMode(false);
        // Scrub bearer access tokens from the browser address bar after persisting locally
        if (typeof window !== 'undefined' && window.location.search.includes('tokens=')) {
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete('tokens');
          window.history.replaceState(
            window.history.state,
            '',
            `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`,
          );
        }
      } else {
        // B. Fallback to stored tokens on device without placing tokens into the URL bar
        const storedTokens = getStoredTokens(subStr);
        if (storedTokens.length > 0) {
          const tokenStr = storedTokens.join(',');
          setActiveTokens(tokenStr);
          setRecoveryMode(false);
        } else {
          setActiveTokens('');
          setRecoveryMode(true);
          setIsLoading(false);
        }
      }
      setIsReady(true);
    });

    return () => {
      active = false;
    };
  }, [router.isReady, router.query.tokens, router.query.recover, subStr]);

  // Prune completed/cancelled visits older than 24 hours from device localStorage
  const pruneExpiredTokens = useCallback((items: AnyFixMe[]) => {
    if (typeof window === 'undefined' || !Array.isArray(items)) return;
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const expiredTokens = items
      .filter((v: AnyFixMe) => {
        const isFinished = ['COMPLETED', 'NO_SHOW', 'CANCELLED'].includes(v.currentState);
        if (!isFinished) return false;
        const finishTime = v.completedAt
          ? new Date(v.completedAt).getTime()
          : v.updatedAt
          ? new Date(v.updatedAt).getTime()
          : 0;
        return finishTime > 0 && finishTime < oneDayAgo;
      })
      .map((v: AnyFixMe) => v.accessToken)
      .filter(Boolean);

    if (expiredTokens.length > 0) {
      try {
        const raw = localStorage.getItem('qmova_active_tokens');
        if (raw) {
          const current = JSON.parse(raw);
          if (Array.isArray(current)) {
            const pruned = current.filter((t: string) => !expiredTokens.includes(t));
            localStorage.setItem('qmova_active_tokens', JSON.stringify(pruned));
            if (subStr) {
              localStorage.setItem(`qmova_active_tokens_${subStr}`, JSON.stringify(pruned));
            }
          }
        }
      } catch {}
    }
  }, [subStr]);

  const applyVisitsUpdate = useCallback(
    (data: AnyFixMe) => {
      if (!Array.isArray(data)) return;
      if (data.length > 0) {
        // Stream-key SSE rows omit accessToken; keep the one we already hold.
        setVisits((prev) =>
          data.map((v: AnyFixMe) => {
            if (v?.accessToken) return v;
            const known = prev.find((p: AnyFixMe) => p?.id === v?.id);
            return known?.accessToken ? { ...v, accessToken: known.accessToken } : v;
          }),
        );
        setIsLoading(false);
        setRecoveryMode(false);
        pruneExpiredTokens(data);
      } else {
        setIsLoading(false);
        setRecoveryMode(true);
      }
    },
    [pruneExpiredTokens],
  );

  const fetchVisitsSnapshot = useCallback(async () => {
    if (!activeTokens) return;
    const data = await fetchApi<AnyFixMe[]>('/public-visit/status-multiple', {
      method: 'POST',
      body: JSON.stringify({ tokens: activeTokens.split(',').filter(Boolean) }),
    });
    applyVisitsUpdate(data);
  }, [activeTokens, applyVisitsUpdate]);

  // Read-only key for the SSE URL so access tokens never appear in it.
  // Remembered with the token set it was minted for, so a stale key is
  // never used after the tickets change.
  const [streamKeyFor, setStreamKeyFor] = useState<{ tokens: string; key: string } | null>(null);
  const streamKey = streamKeyFor?.tokens === activeTokens ? streamKeyFor.key : null;
  useEffect(() => {
    if (!isReady || !activeTokens || recoveryMode) return;
    let cancelled = false;
    fetchApi<{ key: string }>('/public-visit/stream-key', {
      method: 'POST',
      body: JSON.stringify({ tokens: activeTokens.split(',').filter(Boolean) }),
    })
      .then((res) => {
        if (!cancelled && res?.key) setStreamKeyFor({ tokens: activeTokens, key: res.key });
      })
      .catch(() => {
        // No key: snapshot polling in useResilientVisitSync keeps the page fresh.
      });
    return () => {
      cancelled = true;
    };
  }, [isReady, activeTokens, recoveryMode]);

  const allTerminal =
    visits.length > 0 &&
    visits.every((v) =>
      ['COMPLETED', 'NO_SHOW', 'CANCELLED', 'MISSED', 'ABANDONED'].includes(v.currentState),
    );

  const {
    connectionState,
    secondsAgo,
    isRefreshing,
    manualRefresh,
  } = useResilientVisitSync({
    isTerminal: !isReady || !activeTokens || recoveryMode || allTerminal,
    onFetchSnapshot: fetchVisitsSnapshot,
    sseUrl:
      isReady && activeTokens && !recoveryMode && streamKey
        ? `${baseUrl}/public-visit/stream?key=${encodeURIComponent(streamKey)}`
        : null,
    onSseEvent: (data) => {
      if (Array.isArray(data)) {
        applyVisitsUpdate(data);
      }
    },
  });

  const handleRequestOtp = async (
    channelToSend: 'phone' | 'email',
    contactVal: string,
  ) => {
    setRecoveryChannel(channelToSend);
    if (channelToSend === 'email') {
      setRecoveryEmail(contactVal);
    } else {
      setRecoveryPhone(contactVal);
    }
    setRecoveryError('');
    setIsRecovering(true);
    try {
      await fetchApi(`/public-visit/request-recovery-otp`, {
        method: 'POST',
        body: JSON.stringify({
          ...(channelToSend === 'email'
            ? { email: contactVal.trim().toLowerCase() }
            : { phone: contactVal }),
          tenantId: tenant?.id,
        }),
      });
      setOtpSent(true);
      setOtpCooldown(30);
    } catch (err: AnyFixMe) {
      setRecoveryError(err.message || tr('Unable to send verification code.'));
    } finally {
      setIsRecovering(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    setIsRecovering(true);
    try {
      const data = await fetchApi(`/public-visit/recover`, {
        method: 'POST',
        body: JSON.stringify({
          ...(recoveryChannel === 'email'
            ? { email: recoveryEmail.trim().toLowerCase() }
            : { phone: recoveryPhone }),
          tenantId: tenant?.id,
          otp: recoveryOtp,
        }),
      });

      if (data.tokens && data.tokens.length > 0) {
        persistTokens(data.tokens, subStr);
        const tokenStr = data.tokens.join(',');
        setActiveTokens(tokenStr);
        setRecoveryMode(false);
        setIsLoading(true);
      } else {
        setRecoveryError(tr('No active tickets found for this contact.'));
      }
    } catch (err: AnyFixMe) {
      setRecoveryError(err.message);
    } finally {
      setIsRecovering(false);
    }
  };

  const handleCancelVisit = async (visit: AnyFixMe) => {
    if (!visit?.accessToken) return;
    setActionError('');
    setCancellingId(visit.id);
    try {
      await fetchApi(`/public-visit/${encodeURIComponent(visit.accessToken)}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by customer from status portal' }),
      });
      setConfirmCancelId(null);
      await fetchVisitsSnapshot();
    } catch (err: AnyFixMe) {
      setActionError(err?.message || tr('Unable to cancel this booking.'));
    } finally {
      setCancellingId(null);
    }
  };

  const bookingHref = buildTenantPortalPath('/booking', router.asPath, subStr);

  if (isLoading) {
    return (
      <CustomerPortalShell tenant={tenant} title={tenant?.name ? tr('{name} | Ticket Status', { name: tenant.name }) : tr('Ticket Status')} mode="compact" maxWidth="sm">
        <div className="flex flex-col items-center justify-center py-20">
          <Spinner />
        </div>
      </CustomerPortalShell>
    );
  }

  if (recoveryMode) {
    return (
      <CustomerPortalShell
        tenant={tenant}
        title={tenant?.name ? tr('Find Tickets | {name}', { name: tenant.name }) : tr('Find my tickets')}
        onBack={() => {
          if (visits.length === 0) {
            router.push(bookingHref);
          } else {
            setRecoveryMode(false);
          }
        }}
        maxWidth="sm"
      >
        <div className="w-full max-w-md mx-auto bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          {!otpSent ? (
            <>
              <div className="text-center space-y-1.5">
                <h1 className="text-2xl font-extrabold tracking-tight text-on-surface">{tr('Find my tickets')}</h1>
                <p className="text-on-surface-variant text-sm">
                  {tr('Verify via WhatsApp or email to view and manage your active tickets.')}
                </p>
              </div>
              <PhoneLookupForm
                mode={recoveryChannel}
                onModeChange={(m) => {
                  setRecoveryChannel(m);
                  setRecoveryError('');
                }}
                defaultCountry={defaultCountry}
                loading={isRecovering}
                errorMsg={recoveryError}
                onSubmit={({ mode: m, contact }) => handleRequestOtp(m, contact)}
                submitLabel={tr('Send Code via {channel}', { channel: recoveryChannel === 'email' ? tr('Email') : 'WhatsApp' })}
              />
            </>
          ) : (
            <OtpVerifyForm
              otp={recoveryOtp}
              setOtp={setRecoveryOtp}
              channel={recoveryChannel === 'email' ? 'email' : 'whatsapp'}
              maskedTarget={maskContactValue(
                recoveryChannel,
                recoveryChannel === 'email' ? recoveryEmail : recoveryPhone,
              )}
              loading={isRecovering}
              resending={isRecovering}
              cooldownSeconds={otpCooldown}
              errorMsg={recoveryError}
              onSubmit={handleVerifyOtp}
              onResend={() =>
                handleRequestOtp(
                  recoveryChannel,
                  recoveryChannel === 'email' ? recoveryEmail : recoveryPhone,
                )
              }
              onBack={() => {
                setOtpSent(false);
                setRecoveryOtp('');
                setRecoveryError('');
              }}
              submitLabel={tr('Verify & View Tickets')}
              title={tr('Enter verification code')}
              active={recoveryMode && otpSent}
            />
          )}
        </div>
      </CustomerPortalShell>
    );
  }

  return (
    <CustomerPortalShell
      tenant={tenant}
      title={tenant?.name ? tr('{name} | Ticket Status', { name: tenant.name }) : tr('Ticket Status')}
      subtitle={tr('Live Queue & Bookings')}
      maxWidth="sm"
    >
      <div className="w-full max-w-md mx-auto flex flex-col items-center">
        <div className="w-full max-w-md p-1 sm:p-2 flex-1 flex flex-col items-center relative z-10">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex-1 w-full space-y-5 sm:space-y-6">
            <div className="text-center space-y-1.5">
              <h1 className="text-xl sm:text-2xl font-extrabold text-on-surface">{tr('Your Boarding Passes')}</h1>
              <div className="flex items-center justify-center gap-2 text-xs text-on-surface-variant">
                <span className="inline-flex items-center gap-1.5 font-semibold" aria-live="polite">
                  {connectionState === 'offline' ? (
                    <>
                      <WifiOff className="size-3.5 text-danger" />
                      <span className="text-danger">{tr('Offline')}</span>
                    </>
                  ) : connectionState === 'reconnecting' ? (
                    <>
                      <span className="size-2 rounded-full bg-warning" />
                      <span className="text-warning">{tr('Reconnecting…')}</span>
                    </>
                  ) : connectionState === 'paused' ? (
                    <>
                      <span className="size-2 rounded-full bg-on-surface-variant/50" />
                      <span>{tr('Updates complete')}</span>
                    </>
                  ) : (
                    <>
                      <span className="size-2 rounded-full bg-success" />
                      <span>{secondsAgo === 0 ? tr('Live • Just updated') : tr('Live • Updated {secondsAgo}s ago', { secondsAgo })}</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={manualRefresh}
                  disabled={isRefreshing}
                  aria-label={tr('Refresh ticket status')}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-xs font-semibold text-on-surface hover:border-primary/40 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`size-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                  {tr('Refresh')}
                </button>
              </div>
            </div>

            {actionError && <Notice tone="danger">{actionError}</Notice>}

            {(() => {
              const firstActive = visits.find(v => !['COMPLETED', 'NO_SHOW', 'CANCELLED', 'MISSED', 'ABANDONED'].includes(v.currentState));
              if (!firstActive || !tenant?.id) return null;
              const sched = firstActive.scheduledTime ? new Date(firstActive.scheduledTime) : null;
              return (
                <CustomerLiveAlertsBar
                  ticketId={firstActive.id}
                  tenantId={tenant.id}
                  customerPhone={firstActive.customer?.phone}
                  hasEmail={Boolean(firstActive.customer?.email)}
                  isServing={isTicketCalled(firstActive, nowMs) || firstActive.currentState === 'IN_SERVICE' || firstActive.currentState === 'SERVING'}
                  isCompleted={false}
                  whatsappConnected={tenant?.whatsappConnected}
                  pwaEnabled={tenant?.customerExperience?.pwa?.enabled !== false}
                  webPushEnabled={tenant?.communicationChannels?.webPush !== false}
                  emailEnabled={tenant?.communicationChannels?.email !== false}
                  pwaPromptMessage={tenant?.customerExperience?.pwa?.promptMessage}
                  connectionState={connectionState}
                  secondsAgo={secondsAgo}
                  onAddToCalendar={
                    sched
                      ? () =>
                          downloadIcsCalendar({
                            title: `${firstActive.service?.name || tr('Appointment')} at ${tenant.name}`,
                            description: tr('Ticket #{displayId} at {name}', { displayId: firstActive.displayId || firstActive.id.slice(0, 6), name: tenant.name }),
                            location: firstActive.location?.name || tenant.name,
                            startDate: sched,
                            durationMinutes: firstActive.service?.expectedDuration || 30,
                          })
                      : undefined
                  }
                  compact
                />
              );
            })()}
          
          {(() => {
            const pastVisits = visits.filter(v => ['COMPLETED', 'NO_SHOW', 'CANCELLED', 'MISSED', 'ABANDONED'].includes(v.currentState));
            const currentVisits = visits.filter(v => !['COMPLETED', 'NO_SHOW', 'CANCELLED', 'MISSED', 'ABANDONED'].includes(v.currentState));
            
            // Sort current visits: CALLED/IN_SERVICE > WAITING/CHECKED_IN > Upcoming Appointments
            currentVisits.sort((a, b) => {
              const getPriority = (v: AnyFixMe) => {
                if (isTicketCalled(v, nowMs) || ['IN_SERVICE', 'SERVING'].includes(v.currentState)) return 1;
                if (v.currentState === 'WAITING' || v.currentState === 'CHECKED_IN') return 2;
                if (v.scheduledTime) return 3;
                return 4;
              };
              const pA = getPriority(a);
              const pB = getPriority(b);
              
              if (pA !== pB) return pA - pB;
              if (pA === 3 && a.scheduledTime && b.scheduledTime) {
                return new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime();
              }
              return 0;
            });

            const renderVisitCard = (visit: AnyFixMe, isPast: boolean) => {
              const isDone = isPast;
              const isCalled = !isDone && isTicketCalled(visit, nowMs);
              const isServing = isCalled || ['IN_SERVICE', 'SERVING'].includes(visit.currentState);
              const isAppointment = visit.isScheduled || visit.appointmentId != null || visit.scheduledTime != null;
              
              // Determine if booking is "soon" (within 2 hours)
              const isSoon = isAppointment && visit.scheduledTime && !isDone && !isServing && 
                (new Date(visit.scheduledTime).getTime() - nowMs < 2 * 60 * 60 * 1000) &&
                (new Date(visit.scheduledTime).getTime() - nowMs > 0);

              const bookingDate = visit.scheduledTime
                ? new Date(visit.scheduledTime)
                : visit.waitingStart
                  ? new Date(visit.waitingStart)
                  : visit.createdAt
                    ? new Date(visit.createdAt)
                    : null;

              const branchTz = visit.location?.timezone || tenant?.timezone;
              const bookingDateStr = bookingDate
                ? formatBranchDate(bookingDate, branchTz, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                : null;

              const bookingTimeStr = bookingDate
                ? formatBranchTime(bookingDate, branchTz, {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  })
                : null;

              const completedDate = visit.completedAt ? new Date(visit.completedAt) : null;
              const completedTimeStr = completedDate
                ? formatBranchTime(completedDate, branchTz, {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  })
                : null;

              return (
                <div key={visit.id} id={`ticket-${visit.id}`} className={`bg-card rounded-2xl p-4 sm:p-6 w-full shadow-xs relative overflow-hidden border ${isDone ? 'border-border opacity-90' : 'border-border'}`}>
                  {!isDone && <div className="absolute top-0 left-0 right-0 h-1.5" style={{ backgroundColor: 'var(--brand)' }} />}
                  
                  <div className="flex justify-between items-start mb-3.5 sm:mb-4">
                    <div className="flex-1 min-w-0 pr-2 sm:pr-3">
                      <h3 className="font-bold text-base sm:text-lg text-on-surface leading-snug truncate">{visit.service?.name}</h3>
                      <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 text-xs text-on-surface-variant mt-1">
                        <span className="uppercase tracking-wider font-semibold">{isAppointment ? tr('Appointment') : tr('Walk-in')}</span>
                        {bookingDateStr && <span>•</span>}
                        {bookingDateStr && (
                          <span className="flex items-center gap-1 font-medium text-on-surface">
                            <Calendar className="size-3.5 text-on-surface-variant shrink-0" />
                            {tr('{bookingDateStr} at {bookingTimeStr}', { bookingDateStr, bookingTimeStr })}
                          </span>
                        )}
                        {visit.location?.name && (
                          <>
                            <span>•</span>
                            <span className="flex items-center gap-1 font-medium text-on-surface-variant truncate max-w-full">
                              <MapPin className="size-3 text-on-surface-variant shrink-0" />
                              <span className="truncate">{visit.location.name}</span>
                            </span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 sm:gap-2 mt-2">
                        {isSoon && (
                          <span className="text-xs uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-warning-soft text-warning">
                            {tr('Happening Soon')}
                          </span>
                        )}
                        {!isDone && !isServing && visit.position === 1 && (
                          <span className="text-xs uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-warning-soft text-warning">
                            {tr('Up Next')}
                          </span>
                        )}
                        {isServing && (
                          <span className="text-xs uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-success-soft text-success">
                            {isCalled ? tr("It's your turn") : tr('Now Serving')}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                       <span className="uppercase tracking-widest text-xs font-bold text-on-surface-variant block">{tr('Ticket')}</span>
                       <div className="font-mono text-lg sm:text-xl font-extrabold text-on-surface">{visit.displayId || visit.id.substring(0,6).toUpperCase()}</div>
                    </div>
                  </div>

                  <div className="flex justify-center mb-3.5 sm:mb-4 relative">
                    {['COMPLETED'].includes(visit.currentState) ? (
                      <div className="flex flex-col items-center justify-center p-4 sm:p-6 bg-success-soft/60 border border-success/20 rounded-xl w-full text-success">
                        <CheckCircle2 strokeWidth={1.5} className="size-12 sm:size-14 mb-2" />
                        <span className="font-bold text-base sm:text-lg">{tr('Service Completed')}</span>
                        <span className="text-xs sm:text-sm opacity-85 mt-0.5 text-center font-medium">{tr('Thank you for visiting')}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setExpandedVisit(visit)}
                        aria-label={tr('Expand QR code')}
                        className="p-3 bg-white border border-border rounded-2xl shadow-xs relative group cursor-pointer"
                      >
                        <QRCode value={visit.accessToken} size={108} style={{ height: "auto", maxWidth: "100%", width: "100%" }} />
                        <span className="sr-only">{tr('Expand ticket QR')}</span>
                      </button>
                    )}
                  </div>

                  <div data-export-hide="true" className="flex justify-center gap-2 mb-3.5 sm:mb-4">
                    <button
                      type="button"
                      onClick={() => downloadTicket(`ticket-${visit.id}`, `Ticket-${visit.displayId || visit.id.substring(0,6)}.png`)}
                      className="inline-flex min-h-11 items-center gap-1.5 px-4 bg-surface-container hover:bg-surface-container-high text-xs font-bold text-on-surface rounded-xl transition-colors cursor-pointer"
                    >
                      <Download className="size-4 shrink-0" />
                      <span>{tr('Download')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedVisit(visit)}
                      className="inline-flex min-h-11 items-center gap-1.5 px-4 bg-surface-container hover:bg-surface-container-high text-xs font-bold text-on-surface rounded-xl transition-colors cursor-pointer"
                    >
                      <Maximize2 className="size-4 shrink-0" />
                      <span>{tr('Expand')}</span>
                    </button>
                  </div>

                  {isServing && (
                    <div role="status" className="bg-success-soft border border-success/30 rounded-xl p-3 text-center mb-4">
                      <p className={`text-success font-bold ${isCalled ? 'text-lg' : 'text-sm'}`}>
                        {isCalled
                          ? tr("It's your turn · Please go to {name}", { name: visit.location?.name || tr('the service desk') })
                          : tr('Now Serving · Proceed to {name}', { name: visit.counter?.name || visit.location?.name || tr('the service desk') })}
                      </p>
                    </div>
                  )}

                  {visit.queue?.status === 'PAUSED' && !isDone && !isServing && (
                    <div className="bg-warning-soft border border-warning/30 rounded-xl p-3 text-center mb-4">
                      <p className="text-warning font-bold text-sm">{tr('Service temporarily paused. Operator is on a short break.')}</p>
                    </div>
                  )}

                  {!isServing && (
                    <div className="bg-surface-container-low p-4 rounded-xl border border-border space-y-2.5">
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="text-xs text-on-surface-variant uppercase tracking-wider font-medium">{tr('Status')}</p>
                          <p className={`font-bold capitalize ${isDone ? 'text-success' : 'text-primary'}`}>
                            {visit.currentState.replace(/_/g, ' ').toLowerCase()}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-xs text-on-surface-variant uppercase tracking-wider font-medium">
                            {isAppointment ? tr('Scheduled For') : isDone ? tr('Booking / Joined') : tr('Started Waiting')}
                          </p>
                          <p className="font-bold text-sm text-on-surface">
                            {bookingDateStr ? `${bookingDateStr} • ${bookingTimeStr}` : '—'}
                          </p>
                        </div>
                      </div>

                      {isDone && completedTimeStr && (
                        <div className="pt-2 border-t border-border flex justify-between items-center text-xs">
                          <span className="text-on-surface-variant font-medium flex items-center gap-1">
                            <Clock className="size-3.5" />
                            {tr('Completed At:')}
                          </span>
                          <span className="font-semibold text-success">
                            {completedDate && bookingDate && formatBranchDate(completedDate, branchTz) === formatBranchDate(bookingDate, branchTz)
                              ? tr('Today at {completedTimeStr}', { completedTimeStr })
                              : tr('{bookingDateStr} at {bookingTimeStr}', { bookingDateStr: completedDate ? formatBranchDate(completedDate, branchTz) : '', bookingTimeStr: completedTimeStr })}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {!isDone && !isServing && !isAppointment && visit.position > 0 && (
                    <div className="flex justify-between items-center bg-surface-container-low p-4 rounded-xl border border-border mt-2">
                      <div>
                        <p className="text-xs text-on-surface-variant uppercase">{tr('Live Position')}</p>
                        <p className="font-bold text-lg" style={{ color: 'var(--brand-ink)' }}>#{visit.position}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-on-surface-variant uppercase">{tr('Est. Wait')}</p>
                        <p className="font-bold text-on-surface">{tr('{m} min', { m: visit.estimatedWaitTime })}</p>
                      </div>
                    </div>
                  )}

                  {/* Payment, Tax and Total Breakdown */}
                  {(() => {
                    const currency = (visit.service?.priceCurrency || visit.service?.currency || 'ZAR').toUpperCase();
                    const basePriceCents = Number(visit.service?.basePrice || 0);
                    const guestsCount = 1 + (visit.accompanyingGuests || 0);

                    const invoice = visit.visitInvoice;
                    const succeededPayment = visit.bookingPayments?.find((p: AnyFixMe) => p.status === 'SUCCEEDED');
                    const isPaid = !!succeededPayment || invoice?.status === 'PAID';

                    const { taxRate, isTaxInclusive } = customerTax(tenant?.taxConfig);

                    const rawSubtotalCents = basePriceCents * guestsCount;
                    if (rawSubtotalCents <= 0 && !succeededPayment && !invoice) return null;

                    let netSubtotalCents = rawSubtotalCents;
                    let taxCents = 0;
                    let totalCents = rawSubtotalCents;

                    if (invoice) {
                      totalCents = invoice.total ?? rawSubtotalCents;
                      taxCents = invoice.totalTax ?? 0;
                      netSubtotalCents = invoice.subtotal ?? (totalCents - taxCents);
                    } else if (succeededPayment) {
                      totalCents = succeededPayment.amount ?? rawSubtotalCents;
                      if (taxRate > 0) {
                        if (isTaxInclusive) {
                          netSubtotalCents = Math.round(totalCents / (1 + taxRate / 100));
                          taxCents = totalCents - netSubtotalCents;
                        } else {
                          taxCents = Math.round(totalCents * (taxRate / 100));
                        }
                      }
                    } else if (taxRate > 0) {
                      if (isTaxInclusive) {
                        netSubtotalCents = Math.round(rawSubtotalCents / (1 + taxRate / 100));
                        taxCents = rawSubtotalCents - netSubtotalCents;
                        totalCents = rawSubtotalCents;
                      } else {
                        taxCents = Math.round(rawSubtotalCents * (taxRate / 100));
                        totalCents = rawSubtotalCents + taxCents;
                      }
                    }

                    const taxLabel = currency === 'ZAR'
                      ? `VAT (${taxRate}%${isTaxInclusive ? ` ${tr('Included')}` : ''})`
                      : currency === 'INR'
                      ? `GST (${taxRate}%${isTaxInclusive ? ` ${tr('Included')}` : ''})`
                      : `${tr('Tax')} (${taxRate}%${isTaxInclusive ? ` ${tr('Included')}` : ''})`;

                    return (
                      <div className="bg-surface-container-low p-4 rounded-xl border border-border mt-2.5 space-y-2">
                        <div className="flex items-center justify-between pb-2 border-b border-border">
                          <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">{tr('Payment & Taxes')}</span>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                            isPaid
                              ? 'bg-success-soft text-success'
                              : 'bg-warning-soft text-warning'
                          }`}>
                            {isPaid ? (
                              <>
                                <CheckCircle2 className="size-3" />{' '}{tr('Paid Online')}
                              </>
                            ) : (
                              <>
                                <span className="size-1.5 rounded-full bg-warning" />{' '}{tr('Pay at Counter')}
                              </>
                            )}
                          </span>
                        </div>

                        <div className="space-y-1 text-xs text-on-surface-variant">
                          <div className="flex justify-between">
                            <span>{trn('Service for 1 person', 'Service for {count} people', guestsCount)}</span>
                            <span className="font-medium text-on-surface font-mono">
                              {formatMinorCurrency(netSubtotalCents, currency)}
                            </span>
                          </div>
                          {taxRate > 0 && (
                            <div className="flex justify-between">
                              <span>{taxLabel}</span>
                              <span className="font-medium text-on-surface font-mono">
                                {formatMinorCurrency(taxCents, currency)}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-border flex justify-between items-baseline">
                          <span className="text-xs font-bold uppercase text-on-surface">{tr('Total Amount')}</span>
                          <span className="text-lg font-black text-on-surface font-mono">
                            {formatMinorCurrency(totalCents, currency)}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {!isDone && visit.accessToken && (
                    <div data-export-hide="true" className="mt-4 space-y-2">
                      <a
                        href={`/customer/status/${encodeURIComponent(visit.accessToken)}`}
                        className="flex items-center justify-center gap-2 w-full min-h-11 py-3 rounded-xl font-bold text-sm transition-opacity hover:opacity-90 shadow-xs"
                        style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                      >
                        <Route className="size-4" />
                        {tr('Track Full Journey')}
                        <span className="opacity-75 text-xs font-normal">→</span>
                      </a>

                      {['SCHEDULED', 'CREATED', 'WAITING', 'CHECKED_IN'].includes(visit.currentState) && (
                        <div className="flex gap-2">
                          {isAppointment && (
                            <button
                              type="button"
                              onClick={() => setRescheduleVisit(visit)}
                              className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-container-low text-xs font-bold text-on-surface hover:border-primary/40 transition-colors cursor-pointer"
                            >
                              <CalendarClock className="size-3.5 text-primary" />
                              {tr('Reschedule')}
                            </button>
                          )}
                          {confirmCancelId === visit.id ? (
                            <div className="flex-1 flex gap-1.5">
                              <Button
                                type="button"
                                size="touch"
                                variant="destructive"
                                loading={cancellingId === visit.id}
                                onClick={() => handleCancelVisit(visit)}
                                className="flex-1 text-xs font-bold"
                              >
                                {tr('Confirm Cancel')}
                              </Button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(null)}
                                className="min-h-11 px-3 rounded-xl border border-border text-xs font-semibold text-on-surface-variant cursor-pointer"
                              >
                                {tr('Keep')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(visit.id)}
                              className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-container-low text-xs font-bold text-danger hover:bg-danger-soft/50 transition-colors cursor-pointer"
                            >
                              <XCircle className="size-3.5" />
                              {tr('Cancel')}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            };

            return (
              <>
                <div className="flex flex-col gap-6 w-full">
                  {currentVisits.map(v => renderVisitCard(v, false))}
                </div>

                {pastVisits.length > 0 && (
                  <div className="w-full mt-8">
                    <div className="flex items-center gap-4 mb-6">
                      <div className="h-px bg-border flex-1" />
                      <h2 className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">{tr('Past Tickets')}</h2>
                      <div className="h-px bg-border flex-1" />
                    </div>
                    <div className="flex flex-col gap-6 w-full">
                      {pastVisits.map(v => renderVisitCard(v, true))}
                    </div>
                  </div>
                )}
              </>
            );
          })()}
          <button
            type="button"
            onClick={() => router.push(bookingHref)}
            className="w-full min-h-12 py-3.5 rounded-xl font-bold transition-opacity hover:opacity-90 cursor-pointer"
            style={{ color: 'var(--brand-ink)', backgroundColor: 'var(--brand-soft)' }}
          >
            {tr('Book Another Service')}
          </button>

          <button
            type="button"
            onClick={() => setRecoveryMode(true)}
            className="w-full min-h-12 py-3.5 rounded-xl font-bold text-on-surface bg-surface-container hover:bg-surface-container-high transition-colors mt-3 cursor-pointer"
          >
            {tr('Find Another Ticket')}
          </button>
        </motion.div>

        <Dialog open={Boolean(expandedVisit)} onOpenChange={(open) => !open && setExpandedVisit(null)} size="sm">
          {expandedVisit && (
            <>
              <DialogHeader>
                <DialogTitle>{expandedVisit.service?.name || tr('Ticket Pass')}</DialogTitle>
              </DialogHeader>
              <DialogBody className="flex flex-col items-center text-center space-y-4">
                <p className="text-on-surface-variant uppercase tracking-widest text-xs font-bold">
                  {tr('Ticket:')}{' '}
                  <span className="font-mono text-on-surface text-sm ml-1">
                    {expandedVisit.displayId || expandedVisit.id.substring(0, 6).toUpperCase()}
                  </span>
                </p>
                <div className="p-4 bg-white border border-border rounded-2xl shadow-xs w-full flex justify-center">
                  {expandedVisit.currentState === 'COMPLETED' ? (
                    <div className="flex flex-col items-center justify-center p-5 bg-success-soft rounded-xl w-full text-success">
                      <CheckCircle2 strokeWidth={1.5} className="size-16 mb-3" />
                      <span className="font-bold text-lg">{tr('Service Completed')}</span>
                    </div>
                  ) : (
                    <div className="max-w-[200px] w-full aspect-square flex items-center justify-center">
                      <QRCode value={expandedVisit.accessToken} size={180} style={{ height: 'auto', maxWidth: '100%', width: '100%' }} />
                    </div>
                  )}
                </div>
                <p className="text-xs text-on-surface-variant">
                  {tr('Show this QR code to staff at {name}.', { name: expandedVisit.location?.name || tr('the service desk') })}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    downloadTicket(
                      `ticket-${expandedVisit.id}`,
                      `Ticket-${expandedVisit.displayId || expandedVisit.id.substring(0, 6)}.png`,
                    )
                  }
                  className="w-full min-h-12 rounded-xl font-bold shadow-xs transition-opacity hover:opacity-90 flex items-center justify-center gap-2 text-sm cursor-pointer"
                  style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                >
                  <Download className="size-4 shrink-0" />
                  <span>{tr('Save Ticket to Device')}</span>
                </button>
              </DialogBody>
            </>
          )}
        </Dialog>

        {rescheduleVisit?.accessToken && (
          <RescheduleModal
            open={Boolean(rescheduleVisit)}
            onOpenChange={(open) => {
              if (!open) setRescheduleVisit(null);
            }}
            accessToken={rescheduleVisit.accessToken}
            currentScheduledTime={rescheduleVisit.scheduledTime}
            timezone={rescheduleVisit.location?.timezone || tenant?.timezone}
            onSuccess={() => {
              setRescheduleVisit(null);
              fetchVisitsSnapshot();
            }}
          />
        )}
      </div>
      </div>
    </CustomerPortalShell>
  );
}
