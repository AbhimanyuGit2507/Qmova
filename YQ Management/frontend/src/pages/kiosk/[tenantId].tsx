import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Mail,
  MessageSquare,
  Pause,
  Phone,
  Play,
  QrCode,
  RefreshCw,
  User,
} from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { CustomerPortalShell, type PortalTenantMeta } from '../../components/customer/CustomerPortalShell';
import { Badge, Button, Notice, Skeleton } from '@/components/ui';
import { buildTenantPortalPath } from '@/lib/portal-routes';

interface KioskQueue {
  id: string;
  name: string;
  status?: string;
  services?: Array<{ id: string; name: string }>;
}

interface IssuedTicket {
  id: string;
  displayId?: string;
  accessToken: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getDefaultPrefixes(currency?: string): string[] {
  const c = (currency || '').toUpperCase();
  if (c === 'USD' || c === 'CAD') return ['+1', '+44', '+27', '+91', '+'];
  if (c === 'GBP') return ['+44', '+1', '+27', '+91', '+'];
  if (c === 'INR') return ['+91', '+1', '+44', '+27', '+'];
  if (c === 'NGN') return ['+234', '+44', '+1', '+27', '+'];
  if (c === 'KES') return ['+254', '+27', '+44', '+1', '+'];
  return ['+27', '+1', '+44', '+91', '+234', '+'];
}

export default function Kiosk() {
  const router = useRouter();
  const { tenantId, key: kioskKey } = router.query as { tenantId?: string; key?: string };

  const [tenant, setTenant] = useState<(PortalTenantMeta & { id?: string; currency?: string; subdomain?: string; communicationChannels?: { whatsapp?: boolean } }) | null>(null);
  const [queues, setQueues] = useState<KioskQueue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [loadingQueues, setLoadingQueues] = useState<boolean>(true);
  const [resetCountdown, setResetCountdown] = useState<number>(15);
  const [countdownPaused, setCountdownPaused] = useState(false);

  const [contactMode, setContactMode] = useState<'phone' | 'email'>('phone');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const whatsappOn = tenant?.communicationChannels?.whatsapp === true;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [issuedTicket, setIssuedTicket] = useState<IssuedTicket | null>(null);

  const applyQueuesUpdate = (list: KioskQueue[], preserveSelection = true) => {
    const active = list.filter((q) => !q.status || q.status === 'ACTIVE');
    setQueues(active);
    if (active.length === 0) {
      setSelectedQueueId('');
      setSelectedServiceId('');
      return;
    }
    setSelectedQueueId((prevQ) => {
      const stillValid = preserveSelection && active.find((q) => q.id === prevQ);
      const nextQ = stillValid || active[0];
      setSelectedServiceId((prevSvc) => {
        if (stillValid && nextQ.services?.some((s) => s.id === prevSvc)) {
          return prevSvc;
        }
        return nextQ.services?.length === 1 ? nextQ.services[0].id : '';
      });
      return nextQ.id;
    });
  };

  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    const tenantEndpoint = UUID_RE.test(tenantId)
      ? `/tenant/public/id/${encodeURIComponent(tenantId)}`
      : `/tenant/public/${encodeURIComponent(tenantId)}`;

    fetchApi<PortalTenantMeta & { id?: string; currency?: string; subdomain?: string }>(tenantEndpoint)
      .then(async (tenantData) => {
        if (cancelled) return;
        if (tenantData) setTenant(tenantData);
        const resolvedId = tenantData?.id || tenantId;
        const queuesData = await fetchApi(`/queue/public/tenant/${resolvedId}`).catch(() => []);
        if (!cancelled) applyQueuesUpdate(Array.isArray(queuesData) ? queuesData : [], false);
      })
      .catch(() => {
        if (!cancelled) setQueues([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingQueues(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  useEffect(() => {
    const resolvedId = tenant?.id || (tenantId && UUID_RE.test(tenantId) ? tenantId : '');
    if (!resolvedId) return;
    const poll = setInterval(() => {
      fetchApi(`/queue/public/tenant/${resolvedId}`)
        .then((list) => {
          if (Array.isArray(list)) applyQueuesUpdate(list, true);
        })
        .catch(() => {});
    }, 30000);
    return () => clearInterval(poll);
  }, [tenant?.id, tenantId]);

  const resetForNextCustomer = () => {
    setIssuedTicket(null);
    setCountdownPaused(false);
    setCustomerName('');
    setPhone('');
    setEmail('');
    setError('');
    if (queues.length > 0) {
      setSelectedQueueId(queues[0].id);
      setSelectedServiceId(
        queues[0].services?.length === 1 ? queues[0].services[0].id : '',
      );
    }
  };

  useEffect(() => {
    if (!issuedTicket || countdownPaused) return;
    const interval = setInterval(() => {
      setResetCountdown((c) => {
        if (c <= 1) {
          clearInterval(interval);
          resetForNextCustomer();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issuedTicket, countdownPaused]);

  const handleQueueChange = (q: KioskQueue) => {
    setSelectedQueueId(q.id);
    setSelectedServiceId(q.services?.length === 1 ? q.services[0].id : '');
    setError('');
  };

  const selectedQ = useMemo(
    () => queues.find((q) => q.id === selectedQueueId),
    [queues, selectedQueueId],
  );
  const dialPrefixes = useMemo(() => getDefaultPrefixes(tenant?.currency), [tenant?.currency]);

  const handleKeyPress = (num: string) => {
    if (phone.length < 16) setPhone((prev) => prev + num);
  };

  const handleBackspace = () => {
    setPhone((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedQueueId) {
      setError('No active queue is currently available.');
      return;
    }
    const cleanPhone = phone.replace(/[^\d+]/g, '').trim();
    const cleanEmail = email.trim().toLowerCase();

    if (contactMode === 'phone' && cleanPhone.replace(/\D/g, '').length < 6) {
      setError('Please enter a valid mobile or WhatsApp number.');
      return;
    }
    if (contactMode === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const data = await fetchApi(`/public-visit/queue/${selectedQueueId}/join`, {
        method: 'POST',
        // From the kiosk link: marks the join as made at our kiosk.
        ...(kioskKey ? { headers: { 'x-kiosk-key': kioskKey } } : {}),
        body: JSON.stringify({
          source: 'KIOSK',
          name: customerName.trim() || 'Walk-in Guest',
          ...(selectedServiceId ? { serviceId: selectedServiceId } : {}),
          ...(contactMode === 'phone' && cleanPhone ? { phone: cleanPhone } : {}),
          ...(contactMode === 'email' && cleanEmail ? { email: cleanEmail } : {}),
        }),
      });
      setResetCountdown(15);
      setCountdownPaused(false);
      setIssuedTicket(data);
    } catch (err: unknown) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to join queue. Please ask reception for help.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (issuedTicket) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const livePath = buildTenantPortalPath(
      `/customer/status/${issuedTicket.accessToken}`,
      typeof window !== 'undefined' ? window.location.pathname : undefined,
      tenant?.subdomain,
    );
    const liveStatusUrl = `${origin}${livePath}`;

    return (
      <CustomerPortalShell
        tenant={tenant}
        title={tenant?.name ? `${tenant.name} — Ticket Issued` : 'Ticket Issued'}
        mode="kiosk"
        maxWidth="full"
      >
        <div className="min-h-dvh bg-success-soft/30 flex items-center justify-center p-6">
          <div className="bg-card border border-success/30 rounded-2xl p-8 max-w-md w-full text-center shadow-sm space-y-5">
            <div className="w-16 h-16 rounded-xl bg-success-soft text-success flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
                Your Ticket Number
              </p>
              <h1 className="text-5xl font-black font-mono text-on-surface mt-1 tabular-nums">
                {issuedTicket.displayId || issuedTicket.id.slice(0, 6).toUpperCase()}
              </h1>
            </div>

            <div className="bg-white p-4 rounded-xl border border-border inline-block shadow-xs">
              <QRCodeSVG value={liveStatusUrl} size={170} level="M" />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-bold text-on-surface">
                Scan with your phone camera for live tracking
              </p>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Enable lock-screen alerts on your phone.
                {/* Claim a message only when one can actually go out. */}
                {contactMode === 'email' && email ? ' Confirmation was also sent via Email.' : ''}
                {contactMode === 'phone' && whatsappOn ? ' Confirmation was also sent via WhatsApp.' : ''}
              </p>
            </div>

            <div className="space-y-2">
              <Button
                type="button"
                size="lg"
                block
                onClick={resetForNextCustomer}
                className="min-h-12 font-bold"
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                {countdownPaused
                  ? 'Done — Next Customer'
                  : `Done — Next Customer (${resetCountdown}s)`}
              </Button>
              <button
                type="button"
                onClick={() => setCountdownPaused((p) => !p)}
                className="inline-flex min-h-11 items-center gap-1.5 px-3 text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                {countdownPaused ? (
                  <>
                    <Play className="size-3.5" aria-hidden="true" />
                    Resume auto-reset
                  </>
                ) : (
                  <>
                    <Pause className="size-3.5" aria-hidden="true" />
                    Hold screen while I scan
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </CustomerPortalShell>
    );
  }

  return (
    <CustomerPortalShell
      tenant={tenant}
      title={tenant?.name ? `${tenant.name} | Self-Service Kiosk` : 'Self-Service Kiosk'}
      mode="kiosk"
      maxWidth="full"
    >
      <div className="min-h-dvh bg-canvas flex flex-col items-center justify-center p-4 sm:p-6 select-none">
        <div className="max-w-lg w-full bg-card border border-border p-6 sm:p-8 rounded-2xl shadow-sm space-y-5">
          <div className="text-center space-y-1">
            <Badge
              size="sm"
              className="mx-auto"
              style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              {tenant?.name || 'Self-Service Check-In'}
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface pt-1">
              Join the Queue
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Get your digital ticket via QR scan{whatsappOn ? ', Email, or WhatsApp' : ' or Email'}.
            </p>
          </div>

          {loadingQueues ? (
            <div className="space-y-3 py-4">
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-44 w-full rounded-xl" />
            </div>
          ) : queues.length === 0 ? (
            <Notice tone="warning">
              No open walk-in queues right now. Please ask reception for assistance.
            </Notice>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {queues.length > 1 && (
                <fieldset className="space-y-1.5">
                  <legend className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Select Queue
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {queues.map((q) => {
                      const active = selectedQueueId === q.id;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => handleQueueChange(q)}
                          className={`min-h-11 p-3 rounded-xl border text-left text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-transparent shadow-xs'
                              : 'border-border bg-surface-container-low text-on-surface'
                          }`}
                          style={
                            active
                              ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                              : undefined
                          }
                        >
                          {q.name}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {/* Shared Service Selector (works in BOTH Phone and Email modes) */}
              {selectedQ?.services && selectedQ.services.length > 1 && (
                <fieldset className="space-y-1.5 text-left">
                  <legend className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                    Select Service
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {selectedQ.services.map((svc) => {
                      const active = selectedServiceId === svc.id;
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => setSelectedServiceId(svc.id)}
                          className={`px-3.5 min-h-11 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'border-transparent shadow-xs'
                              : 'bg-surface-container-low border-border text-on-surface'
                          }`}
                          style={
                            active
                              ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                              : undefined
                          }
                        >
                          {svc.name}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <div className="space-y-1">
                <label htmlFor="kiosk-name-input" className="sr-only">
                  Your name (optional)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="kiosk-name-input"
                    type="text"
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your Name (optional)"
                    className="w-full min-h-12 pl-10 pr-4 py-3 rounded-xl bg-surface-container-lowest border border-input text-base sm:text-sm text-on-surface outline-none focus:ring-2"
                    style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                  />
                </div>
              </div>

              <div
                className="grid grid-cols-2 p-1 bg-surface-container rounded-xl gap-1"
                role="tablist"
                aria-label="Notification channel"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={contactMode === 'phone'}
                  onClick={() => {
                    setContactMode('phone');
                    setError('');
                  }}
                  className={`min-h-11 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    contactMode === 'phone'
                      ? 'bg-card text-on-surface shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  Mobile / WhatsApp
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={contactMode === 'email'}
                  onClick={() => {
                    setContactMode('email');
                    setError('');
                  }}
                  className={`min-h-11 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    contactMode === 'email'
                      ? 'bg-card text-on-surface shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  Email Address
                </button>
              </div>

              {contactMode === 'phone' ? (
                <>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {dialPrefixes.map((prefix) => (
                      <button
                        key={prefix}
                        type="button"
                        onClick={() =>
                          setPhone((prev) =>
                            prefix === '+'
                              ? prev.startsWith('+')
                                ? prev
                                : `+${prev}`
                              : prev.startsWith(prefix)
                                ? prev
                                : `${prefix}${prev.replace(/^\+/, '')}`,
                          )
                        }
                        className="min-h-11 px-3.5 rounded-xl border border-border bg-surface-container-low hover:bg-surface-container text-xs font-mono font-bold text-on-surface cursor-pointer"
                      >
                        {prefix}
                      </button>
                    ))}
                  </div>

                  <label htmlFor="kiosk-phone-input" className="sr-only">
                    Mobile or WhatsApp number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-on-surface-variant absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      id="kiosk-phone-input"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 18))}
                      placeholder="Tap digits below or type number"
                      className="w-full min-h-14 pl-11 pr-4 text-xl sm:text-2xl font-mono text-center bg-surface-container-low border border-input rounded-xl tracking-wider text-on-surface outline-none focus:ring-2"
                      style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => handleKeyPress(num.toString())}
                        className="min-h-14 text-2xl py-3 bg-surface-container-low hover:bg-surface-container text-on-surface border border-border rounded-xl font-bold transition-colors cursor-pointer"
                      >
                        {num}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleBackspace}
                      className="min-h-14 text-base py-3 bg-danger-soft hover:opacity-90 text-danger rounded-xl font-bold transition-opacity cursor-pointer"
                    >
                      DEL
                    </button>
                    <button
                      type="button"
                      onClick={() => handleKeyPress('0')}
                      className="min-h-14 text-2xl py-3 bg-surface-container-low hover:bg-surface-container text-on-surface border border-border rounded-xl font-bold transition-colors cursor-pointer"
                    >
                      0
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting || phone.replace(/\D/g, '').length < 6}
                      className="min-h-14 text-base py-3 rounded-xl font-bold transition-opacity disabled:opacity-40 cursor-pointer"
                      style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                    >
                      {isSubmitting ? '...' : 'GO'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <label htmlFor="kiosk-email-input" className="sr-only">
                    Email address
                  </label>
                  <input
                    id="kiosk-email-input"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full min-h-12 px-4 py-3 rounded-xl bg-surface-container-lowest border border-input text-base font-medium text-on-surface outline-none focus:ring-2"
                    style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                  />
                  <Button
                    type="submit"
                    size="lg"
                    block
                    loading={isSubmitting}
                    disabled={isSubmitting || !email.includes('@')}
                    className="min-h-12 font-bold"
                    style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    {isSubmitting ? 'Issuing Ticket...' : 'Get My Digital Ticket →'}
                  </Button>
                </div>
              )}

              {error && <Notice tone="danger">{error}</Notice>}
            </form>
          )}
        </div>
      </div>
    </CustomerPortalShell>
  );
}
