import { tr } from '@/lib/i18n';
import React, { useId, useState } from 'react';
import PhoneInput, { isValidPhoneNumber } from 'react-phone-number-input';
import 'react-phone-number-input/style.css';
import { ArrowRight, Loader2, Mail, MessageSquare } from 'lucide-react';
import { Button, Field, Input, Notice } from '@/components/ui';

export interface PhoneLookupFormProps {
  defaultCountry?: AnyFixMe;
  loading?: boolean;
  errorMsg?: string;
  onSubmit: (payload: { mode: 'phone' | 'email'; contact: string }) => void;
  submitLabel?: string;
  mode?: 'phone' | 'email';
  onModeChange?: (mode: 'phone' | 'email') => void;
  /** False when the business cannot send WhatsApp: only email is offered. */
  phoneEnabled?: boolean;
}

export const PhoneLookupForm: React.FC<PhoneLookupFormProps> = ({
  defaultCountry = 'ZA',
  loading = false,
  errorMsg,
  onSubmit,
  submitLabel = tr('Continue'),
  mode: controlledMode,
  onModeChange,
  phoneEnabled = true,
}) => {
  const [internalMode, setInternalMode] = useState<'phone' | 'email'>('phone');
  const activeMode = phoneEnabled ? (controlledMode ?? internalMode) : 'email';
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [localError, setLocalError] = useState('');

  const tabBaseId = useId();
  const phoneTabId = `${tabBaseId}-tab-phone`;
  const emailTabId = `${tabBaseId}-tab-email`;
  const phonePanelId = `${tabBaseId}-panel-phone`;
  const emailPanelId = `${tabBaseId}-panel-email`;

  const setMode = (next: 'phone' | 'email') => {
    setInternalMode(next);
    onModeChange?.(next);
    setLocalError('');
    setTouched(false);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = activeMode === 'phone' ? 'email' : 'phone';
      setMode(next);
      document
        .getElementById(next === 'phone' ? phoneTabId : emailTabId)
        ?.focus();
    }
  };

  const normalizedPhone = phone.replace(/[^\d+]/g, '').trim();
  const phoneInvalid =
    touched &&
    activeMode === 'phone' &&
    (!normalizedPhone ||
      normalizedPhone === '+' ||
      (normalizedPhone.startsWith('+')
        ? !isValidPhoneNumber(normalizedPhone)
        : normalizedPhone.replace(/\D/g, '').length < 7));

  const trimmedEmail = email.trim().toLowerCase();
  const emailInvalid =
    touched &&
    activeMode === 'email' &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setLocalError('');

    if (activeMode === 'phone') {
      const valid =
        Boolean(normalizedPhone) &&
        normalizedPhone !== '+' &&
        (normalizedPhone.startsWith('+')
          ? isValidPhoneNumber(normalizedPhone)
          : normalizedPhone.replace(/\D/g, '').length >= 7);
      if (!valid) {
        setLocalError(
          tr('Enter a valid mobile / WhatsApp number including country code.'),
        );
        return;
      }
      onSubmit({ mode: 'phone', contact: normalizedPhone });
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setLocalError(tr('Enter an email address in the format you@example.com.'));
        return;
      }
      onSubmit({ mode: 'email', contact: trimmedEmail });
    }
  };

  const visibleError = localError || errorMsg;

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4">
      {phoneEnabled && (
        <div
          role="tablist"
          aria-label={tr('Lookup method')}
          className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container p-1"
        >
          <button
            id={phoneTabId}
            type="button"
            role="tab"
            aria-selected={activeMode === 'phone'}
            aria-controls={phonePanelId}
            tabIndex={activeMode === 'phone' ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            onClick={() => setMode('phone')}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              activeMode === 'phone'
                ? 'bg-card text-on-surface shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <MessageSquare className="size-4" aria-hidden="true" />
            <span>{tr('Phone / WhatsApp')}</span>
          </button>
  
          <button
            id={emailTabId}
            type="button"
            role="tab"
            aria-selected={activeMode === 'email'}
            aria-controls={emailPanelId}
            tabIndex={activeMode === 'email' ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            onClick={() => setMode('email')}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              activeMode === 'email'
                ? 'bg-card text-on-surface shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Mail className="size-4" aria-hidden="true" />
            <span>{tr('Email Address')}</span>
          </button>
        </div>
      )}

      {activeMode === 'phone' ? (
        <div
          id={phonePanelId}
          role="tabpanel"
          aria-labelledby={phoneTabId}
          className="space-y-2"
        >
          <Field
            label={tr('Phone / WhatsApp Number')}
            hint={tr('Select country dial code and enter the number used when booking.')}
            error={
              phoneInvalid
                ? tr('Please check your country code and phone digits.')
                : undefined
            }
          >
            <PhoneInput
              international
              defaultCountry={defaultCountry}
              value={phone}
              onChange={(v: AnyFixMe) => {
                setPhone(v || '');
                if (localError) setLocalError('');
              }}
              onBlur={() => setTouched(true)}
              className="PhoneInput min-h-11 text-base sm:text-sm"
            />
          </Field>
        </div>
      ) : (
        <div
          id={emailPanelId}
          role="tabpanel"
          aria-labelledby={emailTabId}
          className="space-y-2"
        >
          <Field
            label={tr('Email Address')}
            hint={tr('Format: you@example.com')}
            error={
              emailInvalid
                ? tr('Enter an email address in the format you@example.com.')
                : undefined
            }
          >
            <Input
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (localError) setLocalError('');
              }}
              onBlur={() => setTouched(true)}
              aria-invalid={emailInvalid ? 'true' : 'false'}
              placeholder="name@example.com"
              inputSize="touch"
            />
          </Field>
        </div>
      )}

      {visibleError && <Notice tone="danger">{visibleError}</Notice>}

      <Button
        type="submit"
        size="lg"
        block
        loading={loading}
        disabled={loading}
        className="min-h-12 font-bold text-base"
        style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
      >
        {loading ? (
          <>
            <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
            <span>{tr('Sending...')}</span>
          </>
        ) : (
          <>
            <span>{submitLabel}</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </>
        )}
      </Button>
    </form>
  );
};

