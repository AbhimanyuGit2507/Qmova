import { tr } from '@/lib/i18n';
import React, { useEffect, useId, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, KeyRound, Loader2, RefreshCw } from 'lucide-react';
import { Button, Notice } from '@/components/ui';
import { PortalStickyFooter } from './CustomerPortalShell';

export interface OtpVerifyFormProps {
  otp: string;
  setOtp: (val: string) => void;
  channel?: 'whatsapp' | 'sms' | 'email';
  maskedTarget?: string;
  loading?: boolean;
  resending?: boolean;
  cooldownSeconds?: number;
  errorMsg?: string;
  onSubmit: (e: React.FormEvent) => void;
  onResend?: () => void;
  onBack?: () => void;
  submitLabel?: string;
  title?: string;
  active?: boolean;
}

/**
 * Single-input OTP verification form following Modern Web Guidance (`sms-otp-form`):
 * - Single `<input type="text" inputMode="numeric" autoComplete="one-time-code">`
 * - Format hint rendered above the input so mobile autofill bars never obscure it
 * - Complete `AbortController` WebOTP listener lifecycle calling `form.requestSubmit()`
 */
export const OtpVerifyForm: React.FC<OtpVerifyFormProps> = ({
  otp,
  setOtp,
  channel = 'whatsapp',
  maskedTarget,
  loading = false,
  resending = false,
  cooldownSeconds = 0,
  errorMsg,
  onSubmit,
  onResend,
  onBack,
  submitLabel = tr('Verify & Confirm'),
  title = tr('Enter verification code'),
  active = true,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const inputId = useId();
  const hintId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopWebOtp = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  };

  const startWebOtp = () => {
    if (
      !active ||
      typeof window === 'undefined' ||
      !('OTPCredential' in window) ||
      typeof navigator === 'undefined' ||
      !navigator.credentials
    ) {
      return;
    }
    stopWebOtp();
    const ac = new AbortController();
    abortRef.current = ac;

    (
      navigator.credentials.get as (opts: {
        otp?: { transport: string[] };
        signal?: AbortSignal;
      }) => Promise<{ code?: string } | null>
    )({
      otp: { transport: ['sms'] },
      signal: ac.signal,
    })
      .then((cred) => {
        if (!cred?.code) return;
        const clean = cred.code.replace(/\D/g, '').slice(0, 6);
        if (!clean) return;
        setOtp(clean);
        requestAnimationFrame(() => {
          formRef.current?.requestSubmit();
        });
      })
      .catch((err) => {
        if (err && err.name === 'AbortError') return;
      });
  };

  useEffect(() => {
    if (!active) {
      stopWebOtp();
      return;
    }
    startWebOtp();
    return () => stopWebOtp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const handleFormSubmit = (e: React.FormEvent) => {
    stopWebOtp();
    onSubmit(e);
  };

  const handleResendClick = () => {
    if (!onResend) return;
    stopWebOtp();
    onResend();
    startWebOtp();
  };

  const channelLabel =
    channel === 'email' ? 'email' : channel === 'sms' ? 'SMS' : 'WhatsApp';

  return (
    <motion.div
      key="otp-verify-step"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="flex-1 w-full max-w-md mx-auto space-y-5"
    >
      <div className="space-y-1.5 text-center sm:text-left">
        <div
          className="mx-auto sm:mx-0 flex size-12 items-center justify-center rounded-xl"
          style={{
            backgroundColor: 'var(--brand-soft)',
            color: 'var(--brand-ink)',
          }}
        >
          <KeyRound className="size-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-on-surface">
          {title}
        </h1>
      </div>

      <form
        ref={formRef}
        onSubmit={handleFormSubmit}
        method="POST"
        className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs"
      >
        <div className="space-y-2">
          <label
            htmlFor={inputId}
            className="block text-sm font-semibold text-on-surface"
          >
            {tr('6-digit verification code')}
          </label>
          {/* Format hint visually ABOVE input so iOS/Android autofill bars never cover it */}
          <p id={hintId} className="text-xs sm:text-sm text-on-surface-variant">
            {tr('Sent by {channelLabel}', { channelLabel })}
            {maskedTarget && (
              <>
                {': '}
                <strong className="font-mono text-on-surface">{maskedTarget}</strong>
              </>
            )}
          </p>
          <input
            id={inputId}
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            aria-describedby={hintId}
            aria-invalid={errorMsg ? 'true' : 'false'}
            value={otp}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
              setOtp(digits);
            }}
            placeholder="000000"
            className="w-full min-h-14 rounded-xl border border-input bg-surface-container-lowest px-4 text-center font-mono text-xl font-bold tracking-[0.35em] text-on-surface outline-none transition-shadow focus:ring-2"
            style={
              { '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties
            }
          />
        </div>

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        {(onResend || onBack) && (
          <div className="flex items-center justify-between gap-2 pt-1">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                {tr('Back')}
              </button>
            ) : (
              <span />
            )}

            {onResend && (
              <button
                type="button"
                disabled={resending || cooldownSeconds > 0}
                onClick={handleResendClick}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                style={{ color: 'var(--brand-ink, var(--primary))' }}
              >
                {resending ? (
                  <Loader2
                    className="size-3.5 motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                )}
                <span>
                  {cooldownSeconds > 0
                    ? tr('Resend in {cooldownSeconds}s', { cooldownSeconds })
                    : tr('Resend code')}
                </span>
              </button>
            )}
          </div>
        )}

        <PortalStickyFooter>
          <Button
            type="submit"
            size="lg"
            block
            loading={loading}
            disabled={loading || otp.length < 6}
            className="min-h-12 text-base font-bold"
            style={{
              backgroundColor: 'var(--brand)',
              color: 'var(--brand-fg)',
            }}
          >
            {submitLabel}
          </Button>
        </PortalStickyFooter>
      </form>
    </motion.div>
  );
};

