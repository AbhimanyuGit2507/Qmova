import { NewsBox, joinNews, useNewsOffer } from '@/components/news/NewsOptIn';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Delete,
  Mail,
  MessageSquare,
  Pause,
  Phone,
  Play,
  Printer,
  QrCode,
  RefreshCw,
  User,
} from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { CustomerPortalShell, type PortalTenantMeta } from '../../components/customer/CustomerPortalShell';
import { Badge, Button, Notice, Skeleton } from '@/components/ui';
import { useBoardQuery } from '@/hooks/useBoardQuery';
import { ConnectionBanner } from '../../components/offline/ConnectionBanner';
import { chooseLanguage } from '../../components/customer/LanguageSwitcher';
import { ReceiptTicket } from '../../components/kiosk/ReceiptTicket';
import { asLanguage, LANGUAGES, setLanguage, tr, useLanguage } from '@/lib/i18n';
import { PeopleStepper } from '@/components/forms/PeopleStepper';
import { lineNotice } from '@/lib/line-notice';
import { groupByDepartment } from '@/lib/departments';
import { printWidth } from '@/lib/kiosk-print';
import { isConnectionError } from '@/lib/offline/connection';
import { boardQueues } from '@/lib/offline/device-cache';
import { useConnected } from '@/lib/offline/store';
import { buildTenantPortalPath } from '@/lib/portal-routes';

interface KioskQueue {
  id: string;
  name: string;
  status?: string;
  locationId?: string | null;
  /** Why nobody can join right now, when the line is not open. */
  closedBecause?: string | null;
  services?: Array<{ id: string; name: string; department?: string | null; asksPartySize?: boolean }>;
}

interface IssuedTicket {
  id: string;
  displayId?: string;
  accessToken: string;
  position?: number | null;
  service?: string;
  /** Where updates go. Nothing for someone without a phone or email. */
  contact?: 'phone' | 'email';
  issuedAt: number;
}

/** Untouched for this long, a half-filled form is cleared for the next person. */
const IDLE_MS = 90_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type KioskTenant = PortalTenantMeta & {
  currency?: string;
  communicationChannels?: { whatsapp?: boolean };
};

/** What the kiosk needs to draw itself again without a connection. */
const kioskTenant = (t: KioskTenant | null) =>
  t && {
    id: t.id,
    name: t.name,
    currency: t.currency,
    subdomain: t.subdomain,
    branding: t.branding,
    planFeatures: t.planFeatures,
    customerExperience: t.customerExperience,
    communicationChannels: { whatsapp: t.communicationChannels?.whatsapp === true },
  };

function getDefaultPrefixes(currency?: string): string[] {
  const c = (currency || '').toUpperCase();
  if (c === 'USD' || c === 'CAD') return ['+1', '+44', '+27', '+91', '+'];
  if (c === 'GBP') return ['+44', '+1', '+27', '+91', '+'];
  if (c === 'INR') return ['+91', '+1', '+44', '+27', '+'];
  if (c === 'NGN') return ['+234', '+44', '+1', '+27', '+'];
  if (c === 'KES') return ['+254', '+27', '+44', '+1', '+'];
  return ['+27', '+1', '+44', '+91', '+234', '+'];
}

const kioskMessage = (connected: boolean) =>
  connected ? undefined : tr('No connection. New tickets cannot be given right now. Please ask at the desk.');

