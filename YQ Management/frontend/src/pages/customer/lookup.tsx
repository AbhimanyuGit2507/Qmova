import { tr, useLanguage } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarPlus,
  CheckCircle2,
  ArrowRight,
  HelpCircle,
  Ticket,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/router';
import { fetchApi } from '../../lib/api';
import { detectCountryCode, getInitialCountryIso } from '../../lib/country-codes';
import { buildTenantPortalPath } from '../../lib/portal-routes';
import { CustomerPortalShell, type PortalTenantMeta } from '../../components/customer/CustomerPortalShell';
import { PhoneLookupForm } from '../../components/customer/PhoneLookupForm';
import { Notice } from '@/components/ui';

type ExtendedTenantMeta = PortalTenantMeta & {
  operatingCountries?: string[];
};

/**
 * Global "Find my bookings".
 *
 * SECURITY: the server never returns bookings for an arbitrary phone/email.
 * It sends the tracking links to that phone (WhatsApp) or email instead, and
 * replies with the same message whether or not anything was found.
 */
export default function CustomerLookup() {
  useLanguage();
  const router = useRouter();
  const initialContact = (router.query.contact || router.query.email || router.query.phone) as string | undefined;
  const querySubdomain = typeof router.query.subdomain === 'string' ? router.query.subdomain.trim() : '';

  const [mode, setMode] = useState<'phone' | 'email'>(() =>
    typeof initialContact === 'string' && initialContact.includes('@') ? 'email' : 'phone',
  );
  const [defaultCountry, setDefaultCountry] = useState<AnyFixMe>(() => getInitialCountryIso());
  const [savedTokens, setSavedTokens] = useState<string[]>([]);
  const [tenantMeta, setTenantMeta] = useState<ExtendedTenantMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentMessage, setSentMessage] = useState('');
  const [lastSubmittedMode, setLastSubmittedMode] = useState<'phone' | 'email' | null>(null);

  useEffect(() => {
    let active = true;
    detectCountryCode().then((c) => {
      if (active && c?.country) setDefaultCountry(c.country);
    });

    if (typeof window !== 'undefined') {
      const applyTenant = (t: ExtendedTenantMeta | null) => {
        if (!active || !t) return;
        setTenantMeta(t);
        const preferred = t.operatingCountries?.[0];
        if (preferred) {
          detectCountryCode(preferred).then((c) => {
            if (active && c?.country) setDefaultCountry(c.country);
          });
        }
      };

      const host = window.location.hostname.toLowerCase();
      const baseDomain = (process.env.NEXT_PUBLIC_DOMAIN_BASE || 'qmova.yqbuddy.com').toLowerCase();
      if (querySubdomain) {
        fetchApi<ExtendedTenantMeta>(`/tenant/public/${encodeURIComponent(querySubdomain)}`)
          .then(applyTenant)
          .catch(() => {});
      } else if (host && host !== baseDomain && !host.includes('localhost') && !/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
        if (host.endsWith(`.${baseDomain}`)) {
          const sub = host.slice(0, host.length - baseDomain.length - 1);
          fetchApi<ExtendedTenantMeta>(`/tenant/public/${encodeURIComponent(sub)}`)
            .then(applyTenant)
            .catch(() => {});
        } else {
          fetchApi<ExtendedTenantMeta>(`/tenant/public/by-host?host=${encodeURIComponent(host)}`)
            .then(applyTenant)
            .catch(() => {});
        }
      }

      try {
        const collected: string[] = [];
        for (let i = 0; i < localStorage.length; i += 1) {
          const key = localStorage.key(i);
          if (!key || !key.startsWith('qmova_active_tokens')) continue;
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            arr.forEach((tok) => {
              if (typeof tok === 'string' && tok && !collected.includes(tok)) {
                collected.push(tok);
              }
            });
          }
        }
        queueMicrotask(() => {
          if (active) setSavedTokens(collected.slice(0, 6));
        });
      } catch {
        // ignore storage errors
      }
    }
    return () => {
      active = false;
    };
  }, [querySubdomain]);

  const handleLookupSubmit = async ({ contact }: { mode: 'phone' | 'email'; contact: string }) => {
    setLoading(true);
    setError('');
    setSentMessage('');
    setLastSubmittedMode(mode);
    try {
      const res = await fetchApi<{ message?: string }>('/public-visit/lookup', {
        method: 'POST',
        body: JSON.stringify({ contact }),
      });
      setSentMessage(
        res?.message ||
          tr('If we found active bookings matching this contact, we have sent your ticket tracking links.'),
      );
    } catch (err: AnyFixMe) {
      setError(err?.message || tr('Unable to look up bookings right now. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleClearDeviceTokens = () => {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith('qmova_active_tokens')) toRemove.push(k);
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.cookie = 'qmova_session=; path=/; max-age=0; SameSite=Lax';
    }
    setSavedTokens([]);
  };

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('localhost') || window.location.hostname === '127.0.0.1');
  const bookingHref = tenantMeta?.subdomain
    ? isLocalHost
      ? `/t/${encodeURIComponent(tenantMeta.subdomain)}/booking`
      : buildTenantPortalPath('/booking', router.asPath, tenantMeta.subdomain)
    : tenantMeta?.id
      ? `/book/${encodeURIComponent(tenantMeta.id)}`
      : null;

  return (
    <CustomerPortalShell
      tenant={tenantMeta}
      title={tr('Find your bookings | {name}', { name: tenantMeta?.name || tr('Customer Portal') })}
      description={tr('Recover your active queue pass and appointment links via WhatsApp or email.')}
      maxWidth="sm"
    >
      <div className="space-y-6">
        <div className="space-y-1.5 text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            {tr('Find your bookings')}
          </h1>
          <p className="text-sm text-on-surface-variant max-w-md mx-auto">
            {tr("Enter the phone number or email you booked with and we'll send your live ticket links privately.")}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-5">
          <PhoneLookupForm
            mode={mode}
            onModeChange={(nextMode) => {
              setMode(nextMode);
              setError('');
              setSentMessage('');
            }}
            defaultCountry={defaultCountry}
            loading={loading}
            errorMsg={error}
            onSubmit={handleLookupSubmit}
            submitLabel={tr('Send My Ticket Links')}
          />

          {sentMessage && (
            <div className="space-y-3" aria-live="polite">
              <Notice tone="success">
                <span className="inline-flex items-start gap-2">
                  <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
                  <span>{sentMessage}</span>
                </span>
              </Notice>

              <div className="rounded-xl border border-border bg-surface-container-low p-4 space-y-2.5 text-xs text-on-surface-variant">
                <p className="font-bold text-on-surface flex items-center gap-1.5">
                  <HelpCircle className="size-3.5 text-primary" />
                  {tr("Didn't get your link?")}
                </p>
                <ul className="space-y-1 list-disc pl-4">
                  <li>{tr('Check your country dial code or try without a leading zero.')}</li>
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setMode(lastSubmittedMode === 'email' ? 'phone' : 'email');
                        setSentMessage('');
                        setError('');
                      }}
                      className="font-semibold text-primary underline underline-offset-2 cursor-pointer"
                    >
                      {lastSubmittedMode === 'email' ? tr('Try your phone number instead') : tr('Try your email address instead')}
                    </button>
                  </li>
                  <li>{tr('Look in your spam or message requests folder.')}</li>
                </ul>
                {bookingHref && (
                  <div className="pt-1">
                    <Link
                      href={bookingHref}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-xs font-bold text-on-surface hover:border-primary/40 transition-colors"
                    >
                      <CalendarPlus className="size-4 text-primary" />
                      {tr('Need a new spot? Book an appointment')}
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {savedTokens.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <Ticket className="size-3.5 text-primary" />
                {tr('Recent Tickets on This Device')}
              </p>
              <button
                type="button"
                onClick={handleClearDeviceTokens}
                className="inline-flex min-h-11 items-center gap-1 px-2 text-xs font-semibold text-on-surface-variant hover:text-danger cursor-pointer"
              >
                <Trash2 className="size-3.5" />
                {tr('Clear')}
              </button>
            </div>
            <div className="space-y-2">
              {savedTokens.map((tok, idx) => (
                <Link
                  key={tok}
                  href={`/customer/status/${encodeURIComponent(tok)}`}
                  className="flex min-h-11 items-center justify-between rounded-xl border border-border bg-surface-container-low px-3.5 py-2.5 text-xs font-semibold text-on-surface hover:border-primary/40 transition-colors"
                >
                  <span>{tr('Saved Booking #{idx}', { idx: idx + 1 })}</span>
                  <span className="inline-flex items-center gap-1 text-primary">
                    {tr('Open Tracker')}{' '}<ArrowRight className="size-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </CustomerPortalShell>
  );
}
