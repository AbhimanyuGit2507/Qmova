import React, { useState, useEffect } from 'react';
import { GetServerSideProps } from 'next';
import { useRouter } from 'next/router';
import { motion, AnimatePresence } from 'framer-motion';
import PhoneInput from 'react-phone-number-input';
import 'react-phone-number-input/style.css';
import { detectCountryCode, getInitialCountryIso } from '../../../../lib/country-codes';
import {
  CheckCircle2,
  Clock,
  MapPin,
  ChevronRight,
  Loader2,
  QrCode,
  Mail,
  MessageSquare,
  Navigation,
} from 'lucide-react';
import { fetchApi, getBackendUrl } from '../../../../lib/api';
import Link from 'next/link';
import { CustomerLiveAlertsBar } from '../../../../components/CustomerLiveAlertsBar';
import { CustomerPortalShell } from '../../../../components/customer/CustomerPortalShell';
import { trackPortalEvent } from '../../../../lib/portal-telemetry';
import { Button, Notice } from '@/components/ui';

export const getServerSideProps: GetServerSideProps = async (context) => {
  const { subdomain } = context.params as { subdomain: string };
  const baseUrl = getBackendUrl();
  try {
    const res = await fetch(`${baseUrl}/tenant/public/${subdomain}`);
    if (!res.ok) return { notFound: true };
    const tenant = await res.json();
    if (!tenant.selfServeModeEnabled) {
      return { redirect: { destination: '/booking', permanent: false } };
    }
    return { props: { tenant } };
  } catch {
    return { notFound: true };
  }
};

type Step = 'choose' | 'phone' | 'otp' | 'visits' | 'confirmed';

interface VisitSummary {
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
}

const SESSION_KEY = 'checkin_session';