export default function Kiosk() {
  const router = useRouter();
  const { tenantId, key: kioskKey, locationId } = router.query as { tenantId?: string; key?: string; locationId?: string };

  const paper = printWidth(router.query.print);
  const homeLanguage = asLanguage(router.query.lang) ?? 'en';
  const language = useLanguage();
  const connected = useConnected();

  // Only public details of the business are read and kept here; nothing about its customers.
  const tenantQuery = useBoardQuery<KioskTenant | null>({
    queryKey: ['kiosk', 'tenant', tenantId],
    queryFn: () =>
      fetchApi<KioskTenant>(
        UUID_RE.test(tenantId!)
          ? `/tenant/public/id/${encodeURIComponent(tenantId!)}`
          : `/tenant/public/${encodeURIComponent(tenantId!)}`,
      ),
    enabled: Boolean(tenantId),
    device: { name: `kiosk.tenant.${tenantId}`, toDevice: kioskTenant },
  });
  const tenant = tenantQuery.data ?? null;
  const resolvedId = tenant?.id || (tenantId && UUID_RE.test(tenantId) ? tenantId : '');
  const queuesQuery = useBoardQuery<KioskQueue[]>({
    queryKey: ['kiosk', 'queues', resolvedId],
    queryFn: async () => {
      const list = await fetchApi<KioskQueue[]>(`/queue/public/tenant/${resolvedId}`);
      if (!Array.isArray(list)) throw new Error('Unexpected answer');
      return list;
    },
    enabled: Boolean(resolvedId),
    refetchInterval: 30000,
    device: { name: `kiosk.queues.${resolvedId}`, toDevice: boardQueues },
  });
  const lines = useMemo(
    () => (queuesQuery.data ?? []).filter((q) => !locationId || !q.locationId || q.locationId === locationId),
    [queuesQuery.data, locationId],
  );
  const queues = useMemo(() => lines.filter((q) => !q.status || q.status === 'ACTIVE'), [lines]);
  const notNow = lines.filter((q) => !queues.includes(q) && lineNotice(q.closedBecause));
  const loadingQueues = tenantQuery.isLoading || (Boolean(resolvedId) && queuesQuery.isLoading);
  const loadFailed = queuesQuery.unavailable || (tenantQuery.unavailable && !resolvedId);
  const retry = () => {
    void tenantQuery.refetch();
    if (resolvedId) void queuesQuery.refetch();
  };

  const [chosenQueueId, setSelectedQueueId] = useState('');
  const [chosenServiceId, setSelectedServiceId] = useState('');
  // The first open line, and its only service, are picked for the customer.
  const selectedQ = queues.find((q) => q.id === chosenQueueId) ?? queues[0];
  const selectedQueueId = selectedQ?.id ?? '';
  const selectedServiceId =
    selectedQ?.services?.find((sv) => sv.id === chosenServiceId)?.id ??
    (selectedQ?.services?.length === 1 ? selectedQ.services[0].id : '');
  const [resetCountdown, setResetCountdown] = useState<number>(15);
  const [countdownPaused, setCountdownPaused] = useState(false);

  const [contactMode, setContactMode] = useState<'phone' | 'email'>('phone');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [wantsNews, setWantsNews] = useState(false);
  const newsText = useNewsOffer(resolvedId);
  const [guests, setGuests] = useState(0);
  const asksPartySize = selectedQ?.services?.find((sv) => sv.id === selectedServiceId)?.asksPartySize === true;
  const whatsappOn = tenant?.communicationChannels?.whatsapp === true;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [issuedTicket, setIssuedTicket] = useState<IssuedTicket | null>(null);

  const resetForNextCustomer = () => {
    setIssuedTicket(null);
    setCountdownPaused(false);
    setCustomerName('');
    setPhone('');
    setEmail('');
    setWantsNews(false);
    setGuests(0);
    setError('');
    setSelectedQueueId('');
    setSelectedServiceId('');
    // The next person starts in the kiosk's own language.
    if (language !== homeLanguage) void setLanguage(homeLanguage, { remember: false });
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

  // Somebody who walked away leaves their name and number on the screen.
  const inUse = Boolean(
    chosenQueueId || chosenServiceId || customerName || phone || email || guests || language !== homeLanguage,
  );
  useEffect(() => {
    if (!inUse || issuedTicket || isSubmitting) return;
    let timer = window.setTimeout(resetForNextCustomer, IDLE_MS);
    const again = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(resetForNextCustomer, IDLE_MS);
    };
    window.addEventListener('pointerdown', again);
    window.addEventListener('keydown', again);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', again);
      window.removeEventListener('keydown', again);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inUse, issuedTicket, isSubmitting]);

  // The place in line comes from the ticket itself. Printing does not wait long for it.
  const [position, setPosition] = useState<number | null>(null);
  const [printReady, setPrintReady] = useState(false);
  useEffect(() => {
    if (!paper || !issuedTicket) return;
    let current = true;
    const ready = () => current && setPrintReady(true);
    const giveUp = setTimeout(ready, 2500);
    if (typeof issuedTicket.position === 'number') {
      queueMicrotask(() => {
        if (!current) return;
        setPosition(issuedTicket.position ?? null);
        ready();
      });
    } else {
      fetchApi<{ position?: number }>(`/public-visit/${issuedTicket.accessToken}`)
        .then((v) => current && setPosition(typeof v?.position === 'number' ? v.position : null))
        .catch(() => undefined) // the ticket is valid without it
        .finally(ready);
    }
    return () => {
      current = false;
      clearTimeout(giveUp);
      setPosition(null);
      setPrintReady(false);
    };
  }, [paper, issuedTicket]);

  const printedFor = useRef('');
  useEffect(() => {
    if (!printReady || !issuedTicket || printedFor.current === issuedTicket.id) return;
    printedFor.current = issuedTicket.id;
    window.print();
  }, [printReady, issuedTicket]);

  const handleQueueChange = (q: KioskQueue) => {
    setSelectedQueueId(q.id);
    setSelectedServiceId('');
    setError('');
  };

  const dialPrefixes = useMemo(() => getDefaultPrefixes(tenant?.currency), [tenant?.currency]);

  const handleKeyPress = (num: string) => {
    if (phone.length < 16) setPhone((prev) => prev + num);
  };

  const handleBackspace = () => {
    setPhone((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e?: React.FormEvent, noContact = false) => {
    if (e) e.preventDefault();
    if (!connected || isSubmitting) return;
    if (!selectedQueueId) {
      setError(tr('No open walk-in queues right now. Please ask reception for assistance.'));
      return;
    }
    if (selectedQ && (selectedQ.services?.length ?? 0) > 1 && !selectedServiceId) {
      setError(tr('Please select at least one service.'));
      return;
    }
    const cleanPhone = phone.replace(/[^\d+]/g, '').trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!noContact && contactMode === 'phone' && cleanPhone.replace(/\D/g, '').length < 6) {
      setError(tr('Please enter a valid phone number'));
      return;
    }
    if (!noContact && contactMode === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(tr('Please enter a valid email address'));
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const data = await fetchApi(`/public-visit/queue/${selectedQueueId}/join`, {
        method: 'POST',
        // From the kiosk link: only our own kiosks may give out tickets.
        headers: { 'x-kiosk-key': kioskKey ?? '' },
        body: JSON.stringify({
          source: 'KIOSK',
          name: customerName.trim() || 'Walk-in Guest',
          ...(selectedServiceId ? { serviceId: selectedServiceId } : {}),
          ...(asksPartySize && guests > 0 ? { accompanyingGuests: guests } : {}),
          ...(!noContact && contactMode === 'phone' && cleanPhone ? { phone: cleanPhone } : {}),
          ...(!noContact && contactMode === 'email' && cleanEmail ? { email: cleanEmail } : {}),
        }),
      });
      if (!noContact && contactMode === 'email' && wantsNews) void joinNews(data?.accessToken, 'KIOSK', cleanEmail);
      setResetCountdown(15);
      setCountdownPaused(false);
      setIssuedTicket({
        ...data,
        service: selectedQ?.services?.find((sv) => sv.id === selectedServiceId)?.name ?? selectedQ?.name,
        contact: noContact ? undefined : contactMode,
        issuedAt: Date.now(),
      });
    } catch (err: unknown) {
      // Without an answer the ticket may or may not exist, so a second try could put them in line twice.
      setError(
        isConnectionError(err)
          ? tr('We could not confirm your ticket. Please ask at the desk before you try again.')
          : err instanceof Error && err.message
            ? (lineNotice(err.message) ?? err.message)
            : tr('Unable to join queue. Please ask reception for help.'),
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
    const ticketNumber = issuedTicket.displayId || issuedTicket.id.slice(0, 6).toUpperCase();

    return (
      <CustomerPortalShell
        tenant={tenant}
        title={tr('Your ticket')}
        mode="kiosk"
        maxWidth="full"
      >
        {paper && printReady && (
          <ReceiptTicket
            width={paper}
            ticket={{
              business: tenant?.name,
              number: ticketNumber,
              service: issuedTicket.service,
              position,
              issuedAt: issuedTicket.issuedAt,
              statusUrl: liveStatusUrl,
            }}
          />
        )}
        <div className="min-h-dvh bg-success-soft/30 flex items-center justify-center p-6">
          <div className="bg-card border border-success/30 rounded-2xl p-8 max-w-md w-full text-center shadow-sm space-y-5">
            <div className="w-16 h-16 rounded-xl bg-success-soft text-success flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-on-surface-variant">
                {tr('Your Ticket Number')}
              </p>
              <h1 className="text-5xl font-black font-mono text-on-surface mt-1 tabular-nums">
                {ticketNumber}
              </h1>
            </div>

            <div className="bg-white p-4 rounded-xl border border-border inline-block shadow-xs">
              <QRCodeSVG value={liveStatusUrl} size={170} level="M" title={tr('Scan with your phone camera for live tracking')} />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-bold text-on-surface">
                {issuedTicket.contact ? tr('Scan with your phone camera for live tracking') : tr('Remember your number')}
              </p>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                {issuedTicket.contact
                  ? tr('Turn on alerts there to hear when it is your turn.')
                  : tr('Stay close by. We call your number when it is your turn.')}
                {/* Claim a message only when one can actually go out. */}
                {issuedTicket.contact === 'email' ? ` ${tr('We also sent it by email.')}` : ''}
                {issuedTicket.contact === 'phone' && whatsappOn ? ` ${tr('We also sent it by WhatsApp.')}` : ''}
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
                {tr('Done')}
                {!countdownPaused && ` (${resetCountdown})`}
              </Button>
              {paper && (
                <Button type="button" size="lg" variant="outline" block onClick={() => window.print()} className="min-h-12">
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  {tr('Print again')}
                </Button>
              )}
              <button
                type="button"
                onClick={() => setCountdownPaused((p) => !p)}
                className="inline-flex min-h-11 items-center gap-1.5 px-3 text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                {countdownPaused ? (
                  <>
                    <Play className="size-3.5" aria-hidden="true" />
                    {tr('Resume auto-reset')}
                  </>
                ) : (
                  <>
                    <Pause className="size-3.5" aria-hidden="true" />
                    {tr('Hold screen while I scan')}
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
      title={tenant?.name ? tr('Self Check-In | {name}', { name: tenant.name }) : tr('Join the Queue')}
      mode="kiosk"
      maxWidth="full"
    >
      <ConnectionBanner
        text={kioskMessage(connected)}
        freshness={{ what: 'the queue', asOf: queuesQuery.asOf, failed: queuesQuery.failed, retry }}
      />
      <div className="min-h-dvh bg-canvas flex flex-col items-center justify-center p-4 sm:p-6 select-none">
        <div className="max-w-lg w-full bg-card border border-border p-6 sm:p-8 rounded-2xl shadow-sm space-y-5">
          <div className="text-center space-y-1">
            <Badge
              size="sm"
              className="mx-auto"
              style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              {tenant?.name || tr('Check-in')}
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface pt-1">
              {tr('Join the Queue')}
            </h1>
            <p className="text-sm text-on-surface-variant">
              {paper ? tr('Your ticket is printed here.') : tr('Your ticket appears on this screen. Scan it to follow your place in line.')}
            </p>
            <div role="group" aria-label={tr('Language')} className="flex flex-wrap justify-center gap-2 pt-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  lang={l.code}
                  aria-pressed={language === l.code}
                  onClick={() => void chooseLanguage(l.code, false)}
                  className={`min-h-11 cursor-pointer rounded-xl border px-4 text-sm font-semibold ${
                    language === l.code
                      ? 'border-transparent'
                      : 'border-border bg-surface-container-low text-on-surface'
                  }`}
                  style={
                    language === l.code ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' } : undefined
                  }
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>

          {loadingQueues ? (
            <div className="space-y-3 py-4">
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-44 w-full rounded-xl" />
            </div>
          ) : router.isReady && !kioskKey ? (
            <Notice tone="warning">
              {tr('This kiosk is not set up yet. Open it again from "Displays & QR" in the dashboard.')}
            </Notice>
          ) : loadFailed ? (
            <div role="alert" className="space-y-3 text-center">
              <Notice tone="warning">{tr('Check-in is not working right now. Please ask at the desk.')}</Notice>
              <Button type="button" size="lg" variant="outline" onClick={retry} className="min-h-12">
                {tr('Try again')}
              </Button>
            </div>
          ) : queues.length === 0 ? (
            <Notice tone="warning">
              {lines.length === 1 && notNow.length === 1
                ? lineNotice(notNow[0].closedBecause)
                : tr('No open walk-in queues right now. Please ask reception for assistance.')}
            </Notice>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {notNow.map((q) => (
                <p key={q.id} className="text-sm text-on-surface-variant">
                  <span className="font-bold text-on-surface">{q.name}</span> {lineNotice(q.closedBecause)}
                </p>
              ))}
              {queues.length > 1 && (
                <fieldset className="space-y-1.5">
                  <legend className="block text-sm font-bold text-on-surface-variant uppercase tracking-wider">
                    {tr('Select Queue')}
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {queues.map((q) => {
                      const active = selectedQueueId === q.id;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => handleQueueChange(q)}
                          className={`min-h-11 p-3 rounded-xl border text-left text-sm font-bold transition-colors cursor-pointer ${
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
                  <legend className="text-sm font-bold uppercase tracking-wider text-on-surface-variant">
                    {tr('Select Service')}
                  </legend>
                  {groupByDepartment(selectedQ.services).map((group, _i, groups) => (
                  <div key={group.name ?? ''} className="space-y-1.5">
                  {groups.length > 1 && (
                    <p className="pt-1 text-sm font-semibold text-on-surface">{group.name ?? tr('Other services')}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {group.services.map((svc) => {
                      const active = selectedServiceId === svc.id;
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedServiceId(svc.id)}
                          className={`px-3.5 min-h-11 py-2 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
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
                  </div>
                  ))}
                </fieldset>
              )}

              {asksPartySize && <PeopleStepper guests={guests} onChange={setGuests} />}

              <div className="space-y-1">
                <label htmlFor="kiosk-name-input" className="sr-only">
                  {tr('Your name (optional)')}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="kiosk-name-input"
                    type="text"
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={tr('Your name (optional)')}
                    className="w-full min-h-12 pl-10 pr-4 py-3 rounded-xl bg-surface-container-lowest border border-input text-base text-on-surface outline-none focus:ring-2"
                    style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                  />
                </div>
              </div>

              <div
                className="grid grid-cols-2 p-1 bg-surface-container rounded-xl gap-1"
                role="tablist"
                aria-label={tr('Notification channel')}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={contactMode === 'phone'}
                  onClick={() => {
                    setContactMode('phone');
                    setError('');
                  }}
                  className={`min-h-11 py-2 text-sm font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    contactMode === 'phone'
                      ? 'bg-card text-on-surface shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  {tr('Mobile / WhatsApp')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={contactMode === 'email'}
                  onClick={() => {
                    setContactMode('email');
                    setError('');
                  }}
                  className={`min-h-11 py-2 text-sm font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    contactMode === 'email'
                      ? 'bg-card text-on-surface shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  {tr('Email Address')}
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
                    {tr('Mobile or WhatsApp number')}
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
                      placeholder={tr('Tap digits below or type number')}
                      className="w-full min-h-14 pl-11 pr-4 text-xl sm:text-2xl font-mono text-center bg-surface-container-low border border-input rounded-xl tracking-wider text-on-surface outline-none focus:ring-2 placeholder:font-sans placeholder:text-base placeholder:tracking-normal"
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
                      aria-label={tr('Delete last digit')}
                      className="min-h-14 text-base py-3 bg-danger-soft hover:opacity-90 text-danger rounded-xl font-bold transition-opacity cursor-pointer"
                    >
                      <Delete className="mx-auto size-6" aria-hidden="true" />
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
                      disabled={!connected || isSubmitting || phone.replace(/\D/g, '').length < 6}
                      className="min-h-14 text-base leading-tight px-1 py-2 rounded-xl font-bold transition-opacity disabled:opacity-40 cursor-pointer"
                      style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                    >
                      {isSubmitting ? '…' : tr('Get ticket')}
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <label htmlFor="kiosk-email-input" className="sr-only">
                    {tr('Email Address')}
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
                  {newsText && <NewsBox text={newsText} checked={wantsNews} onChange={setWantsNews} />}
                  <Button
                    type="submit"
                    size="lg"
                    block
                    loading={isSubmitting}
                    disabled={!connected || isSubmitting || !email.includes('@')}
                    className="min-h-12 font-bold"
                    style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    {isSubmitting ? tr('Processing...') : tr('Get ticket')}
                  </Button>
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                size="lg"
                block
                disabled={!connected || isSubmitting}
                onClick={() => void handleSubmit(undefined, true)}
                className="min-h-12"
              >
                {tr('I have no phone or email')}
              </Button>

              {error && (
                <div role="alert">
                  <Notice tone="danger">{error}</Notice>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </CustomerPortalShell>
  );
}
