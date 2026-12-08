import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import PhoneInput from 'react-phone-number-input';
import { Minus, Plus, Sparkles, X } from 'lucide-react';
import { Button, Field, Input, Notice } from '@/components/ui';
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
  const guests = accompanyingGuests || 0;
  const [autofilledFromSaved, setAutofilledFromSaved] = useState(false);

  // Returning customer autofill when inputs are blank
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (name || phone || email) return;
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
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -16 }}
      className="flex-1 space-y-5"
    >
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
          Your contact details
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant">
          We&apos;ll send your live ticket pass and turn reminders here.
        </p>
      </div>

      {autofilledFromSaved && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/25 bg-info-soft/60 px-3.5 py-2.5 text-xs text-on-surface">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Sparkles className="size-3.5 text-primary shrink-0" />
            Prefilled from your last visit
          </span>
          <button
            type="button"
            onClick={handleClearSaved}
            className="inline-flex items-center gap-1 font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="size-3.5" />
            Not you? Clear
          </button>
        </div>
      )}

      <form onSubmit={onNext} className="space-y-5">
        <div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs">
          <Field label="Full name" required>
            <Input
              type="text"
              name="customerName"
              autoComplete="name"
              enterKeyHint="next"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jane Smith"
              required
              className="min-h-12 text-base sm:text-sm"
            />
          </Field>

          <Field
            label="WhatsApp / Mobile number"
            hint="Enter WhatsApp number, email, or both for live queue notifications."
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
            label="Email address"
            hint="For email receipt, calendar invite (.ics), and OTP fallback."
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
              placeholder="jane@example.com"
              className="min-h-12 text-base sm:text-sm"
            />
          </Field>

          {extraGlobalFields.map((field) => (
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
                  className="w-full rounded-xl border border-border bg-surface-container-lowest p-3 text-base sm:text-sm text-on-surface outline-none focus:ring-2"
                  style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                />
              ) : field.type === 'checkbox' ? (
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-on-surface">
                  <input
                    type="checkbox"
                    checked={Boolean(globalResponses[field.id])}
                    onChange={(e) => onGlobalResponseChange?.(field.id, e.target.checked)}
                    required={Boolean(field.required)}
                    className="size-4 rounded"
                    style={{ accentColor: 'var(--brand, #4f46e5)' }}
                  />
                  <span>{field.placeholder || 'Yes'}</span>
                </label>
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
                  className="min-h-12 text-base sm:text-sm"
                />
              )}
            </Field>
          ))}

          {showGuestCount && (
            <div role="group" aria-labelledby="guest-count-label" className="flex flex-col gap-1.5 pt-2 border-t border-border/60">
              <span id="guest-count-label" className="text-sm font-medium text-on-surface">
                Additional guests / plates
              </span>
              <div className="flex items-center gap-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-lg"
                  aria-label="One fewer"
                  disabled={guests === 0}
                  onClick={() => setAccompanyingGuests?.(Math.max(0, guests - 1))}
                >
                  <Minus aria-hidden />
                </Button>
                <output aria-live="polite" className="w-12 text-center text-xl font-bold tabular-nums">
                  {guests}
                </output>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-lg"
                  aria-label="One more"
                  onClick={() => setAccompanyingGuests?.(guests + 1)}
                >
                  <Plus aria-hidden />
                </Button>
              </div>
              <p className="text-xs text-on-surface-variant">
                Total party size: {1 + guests} {1 + guests === 1 ? 'person' : 'people'}
              </p>
            </div>
          )}
        </div>

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        <PortalStickyFooter>
          <div className="flex w-full gap-3">
            <Button type="button" variant="secondary" size="lg" className="w-1/3 min-h-12" onClick={onBack}>
              Back
            </Button>
            <Button
              type="submit"
              size="lg"
              className="flex-1 min-h-12 text-base font-bold"
              style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              Review Booking
            </Button>
          </div>
        </PortalStickyFooter>
      </form>
    </motion.div>
  );
};
