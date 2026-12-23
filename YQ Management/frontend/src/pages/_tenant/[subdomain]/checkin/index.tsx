import { tr, useLanguage } from '@/lib/i18n';
import { formatBranchTime, isLaterBranchDay } from '@/lib/branch-time';
import { portalBaseFromHeaders } from '@/lib/portal-routes';
import React, { useCallback, useState, useEffect } from 'react';
import { GetServerSideProps } from 'next';
import { useRouter } from 'next/router';
import { motion, AnimatePresence } from 'framer-motion';
import { detectCountryCode, getInitialCountryIso } from '../../../../lib/country-codes';
import {
  CheckCircle2,
  Clock,
  MapPin,
  ChevronRight,
  QrCode,
  Navigation,
} from 'lucide-react';
import { fetchApi } from '../../../../lib/api';
import { ssrFetch } from '../../../../lib/ssr-fetch';
import { buildTenantPortalPath } from '../../../../lib/portal-routes';
import Link from 'next/link';
import { CustomerLiveAlertsBar } from '../../../../components/CustomerLiveAlertsBar';
import { CustomerPortalShell } from '../../../../components/customer/CustomerPortalShell';
import { PhoneLookupForm } from '../../../../components/customer/PhoneLookupForm';
import { OtpVerifyForm } from '../../../../components/customer/OtpVerifyForm';
import { LiveStageTracker } from '../../../../components/customer/LiveStageTracker';
import { useResilientVisitSync } from '../../../../hooks/useResilientVisitSync';
import { trackPortalEvent } from '../../../../lib/portal-telemetry';
import { Button, Notice } from '@/components/ui';

export const getServerSideProps: GetServerSideProps = async (context) => {
  const { subdomain } = context.params as { subdomain: string };
  try {
    const res = await ssrFetch(context.req, `/tenant/public/${subdomain}`);
    if (!res.ok) return { notFound: true };
    const tenant = await res.json();
    if (!tenant.selfServeModeEnabled) {
      // The middleware says whether this visit came in under /t/<sub>.
      const base = portalBaseFromHeaders(context.req.headers);
      const query = new URLSearchParams();
      // Keep the branch and language the link was made with.
      for (const [key, value] of Object.entries(context.query)) {
        if (key !== 'subdomain' && typeof value === 'string') query.set(key, value);
      }
      const dest = `${base}/booking${query.size ? `?${query}` : ''}`;
      return { redirect: { destination: dest, permanent: false } };
    }
    return { props: { tenant } };
  } catch {
    return { notFound: true };
  }
};

type Step = 'choose' | 'phone' | 'otp' | 'visits' | 'confirmed';

interface VisitSummary {
  timezone?: string | null;
  id: string;
  displayId: string | null;
  accessToken: string;
  serviceName: string | null;
  locationName: string | null;
  scheduledTime: string | null;
  currentState: string;
  position: number;
  estimatedWaitTime: number;
  requiresCheckIn: boolean;
  counterName?: string | null;
  staffName?: string | null;
  queueId?: string;
}

const SESSION_KEY = 'checkin_session';

