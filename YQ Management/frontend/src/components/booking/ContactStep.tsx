import { tr, trn } from '@/lib/i18n';
import React, { useEffect, useId, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import PhoneInput from 'react-phone-number-input';
import { Minus, Plus, Sparkles, X } from 'lucide-react';
import { Button, Field, Input, Notice } from '@/components/ui';
import { DEFAULT_BRAND_COLOR } from '@/lib/brand-theme';
import { PortalStickyFooter } from '../customer/CustomerPortalShell';

export interface SavedCustomerProfile {
  name?: string;
  phone?: string;
  email?: string;
}

export const CUSTOMER_PROFILE_STORAGE_KEY = 'yq_customer_profile';

export interface GlobalIntakeFieldItem {
  id: string;
  label: string;
  type: string;
  required?: boolean;
  placeholder?: string;
  options?: string[];
}

interface ContactStepProps {
  name: string;
  setName: (name: string) => void;
  phone: string;
  setPhone: (phone: string) => void;
  email?: string;
  setEmail?: (email: string) => void;
  accompanyingGuests?: number;
  setAccompanyingGuests?: (num: number) => void;
  showGuestCount?: boolean;
  defaultCountry: AnyFixMe;
  errorMsg: string;
  primaryColor: string;
  globalFields?: GlobalIntakeFieldItem[];
  globalResponses?: Record<string, AnyFixMe>;
  onGlobalResponseChange?: (fieldId: string, value: AnyFixMe) => void;
  onNext: (e: React.FormEvent) => void;
  onBack: () => void;
}

export const ContactStep: React.FC<ContactStepProps> = ({
  name,
  setName,
  phone,
  setPhone,
  email,
  setEmail,
  accompanyingGuests,
  setAccompanyingGuests,
  showGuestCount,
  defaultCountry,
  errorMsg,
  primaryColor,
  globalFields = [],
  globalResponses = {},
  onGlobalResponseChange,
  onNext,
  onBack,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const baseId = useId();
  const guests = accompanyingGuests || 0;
  const [autofilledFromSaved, setAutofilledFromSaved] = useState(false);
  const [touched, setTouched] = useState<{ name?: boolean; email?: boolean }>({});

  const nameInvalid = Boolean(touched.name && !name.trim());
  const emailInvalid = Boolean(
    touched.email && email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()),
  );

  // Returning customer autofill when inputs are blank (deferred past commit for React 19 / SSR hydration safety)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (name || phone || email) return;
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(CUSTOMER_PROFILE_STORAGE_KEY);
        if (!raw) return;
        const saved: SavedCustomerProfile = JSON.parse(raw);
        if (saved.name || saved.phone || saved.email) {
          if (saved.name) setName(saved.name);
          if (saved.phone) setPhone(saved.phone);
          if (saved.email && setEmail) setEmail(saved.email);
          setAutofilledFromSaved(true);
        }
      } catch {
        // ignore storage errors
      }
    }, 0);
    return () => window.clearTimeout(timer);
    // Only evaluate once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClearSaved = () => {
    setName('');
    setPhone('');
    setEmail?.('');
    setAutofilledFromSaved(false);
    try {
      localStorage.removeItem(CUSTOMER_PROFILE_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  // Deduplicate built-in contact fields from custom global intake fields
  const extraGlobalFields = globalFields.filter((f) => {
    const k = (f.id || f.label || '').toLowerCase();
    return k !== 'name' && k !== 'full_name' && k !== 'phone' && k !== 'mobile' && k !== 'email';
  });

  return (
    <motion.div
      key="step35"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="flex-1 space-y-5"
    >
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
          {tr('Your contact details')}
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant">
          {tr("We'll send your live ticket pass and turn reminders here.")}
        </p>
      </div>

      {autofilledFromSaved && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-info-soft/70 px-3.5 py-2 text-xs text-on-surface">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Sparkles
              className="size-3.5 shrink-0"
              style={{ color: `var(--brand-ink, ${primaryColor})` }}
              aria-hidden="true"
            />
            {tr('Prefilled from your last visit')}
          </span>
          <button
            type="button"
            onClick={handleClearSaved}
            className="inline-flex min-h-11 items-center gap-1 px-2 font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="size-3.5" aria-hidden="true" />
            {tr('Not you? Clear')}
          </button>
        </div>
      )}

      <form onSubmit={onNext} className="space-y-5">
        <div className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5 shadow-xs">
          <Field
            label={tr('Full name')}
            required
            error={nameInvalid ? tr('Please enter your full name.') : undefined}
          >
            <Input
              type="text"
              name="customerName"
              autoComplete="name"
              enterKeyHint="next"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              aria-invalid={nameInvalid ? 'true' : 'false'}
              placeholder="Jane Smith"
              required
              inputSize="touch"
            />
          </Field>

          <Field
            label={tr('WhatsApp / Mobile number')}
            hint={tr('Enter WhatsApp number, email, or both for live queue notifications.')}
          >
            <PhoneInput
              international
              defaultCountry={defaultCountry}
              value={phone}
              onChange={(v: AnyFixMe) => setPhone(v || '')}
              className="PhoneInput text-base sm:text-sm"
            />
          </Field>

          <Field
            label={tr('Email Address')}
            hint={tr('For email receipt, calendar invite (.ics), and OTP fallback.')}
            error={emailInvalid ? tr('Enter an email address in the format you@example.com.') : undefined}
          >
            <Input
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              value={email || ''}
              onChange={(e) => setEmail?.(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              aria-invalid={emailInvalid ? 'true' : 'false'}
              placeholder="jane@example.com"
              inputSize="touch"
            />
          </Field>

          {extraGlobalFields.map((field) => {
            const fid = `${baseId}-${field.id}`;
            if (field.type === 'checkbox') {
              return (
                <div key={field.id} className="space-y-1.5">
                  <label
                    htmlFor={fid}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface-container-lowest px-3.5 py-2.5 text-sm text-on-surface"
                  >
                    <input
                      id={fid}
                      type="checkbox"
                      checked={Boolean(globalResponses[field.id])}
                      onChange={(e) => onGlobalResponseChange?.(field.id, e.target.checked)}
                      required={Boolean(field.required)}
                      className="size-4 rounded shrink-0"
                      style={{ accentColor: `var(--brand, ${DEFAULT_BRAND_COLOR})` }}
                    />
                    <span>
                      {field.placeholder || field.label}{' '}
                      {field.required && <span className="text-danger">*</span>}
                    </span>
                  </label>
                </div>
              );
            }

            if (field.type === 'radio' || field.type === 'multiselect') {
              const opts = field.options || [];
              const multi = field.type === 'multiselect';
              const curArr: string[] = Array.isArray(globalResponses[field.id])
                ? globalResponses[field.id]
                : [];
              return (
                <fieldset key={field.id} className="space-y-2">
                  <legend className="text-xs font-medium text-on-surface">
                    {field.label}{' '}
                    {field.required && <span className="text-danger">*</span>}
                  </legend>
                  <div className="space-y-1.5">
                    {opts.map((opt) => {
                      const checked = multi
                        ? curArr.includes(opt)
                        : globalResponses[field.id] === opt;
                      return (
                        <label
                          key={opt}
                          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface-container-lowest px-3.5 py-2 text-sm text-on-surface"
                        >
                          <input
                            type={multi ? 'checkbox' : 'radio'}
                            name={fid}
                            checked={checked}
                            onChange={(e) => {
                              if (multi) {
                                const next = e.target.checked
                                  ? [...curArr, opt]
                                  : curArr.filter((v) => v !== opt);
                                onGlobalResponseChange?.(field.id, next);
                              } else {
                                onGlobalResponseChange?.(field.id, opt);
                              }
                            }}
                            required={Boolean(field.required && !multi && !globalResponses[field.id])}
                            className="size-4 shrink-0"
                            style={{ accentColor: `var(--brand, ${DEFAULT_BRAND_COLOR})` }}
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              );
            }

            return (
              <Field
                key={field.id}
                label={field.label}
                required={Boolean(field.required)}
              >
                {field.type === 'textarea' ? (
                  <textarea
                    value={globalResponses[field.id] || ''}
                    onChange={(e) => onGlobalResponseChange?.(field.id, e.target.value)}
                    placeholder={field.placeholder || field.label}
                    required={Boolean(field.required)}
                    rows={3}
                    className="w-full rounded-lg border border-input bg-surface-container-lowest p-3 text-base sm:text-sm text-on-surface outline-none focus:ring-2"
                    style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                  />
                ) : (field.type === 'select' || field.type === 'dropdown') && field.options?.length ? (
                  <select
                    value={globalResponses[field.id] || ''}
                    onChange={(e) => onGlobalResponseChange?.(field.id, e.target.value)}
                    required={Boolean(field.required)}
                    className="w-full min-h-12 rounded-lg border border-input bg-surface-container-lowest px-3 text-base sm:text-sm text-on-surface outline-none focus:ring-2"
                    style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                  >
                    <option value="" disabled>
                      {field.placeholder || tr('Select an option')}
                    </option>
                    {field.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    type={
                      field.type === 'number'
                        ? 'number'
                        : field.type === 'date'
                          ? 'date'
                          : 'text'
                    }
                    value={globalResponses[field.id] || ''}
                    onChange={(e) => onGlobalResponseChange?.(field.id, e.target.value)}
                    placeholder={field.placeholder || field.label}
                    required={Boolean(field.required)}
                    inputSize="touch"
                  />
                )}
              </Field>
            );
          })}

          {showGuestCount && (
            <div role="group" aria-labelledby="guest-count-label" className="flex flex-col gap-1.5 pt-2 border-t border-border/60">
              <span id="guest-count-label" className="text-sm font-medium text-on-surface">
                {tr('Additional guests / plates')}
              </span>
              <div className="flex items-center gap-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-lg"
                  className="min-h-11 min-w-11"
                  aria-label={tr('One fewer')}
                  disabled={guests === 0}
                  onClick={() => setAccompanyingGuests?.(Math.max(0, guests - 1))}
                >
                  <Minus aria-hidden="true" />
                </Button>
                <output aria-live="polite" className="w-12 text-center text-xl font-bold tabular-nums">
                  {guests}
                </output>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-lg"
                  className="min-h-11 min-w-11"
                  aria-label={tr('One more')}
                  onClick={() => setAccompanyingGuests?.(guests + 1)}
                >
                  <Plus aria-hidden="true" />
                </Button>
              </div>
              <p className="text-xs text-on-surface-variant">
                {`${tr('Party Size')}: ${trn('1 person', '{count} people', 1 + guests)}`}
              </p>
            </div>
          )}
        </div>

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        <PortalStickyFooter>
          <div className="flex w-full gap-3">
            <Button type="button" variant="secondary" size="lg" className="w-1/3 min-h-12" onClick={onBack}>
              {tr('Back')}
            </Button>
            <Button
              type="submit"
              size="lg"
              className="flex-1 min-h-12 text-base font-bold"
              style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              {tr('Review Booking')}
            </Button>
          </div>
        </PortalStickyFooter>
      </form>
    </motion.div>
  );
};
