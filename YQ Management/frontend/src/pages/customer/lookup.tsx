import { useEffect, useState } from 'react';
import Link from 'next/link';
import PhoneInput from 'react-phone-number-input';
import 'react-phone-number-input/style.css';
import {
  Search,
  AlertCircle,
  Phone,
  Mail,
  CheckCircle2,
  ArrowRight,
  Ticket,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/router';
import { fetchApi } from '../../lib/api';
import { detectCountryCode, getInitialCountryIso } from '../../lib/country-codes';
import { CustomerPortalShell, type PortalTenantMeta } from '../../components/customer/CustomerPortalShell';
import { Button, Field, Input, Notice } from '@/components/ui';

/**
 * Global "Find my bookings".
 *
 * SECURITY: the server never returns bookings for an arbitrary phone/email.
 * It sends the tracking links to that phone (WhatsApp) or email instead, and
 * replies with the same message whether or not anything was found.
 */
export default function CustomerLookup() {
  const router = useRouter();
  const initialContact = (router.query.contact || router.query.email || router.query.phone) as string | undefined;

  const [mode, setMode] = useState<'phone' | 'email'>(() =>
    typeof initialContact === 'string' && initialContact.includes('@') ? 'email' : 'phone',
  );
  const [phone, setPhone] = useState(
    typeof initialContact === 'string' && !initialContact.includes('@') ? initialContact : '',
  );
  const [email, setEmail] = useState(
    typeof initialContact === 'string' && initialContact.includes('@') ? initialContact : '',
  );
  const [defaultCountry, setDefaultCountry] = useState<AnyFixMe>(() => getInitialCountryIso());
  const [savedTokens, setSavedTokens] = useState<string[]>([]);
  const [tenantMeta, setTenantMeta] = useState<PortalTenantMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentMessage, setSentMessage] = useState('');

  useEffect(() => {
    detectCountryCode().then((c) => {
      if (c?.country) setDefaultCountry(c.country);
    });
    if (typeof window !== 'undefined') {
      const host = window.location.hostname.toLowerCase();
      const baseDomain = (process.env.NEXT_PUBLIC_DOMAIN_BASE || 'qmova.yqbuddy.com').toLowerCase();
      if (host && host !== baseDomain && !host.includes('localhost')) {
        if (host.endsWith(`.${baseDomain}`)) {
          const sub = host.slice(0, host.length - baseDomain.length - 1);
          fetchApi<PortalTenantMeta>(`/tenant/public/${encodeURIComponent(sub)}`)
            .then((t) => { if (t) setTenantMeta(t); })
            .catch(() => {});
        } else {
          fetchApi<PortalTenantMeta>(`/tenant/public/by-host?host=${encodeURIComponent(host)}`)
            .then((t) => { if (t) setTenantMeta(t); })
            .catch(() => {});
        }
      }
      try {
        const raw = localStorage.getItem('qmova_active_tokens');
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) setSavedTokens(arr.filter(Boolean).slice(0, 5));
        }
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = mode === 'email' ? email.trim() : (phone || '').trim();
    if (!value) {
      setError(mode === 'email' ? 'Please enter your email address.' : 'Please enter your mobile number.');
      return;
    }
    if (mode === 'email' && (!value.includes('@') || !value.includes('.'))) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    setError('');
    setSentMessage('');
    try {
      const res = await fetchApi<{ message?: string }>('/public-visit/lookup', {
        method: 'POST',
        body: JSON.stringify({ contact: value }),
      });
      setSentMessage(
        res?.message ||
          'If we found active bookings matching this contact, we have sent your ticket tracking links.',
      );
    } catch (err: AnyFixMe) {
      setError(err?.message || 'Unable to look up bookings right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <CustomerPortalShell
      tenant={tenantMeta}
      title={`Find My Bookings | ${tenantMeta?.name || 'Customer Portal'}`}
      description="Recover your active queue pass and appointment links via WhatsApp or email."
      maxWidth="sm"
    >
      <div className="space-y-6">
        <div className="space-y-1.5 text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            Find your bookings
          </h1>
          <p className="text-sm text-on-surface-variant max-w-md mx-auto">
            Enter the phone number or email you booked with and we&apos;ll send your live ticket links privately.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-5">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container p-1" role="tablist" aria-label="Lookup method">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'phone'}
              onClick={() => {
                setMode('phone');
                setError('');
                setSentMessage('');
              }}
              className={`min-h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'phone'
                  ? 'bg-card text-on-surface shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Phone className="size-3.5" />
              WhatsApp Phone
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'email'}
              onClick={() => {
                setMode('email');
                setError('');
                setSentMessage('');
              }}
              className={`min-h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'email'
                  ? 'bg-card text-on-surface shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Mail className="size-3.5" />
              Email Address
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'phone' ? (
              <Field label="Phone / WhatsApp Number" required>
                <div className="rounded-xl border border-border bg-surface-container-lowest px-3.5 py-2.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
                  <PhoneInput
                    international
                    defaultCountry={defaultCountry}
                    value={phone}
                    onChange={(v: AnyFixMe) => setPhone(v || '')}
                    className="w-full text-base sm:text-sm [&_.PhoneInputInput]:bg-transparent [&_.PhoneInputInput]:outline-none [&_.PhoneInputInput]:w-full"
                  />
                </div>
              </Field>
            ) : (
              <Field label="Email Address" required>
                <Input
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="min-h-12 text-base sm:text-sm"
                />
              </Field>
            )}

            {error && (
              <Notice tone="danger">
                <span className="inline-flex items-center gap-1.5">
                  <AlertCircle className="size-4 shrink-0" />
                  {error}
                </span>
              </Notice>
            )}

            {sentMessage && (
              <Notice tone="success">
                <span className="inline-flex items-start gap-2">
                  <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
                  <span>{sentMessage}</span>
                </span>
              </Notice>
            )}

            <Button
              type="submit"
              size="lg"
              block
              loading={loading}
              className="min-h-12 text-base font-bold"
            >
              <Search className="size-4" />
              <span>Send My Ticket Links</span>
            </Button>
          </form>
        </div>

        {savedTokens.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <Ticket className="size-3.5 text-primary" />
                Recent Tickets on This Device
              </p>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('qmova_active_tokens');
                  setSavedTokens([]);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-surface-variant hover:text-danger cursor-pointer"
              >
                <Trash2 className="size-3" />
                Clear
              </button>
            </div>
            <div className="space-y-2">
              {savedTokens.map((tok, idx) => (
                <Link
                  key={tok}
                  href={`/customer/status/${encodeURIComponent(tok)}`}
                  className="flex min-h-11 items-center justify-between rounded-xl border border-border bg-surface-container-low px-3.5 py-2.5 text-xs font-semibold text-on-surface hover:border-primary/40 transition-colors"
                >
                  <span>Saved Booking #{idx + 1}</span>
                  <span className="inline-flex items-center gap-1 text-primary">
                    Open Tracker <ArrowRight className="size-3.5" />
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