function maskContactValue(mode: 'phone' | 'email', val: string): string {
  const v = val.trim();
  if (!v) return '';
  if (mode === 'email') {
    const [local, domain] = v.split('@');
    if (!domain) return '***';
    const vis = local.slice(0, 2);
    return `${vis}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
  }
  const digits = v.replace(/\s+/g, '');
  if (digits.length <= 4) return '••••';
  return `${digits.slice(0, Math.min(4, digits.length - 4))}••••${digits.slice(-4)}`;
}

export default function SelfServeCheckinPage({ tenant }: { tenant: AnyFixMe }) {
  useLanguage();
  const router = useRouter();
  const { locationId } = router.query as { locationId?: string };

  const [step, setStep] = useState<Step>('choose');
  // Never offer a WhatsApp code the business cannot send.
  const whatsappOn = tenant?.communicationChannels?.whatsapp !== false;
  const [contactMode, setContactMode] = useState<'phone' | 'email'>(whatsappOn ? 'phone' : 'email');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [defaultCountry, setDefaultCountry] = useState<AnyFixMe>(() => getInitialCountryIso());
  const [otp, setOtp] = useState('');
  const [sessionToken, setSessionToken] = useState('');
  const [visits, setVisits] = useState<VisitSummary[]>([]);
  const [selectedVisit, setSelectedVisit] = useState<VisitSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [ewtSeconds, setEwtSeconds] = useState(0);

  const geofenceRequired = Boolean(tenant?.customerExperience?.geolocation?.enforceCheckinRadius);
  const subParam = typeof router.query.subdomain === 'string' ? router.query.subdomain : tenant?.subdomain;
  const bookingHref = buildTenantPortalPath('/booking', router.asPath, subParam);
  const lookupHref = buildTenantPortalPath('/booking/status', router.asPath, subParam);

  useEffect(() => {
    detectCountryCode(tenant?.operatingCountries?.[0]).then((c) => {
      if (c?.country) setDefaultCountry(c.country);
    });
    trackPortalEvent({
      tenantId: tenant?.id,
      locationId: typeof locationId === 'string' ? locationId : undefined,
      eventType: 'PORTAL_VIEW',
      source: 'self_checkin',
    });
  }, [tenant?.id, tenant?.operatingCountries, locationId]);

  // Restore saved session if still active and revalidate live visit states
  useEffect(() => {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (!saved) return;
    let active = true;
    try {
      const parsed = JSON.parse(saved);
      if (
        parsed.sessionToken &&
        parsed.tenantId === tenant.id &&
        Array.isArray(parsed.visits) &&
        parsed.visits.length > 0
      ) {
        queueMicrotask(() => {
          if (!active) return;
          setSessionToken(parsed.sessionToken);
          setPhone(parsed.phone || '');
          setEmail(parsed.email || '');
          setVisits(parsed.visits);
          setStep('visits');
        });

        Promise.all(
          (parsed.visits as VisitSummary[]).map(async (v) => {
            if (!v.accessToken) return v;
            try {
              const res = await fetchApi<AnyFixMe>(
                `/public-visit/${encodeURIComponent(v.accessToken)}`,
              );
              if (!res?.token) return v;
              return {
                ...v,
                currentState: res.token.currentState || v.currentState,
                position: typeof res.position === 'number' ? res.position : v.position,
                estimatedWaitTime:
                  typeof res.estimatedWaitTime === 'number'
                    ? res.estimatedWaitTime
                    : v.estimatedWaitTime,
                counterName: res.token.counter?.name || v.counterName,
                staffName: res.token.assignedStaff?.name || v.staffName,
                queueId: res.token.queueId || v.queueId,
              };
            } catch {
              return v;
            }
          }),
        ).then((fresh) => {
          if (active) setVisits(fresh);
        });
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
    }
    return () => {
      active = false;
    };
  }, [tenant.id]);

  const refreshSelectedVisit = useCallback(async () => {
    if (!selectedVisit?.accessToken) return;
    const res = await fetchApi<AnyFixMe>(
      `/public-visit/${encodeURIComponent(selectedVisit.accessToken)}`,
    );
    if (!res?.token) return;
    setSelectedVisit((prev) =>
      prev
        ? {
            ...prev,
            currentState: res.token.currentState,
            position: typeof res.position === 'number' ? res.position : prev.position,
            estimatedWaitTime:
              typeof res.estimatedWaitTime === 'number'
                ? res.estimatedWaitTime
                : prev.estimatedWaitTime,
            counterName: res.token.counter?.name || prev.counterName || null,
            staffName: res.token.assignedStaff?.name || prev.staffName || null,
            queueId: res.token.queueId || prev.queueId,
          }
        : prev,
    );
  }, [selectedVisit]);

  const isSelectedTerminal =
    !selectedVisit ||
    ['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes((selectedVisit.currentState || '').toUpperCase());

  const {
    connectionState,
    secondsAgo,
    isRefreshing,
    manualRefresh,
  } = useResilientVisitSync({
    isTerminal: step !== 'confirmed' || isSelectedTerminal,
    onFetchSnapshot: refreshSelectedVisit,
    socketJoin:
      step === 'confirmed' && selectedVisit
        ? {
            visitId: selectedVisit.id,
            queueId: selectedVisit.queueId,
            tenantId: tenant?.id,
          }
        : null,
  });

  // Live 1-second EWT countdown on confirmed screen
  const selectedVisitId = selectedVisit?.id;
  const selectedVisitEwtMins = selectedVisit?.estimatedWaitTime || 0;
  useEffect(() => {
    if (!selectedVisitId || step !== 'confirmed') return;
    queueMicrotask(() => {
      setEwtSeconds(Math.max(0, selectedVisitEwtMins * 60));
    });
    const secTimer = setInterval(() => {
      setEwtSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => {
      clearInterval(secTimer);
    };
  }, [selectedVisitId, selectedVisitEwtMins, step]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const sendOtpForContact = async (modeToUse: 'phone' | 'email', contactVal: string) => {
    setContactMode(modeToUse);
    if (modeToUse === 'email') {
      setEmail(contactVal);
    } else {
      setPhone(contactVal);
    }
    setLoading(true);
    setError('');
    try {
      await fetchApi('/public-checkin/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          ...(modeToUse === 'email' ? { email: contactVal.trim().toLowerCase() } : { phone: contactVal }),
          tenantId: tenant.id,
          locationId,
        }),
      });
      setStep('otp');
      setResendCooldown(45);
    } catch (e: AnyFixMe) {
      setError(e?.message || tr('Unable to send verification code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const contactVal = contactMode === 'email' ? email.trim().toLowerCase() : phone;
    if (contactMode === 'email' && (!contactVal || !contactVal.includes('@'))) {
      setError(tr('Please enter a valid email address'));
      return;
    }
    if (contactMode === 'phone' && (!contactVal || contactVal.length < 7)) {
      setError(tr('Please enter a valid phone number'));
      return;
    }
    await sendOtpForContact(contactMode, contactVal);
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (otp.length !== 6) {
      setError(tr('Please enter the 6-digit code'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchApi<{ sessionToken: string; visits: VisitSummary[] }>(
        '/public-checkin/verify-otp',
        {
          method: 'POST',
          body: JSON.stringify({
            ...(contactMode === 'email' ? { email: email.trim().toLowerCase() } : { phone }),
            tenantId: tenant.id,
            locationId,
            code: otp,
          }),
        },
      );
      setSessionToken(data?.sessionToken || '');
      setVisits(data?.visits || []);
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          sessionToken: data?.sessionToken || '',
          tenantId: tenant.id,
          phone,
          email: email.trim().toLowerCase(),
          visits: data?.visits || [],
        }),
      );
      setStep('visits');
    } catch (e: AnyFixMe) {
      setError(e?.message || tr('That code is not right. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const getOptionalLocation = (): Promise<{ latitude?: number; longitude?: number }> =>
    new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        resolve({});
        return;
      }
      if (!geofenceRequired) {
        resolve({});
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => resolve({}),
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 },
      );
    });

  const handleConfirmCheckIn = async (visit: VisitSummary) => {
    setLoading(true);
    setError('');
    try {
      const coords = await getOptionalLocation();
      const data = await fetchApi<AnyFixMe>(`/public-checkin/${visit.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          sessionToken,
          ...(coords.latitude !== undefined ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
        }),
      });
      const updated: VisitSummary = {
        ...visit,
        currentState: data?.currentState || 'CHECKED_IN',
        position: typeof data?.position === 'number' ? data.position : visit.position,
        estimatedWaitTime:
          typeof data?.estimatedWaitTime === 'number'
            ? data.estimatedWaitTime
            : visit.estimatedWaitTime,
        accessToken: data?.accessToken || visit.accessToken,
      };
      setSelectedVisit(updated);
      setEwtSeconds((updated.estimatedWaitTime || 0) * 60);
      setStep('confirmed');
      trackPortalEvent({
        tenantId: tenant?.id,
        locationId: typeof locationId === 'string' ? locationId : undefined,
        eventType: 'CHECKIN_CONFIRMED',
        hasGeolocation: coords.latitude !== undefined,
      });
    } catch (e: AnyFixMe) {
      setError(e?.message || tr('Check-in failed'));
    } finally {
      setLoading(false);
    }
  };

  const stateLabel: Record<string, string> = {
    CREATED: tr('Scheduled'),
    SCHEDULED: tr('Scheduled'),
    CHECKED_IN: tr('Checked In · Waiting'),
    WAITING: tr('Waiting'),
    CALLED: tr('Being Called Now'),
    IN_SERVICE: tr('Being Served Now'),
    COMPLETED: tr('Completed'),
  };

  const handleBackStep = () => {
    setError('');
    if (step === 'confirmed') setStep('visits');
    else if (step === 'otp') setStep('phone');
    else setStep('choose');
  };

  return (
    <CustomerPortalShell
      title={tr('Self Check-In | {name}', { name: tenant.name })}
      tenant={tenant}
      subtitle={tr('Self-Serve Arrival Check-In')}
      onBack={step !== 'choose' ? handleBackStep : undefined}
      lookupHref={lookupHref}
      maxWidth="sm"
    >
      <div className="w-full max-w-md mx-auto py-4">
        <AnimatePresence mode="wait">
          {/* STEP: Choose Journey */}
          {step === 'choose' && (
            <motion.div
              key="choose"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="space-y-6"
            >
              <div className="space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
                  {tr('Welcome!')}
                </h1>
                <p className="text-sm sm:text-base text-on-surface-variant">
                  {tr('Are you checking in for an existing appointment or joining as a walk-in?')}
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setStep('phone')}
                  className="w-full min-h-16 flex items-center justify-between rounded-2xl border border-border bg-card p-5 text-left hover:border-primary/50 shadow-xs transition-colors group cursor-pointer"
                >
                  <div>
                    <p className="font-bold text-base text-on-surface">{tr('I have a booking')}</p>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                      {whatsappOn ? tr('Verify with your WhatsApp number or email to check in') : tr('Verify with your email to check in')}
                    </p>
                  </div>
                  <ChevronRight className="size-5 text-on-surface-variant group-hover:text-primary transition-colors" />
                </button>

                <Link
                  href={`${bookingHref}${bookingHref.includes('?') ? '&' : '?'}mode=walkin`}
                  className="w-full min-h-16 flex items-center justify-between rounded-2xl border border-border bg-card p-5 text-left hover:border-primary/50 shadow-xs transition-colors group"
                >
                  <div>
                    <p className="font-bold text-base text-on-surface">{tr("I'm a walk-in")}</p>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                      {tr('Join the live queue right now')}
                    </p>
                  </div>
                  <ChevronRight className="size-5 text-on-surface-variant group-hover:text-primary transition-colors" />
                </Link>
              </div>
            </motion.div>
          )}

          {/* STEP: Enter Phone or Email */}
          {step === 'phone' && (
            <motion.div
              key="phone"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs"
            >
              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold text-on-surface">{tr('Find your bookings')}</h1>
                <p className="text-xs sm:text-sm text-on-surface-variant">
                  {tr("We'll send a 6-digit verification code by {channel}.", { channel: whatsappOn ? tr('WhatsApp or Email') : tr('Email') })}
                </p>
              </div>

              <PhoneLookupForm
                  phoneEnabled={whatsappOn}
                mode={contactMode}
                onModeChange={(nextMode) => {
                  setContactMode(nextMode);
                  setError('');
                }}
                defaultCountry={defaultCountry}
                loading={loading}
                errorMsg={error}
                onSubmit={({ mode: m, contact }) => sendOtpForContact(m, contact)}
                submitLabel={tr('Send Code via {channel}', { channel: contactMode === 'email' ? tr('Email') : 'WhatsApp' })}
              />
            </motion.div>
          )}

          {/* STEP: Enter OTP */}
          {step === 'otp' && (
            <motion.div
              key="otp"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs"
            >
              <OtpVerifyForm
                otp={otp}
                setOtp={setOtp}
                channel={contactMode === 'email' ? 'email' : 'whatsapp'}
                maskedTarget={maskContactValue(contactMode, contactMode === 'email' ? email : phone)}
                loading={loading}
                resending={loading}
                cooldownSeconds={resendCooldown}
                errorMsg={error}
                onSubmit={handleVerifyOtp}
                onResend={() => handleSendOtp()}
                submitLabel={tr('Verify & Find My Booking')}
                title={tr('Enter your verification code')}
                active={step === 'otp'}
              />
            </motion.div>
          )}

          {/* STEP: Show Visits */}
          {step === 'visits' && (
            <motion.div
              key="visits"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="space-y-4"
            >
              <div>
                <h1 className="text-2xl font-bold text-on-surface mb-1">{tr('Your bookings')}</h1>
                <p className="text-sm text-on-surface-variant">{tr('Select a booking to check in upon arrival.')}</p>
              </div>

              {geofenceRequired && (
                <div className="flex items-center gap-2 rounded-xl border border-info/25 bg-info-soft/60 px-3.5 py-2.5 text-xs text-on-surface">
                  <Navigation className="size-4 text-primary shrink-0" />
                  <span>{tr('GPS location verification is enabled by this branch during check-in.')}</span>
                </div>
              )}

              {visits.length === 0 ? (
                <div className="text-center py-10 px-5 bg-card rounded-2xl border border-border space-y-3">
                  <QrCode className="size-12 text-on-surface-variant/40 mx-auto" />
                  <p className="font-semibold text-on-surface">{tr('No active bookings found')}</p>
                  <p className="text-xs text-on-surface-variant">
                    {tr('Check that you used the same phone number or email you booked with.')}
                  </p>
                  <Link
                    href={`${bookingHref}${bookingHref.includes('?') ? '&' : '?'}mode=walkin`}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-bold"
                    style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    {tr('Join queue as walk-in')}
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {visits.map((visit) => (
                    <div key={visit.id} className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-base text-on-surface">{visit.serviceName}</p>
                          {visit.scheduledTime && (
                            <p className="text-xs text-on-surface-variant mt-0.5">
                              {formatBranchTime(visit.scheduledTime, visit.timezone, {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          )}
                        </div>
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                            visit.currentState === 'IN_SERVICE' || visit.currentState === 'CALLED'
                              ? 'bg-success-soft text-success'
                              : visit.currentState === 'CHECKED_IN'
                                ? 'bg-info-soft text-info'
                                : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {stateLabel[visit.currentState] || visit.currentState}
                        </span>
                      </div>

                      {visit.currentState === 'CHECKED_IN' && (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-surface-container-low rounded-xl p-3 text-center">
                            <MapPin className="size-4 text-on-surface-variant mx-auto mb-1" />
                            <p className="text-xl font-bold text-on-surface">#{visit.position}</p>
                            <p className="text-xs text-on-surface-variant">{tr('Current Queue Position')}</p>
                          </div>
                          <div className="bg-surface-container-low rounded-xl p-3 text-center">
                            <Clock className="size-4 text-on-surface-variant mx-auto mb-1" />
                            <p className="text-xl font-bold text-on-surface">~{visit.estimatedWaitTime}m</p>
                            <p className="text-xs text-on-surface-variant">{tr('Est. Wait')}</p>
                          </div>
                        </div>
                      )}

                      {(visit.currentState === 'SCHEDULED' || visit.currentState === 'CREATED') &&
                        !(visit.scheduledTime && isLaterBranchDay(visit.scheduledTime, visit.timezone)) && (
                          <Button
                            type="button"
                            size="lg"
                            block
                            loading={loading}
                            onClick={() => handleConfirmCheckIn(visit)}
                            className="min-h-11 font-bold"
                            style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                          >
                            <CheckCircle2 className="size-4" />
                            <span>{tr("I'm Here · Check In")}</span>
                          </Button>
                        )}

                      {(visit.currentState === 'IN_SERVICE' || visit.currentState === 'CALLED') && (
                        <div className="w-full py-3 bg-success-soft text-success font-semibold rounded-xl text-center text-xs">
                          {tr('Please proceed to your service counter now!')}
                        </div>
                      )}

                      {visit.accessToken && (
                        <Link
                          href={`/customer/status/${encodeURIComponent(visit.accessToken)}`}
                          className="flex min-h-11 items-center justify-center text-xs font-semibold text-primary hover:underline pt-1"
                        >
                          {tr('Open Full Ticket Tracker →')}
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {error && <Notice tone="danger">{error}</Notice>}
            </motion.div>
          )}

          {/* STEP: Confirmed — live resilient status */}
          {step === 'confirmed' && selectedVisit && (
            <motion.div
              key="confirmed"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between gap-2 px-1">
                <div>
                  <p className="font-bold text-on-surface text-base">{selectedVisit.serviceName}</p>
                  {selectedVisit.locationName && (
                    <p className="text-xs text-on-surface-variant">{selectedVisit.locationName}</p>
                  )}
                </div>
                {selectedVisit.displayId && (
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-surface-container text-on-surface">
                    {selectedVisit.displayId}
                  </span>
                )}
              </div>

              <LiveStageTracker
                currentState={selectedVisit.currentState}
                position={selectedVisit.position}
                estimatedWaitTime={selectedVisit.estimatedWaitTime}
                ewtSeconds={ewtSeconds}
                counterName={selectedVisit.counterName}
                staffName={selectedVisit.staffName}
                scheduledTime={selectedVisit.scheduledTime}
                connectionState={connectionState}
                secondsAgo={secondsAgo}
                isRefreshing={isRefreshing}
                onManualRefresh={manualRefresh}
                bookNewHref={bookingHref}
                lookupHref={lookupHref}
              />

              {selectedVisit.id && tenant?.id && (
                <CustomerLiveAlertsBar
                  ticketId={selectedVisit.id}
                  tenantId={tenant.id}
                  customerPhone={phone || undefined}
                  hasEmail={Boolean(email.trim())}
                  isServing={
                    selectedVisit.currentState === 'IN_SERVICE' ||
                    selectedVisit.currentState === 'CALLED'
                  }
                  whatsappConnected={tenant?.whatsappConnected}
                  pwaEnabled={tenant?.customerExperience?.pwa?.enabled !== false}
                  webPushEnabled={tenant?.communicationChannels?.webPush !== false}
                  emailEnabled={tenant?.communicationChannels?.email !== false}
                  pwaPromptMessage={tenant?.customerExperience?.pwa?.promptMessage}
                  connectionState={connectionState}
                  secondsAgo={secondsAgo}
                  compact
                />
              )}

              <Link
                href={`/customer/status/${encodeURIComponent(selectedVisit.accessToken)}`}
                className="flex min-h-12 w-full items-center justify-center rounded-xl font-bold text-sm shadow-xs transition-opacity hover:opacity-95"
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                {tr('Open Full Ticket Tracker →')}
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </CustomerPortalShell>
  );
}