export default function SelfServeCheckinPage({ tenant }: { tenant: AnyFixMe }) {
  const router = useRouter();
  const { locationId } = router.query as { locationId?: string };

  const [step, setStep] = useState<Step>('choose');
  const [contactMode, setContactMode] = useState<'phone' | 'email'>('phone');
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

  useEffect(() => {
    detectCountryCode().then((c) => {
      if (c?.country) setDefaultCountry(c.country);
    });
    trackPortalEvent({
      tenantId: tenant?.id,
      locationId: typeof locationId === 'string' ? locationId : undefined,
      eventType: 'PORTAL_VIEW',
      source: 'self_checkin',
    });
  }, [tenant?.id, locationId]);

  // Restore saved session if still active
  useEffect(() => {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (
          parsed.sessionToken &&
          parsed.tenantId === tenant.id &&
          Array.isArray(parsed.visits) &&
          parsed.visits.length > 0
        ) {
          setSessionToken(parsed.sessionToken);
          setPhone(parsed.phone || '');
          setEmail(parsed.email || '');
          setVisits(parsed.visits);
          setStep('visits');
        } else {
          sessionStorage.removeItem(SESSION_KEY);
        }
      } catch {
        sessionStorage.removeItem(SESSION_KEY);
      }
    }
  }, [tenant.id]);

  // Live EWT countdown on confirmed screen + 12s background refresh
  useEffect(() => {
    if (!selectedVisit || step !== 'confirmed') return;
    setEwtSeconds(Math.max(0, (selectedVisit.estimatedWaitTime || 0) * 60));
    const secTimer = setInterval(() => {
      setEwtSeconds((s) => Math.max(0, s - 1));
    }, 1000);

    const syncTimer = setInterval(() => {
      if (!selectedVisit.accessToken) return;
      fetchApi<AnyFixMe>(`/public-visit/${encodeURIComponent(selectedVisit.accessToken)}`)
        .then((res) => {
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
                }
              : prev,
          );
        })
        .catch(() => {});
    }, 12000);

    return () => {
      clearInterval(secTimer);
      clearInterval(syncTimer);
    };
  }, [selectedVisit?.id, selectedVisit?.accessToken, step]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (contactMode === 'email') {
      if (!email.trim() || !email.includes('@')) {
        setError('Please enter a valid email address');
        return;
      }
    } else if (!phone || phone.length < 7) {
      setError('Please enter a valid phone number');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await fetchApi('/public-checkin/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          ...(contactMode === 'email' ? { email: email.trim().toLowerCase() } : { phone }),
          tenantId: tenant.id,
          locationId,
        }),
      });
      setStep('otp');
      setResendCooldown(45);
    } catch (e: AnyFixMe) {
      setError(e?.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (otp.length !== 6) {
      setError('Please enter the 6-digit code');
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
      setError(e?.message || 'Invalid OTP');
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
      setError(e?.message || 'Check-in failed');
    } finally {
      setLoading(false);
    }
  };

  const fmtTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const stateLabel: Record<string, string> = {
    CREATED: 'Scheduled',
    SCHEDULED: 'Scheduled',
    CHECKED_IN: 'Checked In · Waiting',
    WAITING: 'Waiting',
    CALLED: 'Being Called Now',
    IN_SERVICE: 'Being Served Now',
    COMPLETED: 'Completed',
  };

  const primaryColor = tenant?.branding?.primaryColor || '#4f46e5';

  return (
    <CustomerPortalShell
      title={`Self Check-In | ${tenant.name}`}
      tenant={tenant}
      subtitle="Self-Serve Arrival Check-In"
      onBack={step !== 'choose' ? () => { setStep('choose'); setError(''); } : undefined}
      lookupHref="/booking/status"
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
                  Welcome!
                </h1>
                <p className="text-sm sm:text-base text-on-surface-variant">
                  Are you checking in for an existing appointment or joining as a walk-in?
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setStep('phone')}
                  className="w-full flex items-center justify-between rounded-2xl border border-border bg-card p-5 text-left hover:border-primary/50 shadow-xs transition-colors group cursor-pointer"
                >
                  <div>
                    <p className="font-bold text-base text-on-surface">I have a booking</p>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                      Verify with your WhatsApp number or email to check in
                    </p>
                  </div>
                  <ChevronRight className="size-5 text-on-surface-variant group-hover:text-primary transition-colors" />
                </button>

                <Link
                  href="/booking"
                  className="w-full flex items-center justify-between rounded-2xl border border-border bg-card p-5 text-left hover:border-primary/50 shadow-xs transition-colors group"
                >
                  <div>
                    <p className="font-bold text-base text-on-surface">I&apos;m a walk-in</p>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                      Join the live queue right now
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
                <h1 className="text-xl sm:text-2xl font-bold text-on-surface">Find your booking</h1>
                <p className="text-xs sm:text-sm text-on-surface-variant">
                  We&apos;ll send a 6-digit verification code via WhatsApp or Email.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-surface-container rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setContactMode('phone');
                    setError('');
                  }}
                  className={`min-h-10 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    contactMode === 'phone'
                      ? 'bg-card text-on-surface shadow-xs'
                      : 'text-on-surface-variant'
                  }`}
                >
                  <MessageSquare className="size-3.5" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContactMode('email');
                    setError('');
                  }}
                  className={`min-h-10 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    contactMode === 'email'
                      ? 'bg-card text-on-surface shadow-xs'
                      : 'text-on-surface-variant'
                  }`}
                >
                  <Mail className="size-3.5" />
                  Email
                </button>
              </div>

              <form onSubmit={handleSendOtp} className="space-y-4">
                {contactMode === 'phone' ? (
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-1.5">
                      Phone Number
                    </label>
                    <div className="rounded-xl border border-border bg-surface-container-lowest px-3.5 py-2.5 focus-within:border-primary">
                      <PhoneInput
                        international
                        defaultCountry={defaultCountry}
                        value={phone}
                        onChange={(v) => setPhone(v || '')}
                        className="w-full text-base sm:text-sm [&_.PhoneInputInput]:bg-transparent [&_.PhoneInputInput]:outline-none [&_.PhoneInputInput]:w-full"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="checkin-email"
                      className="block text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-1.5"
                    >
                      Email Address
                    </label>
                    <input
                      id="checkin-email"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-12 border border-border rounded-xl px-4 text-base sm:text-sm text-on-surface bg-surface-container-lowest outline-none focus:border-primary"
                    />
                  </div>
                )}

                {error && <Notice tone="danger">{error}</Notice>}

                <Button
                  type="submit"
                  size="lg"
                  block
                  loading={loading}
                  disabled={contactMode === 'phone' ? !phone : !email}
                  className="min-h-12 text-base font-bold"
                  style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                >
                  {`Send Code via ${contactMode === 'email' ? 'Email' : 'WhatsApp'} →`}
                </Button>
              </form>
            </motion.div>
          )}

          {/* STEP: Enter OTP */}
          {step === 'otp' && (
            <motion.div
              key="otp"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs"
            >
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-on-surface mb-1">
                    Enter your verification code
                  </h1>
                  <p id="checkin-otp-hint" className="text-xs sm:text-sm text-on-surface-variant">
                    We sent a 6-digit code to your {contactMode === 'email' ? 'email' : 'WhatsApp'} at{' '}
                    <strong className="text-on-surface">{contactMode === 'email' ? email : phone}</strong>.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="checkin-otp-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-1.5"
                  >
                    6-Digit Code
                  </label>
                  <input
                    id="checkin-otp-input"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    aria-describedby="checkin-otp-hint"
                    placeholder="••••••"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full min-h-14 text-center text-2xl sm:text-3xl font-mono font-bold tracking-[0.45em] border border-border rounded-xl py-3 bg-surface-container-lowest text-on-surface focus:outline-none focus:border-primary"
                    autoFocus
                  />
                </div>

                {error && <Notice tone="danger">{error}</Notice>}

                <Button
                  type="submit"
                  size="lg"
                  block
                  loading={loading}
                  disabled={otp.length !== 6}
                  className="min-h-12 text-base font-bold"
                  style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                >
                  Verify &amp; Find My Booking
                </Button>

                <div className="text-center pt-1">
                  {resendCooldown > 0 ? (
                    <p className="text-xs text-on-surface-variant">Resend in {resendCooldown}s</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendOtp()}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: primaryColor }}
                    >
                      Resend code
                    </button>
                  )}
                </div>
              </form>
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
                <h1 className="text-2xl font-bold text-on-surface mb-1">Your bookings</h1>
                <p className="text-sm text-on-surface-variant">Select a booking to check in upon arrival.</p>
              </div>

              {geofenceRequired && (
                <div className="flex items-center gap-2 rounded-xl border border-info/25 bg-info-soft/60 px-3.5 py-2.5 text-xs text-on-surface">
                  <Navigation className="size-4 text-primary shrink-0" />
                  <span>GPS location verification is enabled by this branch during check-in.</span>
                </div>
              )}

              {visits.length === 0 ? (
                <div className="text-center py-10 px-5 bg-card rounded-2xl border border-border space-y-3">
                  <QrCode className="size-12 text-on-surface-variant/40 mx-auto" />
                  <p className="font-semibold text-on-surface">No active bookings found</p>
                  <p className="text-xs text-on-surface-variant">
                    Check that you used the same phone number or email you booked with.
                  </p>
                  <Link
                    href="/booking"
                    className="inline-flex min-h-10 items-center justify-center rounded-xl px-4 text-xs font-bold"
                    style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    Join queue as walk-in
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
                              {new Date(visit.scheduledTime).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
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
                            <p className="text-[11px] text-on-surface-variant">Your position</p>
                          </div>
                          <div className="bg-surface-container-low rounded-xl p-3 text-center">
                            <Clock className="size-4 text-on-surface-variant mx-auto mb-1" />
                            <p className="text-xl font-bold text-on-surface">~{visit.estimatedWaitTime}m</p>
                            <p className="text-[11px] text-on-surface-variant">Est. wait</p>
                          </div>
                        </div>
                      )}

                      {visit.requiresCheckIn &&
                        (visit.currentState === 'SCHEDULED' || visit.currentState === 'CREATED') && (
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
                            <span>I&apos;m Here · Check In</span>
                          </Button>
                        )}

                      {(visit.currentState === 'IN_SERVICE' || visit.currentState === 'CALLED') && (
                        <div className="w-full py-3 bg-success-soft text-success font-semibold rounded-xl text-center text-xs">
                          Please proceed to your service counter now!
                        </div>
                      )}

                      {visit.accessToken && (
                        <Link
                          href={`/customer/status/${encodeURIComponent(visit.accessToken)}`}
                          className="block text-center text-xs font-semibold text-primary hover:underline pt-1"
                        >
                          Open Full Ticket Tracker →
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {error && <Notice tone="danger">{error}</Notice>}
            </motion.div>
          )}

          {/* STEP: Confirmed — live status */}
          {step === 'confirmed' && selectedVisit && (
            <motion.div
              key="confirmed"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="space-y-5"
            >
              <div className="text-center space-y-2">
                <div
                  className="size-16 rounded-2xl mx-auto flex items-center justify-center"
                  style={{ backgroundColor: `${primaryColor}18` }}
                >
                  <CheckCircle2 className="size-9" style={{ color: primaryColor }} />
                </div>
                <h1 className="text-2xl font-extrabold text-on-surface">You&apos;re checked in!</h1>
                <p className="text-xs sm:text-sm text-on-surface-variant">
                  Your live queue pass is active below.
                </p>
              </div>

              <div className="bg-card rounded-2xl border border-border p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-on-surface text-base">{selectedVisit.serviceName}</p>
                  {selectedVisit.displayId && (
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-surface-container text-on-surface">
                      {selectedVisit.displayId}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-surface-container-low rounded-xl p-4 text-center">
                    <MapPin className="size-4 text-on-surface-variant mx-auto mb-1" />
                    <p className="text-3xl font-black text-on-surface">#{selectedVisit.position || 1}</p>
                    <p className="text-xs text-on-surface-variant mt-1">Queue position</p>
                  </div>
                  <div className="bg-surface-container-low rounded-xl p-4 text-center">
                    <Clock className="size-4 text-on-surface-variant mx-auto mb-1" />
                    <p className="text-3xl font-black text-on-surface tabular-nums">
                      {fmtTime(ewtSeconds)}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-1">Est. countdown</p>
                  </div>
                </div>
              </div>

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
                  compact
                />
              )}

              <Link
                href={`/customer/status/${encodeURIComponent(selectedVisit.accessToken)}`}
                className="flex min-h-12 w-full items-center justify-center rounded-xl font-bold text-sm shadow-xs transition-opacity hover:opacity-95"
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                Open Live Journey Tracker →
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </CustomerPortalShell>
  );
}
