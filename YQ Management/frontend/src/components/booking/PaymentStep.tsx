import { tr } from '@/lib/i18n';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { fetchApi } from '../../lib/api';
import {
  Loader2,
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { buildBrandTheme, DEFAULT_BRAND_COLOR } from '@/lib/brand-theme';
import { formatMinorCurrency, getMinStripeCents } from '@/lib/currency';

interface PaymentStepProps {
  tenantId: string;
  amount: number;
  currency: string;
  stripeAccountId?: string;
  onSuccess: (paymentId: string) => void;
  onBack?: () => void;
  primaryColor: string;
  visitId?: string;
  visitAccessToken?: string;
  visitStepId?: string;
  onSkip?: () => void;
  onRedirectStart?: () => void;
  isDark?: boolean;
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
}

interface PaystackInitData {
  provider?: string;
  paymentId: string;
  accessCode?: string;
  authorizationUrl?: string;
  reference?: string;
  clientSecret?: string;
}

interface PaystackTransaction {
  reference?: string;
  trxref?: string;
}

interface PaystackPopupInstance {
  resumeTransaction: (
    accessCode: string,
    callbacks: {
      onSuccess: (transaction: PaystackTransaction) => void;
      onCancel: () => void;
      onError: (err: unknown) => void;
    },
  ) => void;
}

type PaystackConstructor =
  | (new () => PaystackPopupInstance)
  | PaystackPopupInstance;

interface PaystackWindow extends Window {
  PaystackPop?: PaystackConstructor;
}

function getErrMsg(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

const PaystackCheckoutForm = ({
  paystackData,
  onSuccess,
  onBack,
  onSkip,
  onRedirectStart,
  primaryColor,
  amount,
  currency,
  isDark,
}: {
  paystackData: PaystackInitData;
  onSuccess: (paymentId: string) => void;
  onBack?: () => void;
  onSkip?: () => void;
  onRedirectStart?: () => void;
  primaryColor?: string;
  amount: number;
  currency: string;
  customerEmail?: string;
  customerName?: string;
  isDark?: boolean;
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Check if script is already present
    const existing = document.getElementById('paystack-inline-v2-script');
    if (existing && (window as PaystackWindow).PaystackPop) return;

    const script = document.createElement('script');
    script.id = 'paystack-inline-v2-script';
    script.src = 'https://js.paystack.co/v2/inline.js';
    script.async = true;
    document.body.appendChild(script);
  }, []);

  const formattedAmount = formatMinorCurrency(amount, currency);

  const handlePay = (forceRedirect?: boolean) => {
    setError(null);
    setIsProcessing(true);

    if (forceRedirect === true && paystackData?.authorizationUrl) {
      onRedirectStart?.();
      window.location.href = paystackData.authorizationUrl;
      return;
    }

    try {
      const PaystackPop = (window as PaystackWindow).PaystackPop;

      // 10/10 Modern Paystack Inline V2 Transaction Resumption
      // Backend already initialized the transaction and generated accessCode.
      // resumeTransaction(accessCode) opens the popup directly without re-initializing
      // or attempting to duplicate references on Paystack.
      if (typeof PaystackPop !== 'undefined' && paystackData?.accessCode) {
        const popup = typeof PaystackPop === 'function' ? new PaystackPop() : PaystackPop;

        if (popup && typeof popup.resumeTransaction === 'function') {
          popup.resumeTransaction(paystackData.accessCode, {
            onSuccess: (transaction: PaystackTransaction) => {
              setIsProcessing(true);
              const referenceToVerify =
                transaction?.reference ||
                transaction?.trxref ||
                paystackData.reference;

              fetchApi('/tenant-payments/public/paystack/verify', {
                method: 'POST',
                body: JSON.stringify({ reference: referenceToVerify }),
              })
                .then((res: unknown) => {
                  if ((res as { status?: string } | null)?.status === 'REFUNDED') {
                    setError(tr('Your payment arrived after this time was given away. Your money is being refunded. Please book another time.'));
                    setIsProcessing(false);
                    return;
                  }
                  onSuccess(paystackData.paymentId);
                })
                .catch((err: unknown) => {
                  console.error('Paystack verification error:', err);
                  setError(getErrMsg(err, tr('Your payment went through, but we could not update this page. Please do not pay again. Refresh in a moment or show this screen to staff.')));
                  setIsProcessing(false);
                });
            },
            onCancel: () => {
              setIsProcessing(false);
            },
            onError: (err: unknown) => {
              console.warn('Paystack inline checkout error, redirecting to hosted checkout:', err);
              if (paystackData.authorizationUrl) {
                onRedirectStart?.();
                window.location.href = paystackData.authorizationUrl;
              } else {
                setError(getErrMsg(err, tr('Payment could not be started. Please try again.')));
                setIsProcessing(false);
              }
            },
          });
          return;
        }
      }

      // Resilient fallback: If popup is not available or blocked, open hosted checkout directly
      if (paystackData?.authorizationUrl) {
        onRedirectStart?.();
        window.location.href = paystackData.authorizationUrl;
        return;
      }

      setError(tr('Payment could not be started. Please try again.'));
      setIsProcessing(false);
    } catch (popupErr: unknown) {
      console.warn('Paystack inline checkout exception, redirecting to hosted checkout:', popupErr);
      if (paystackData?.authorizationUrl) {
        onRedirectStart?.();
        window.location.href = paystackData.authorizationUrl;
      } else {
        setError(getErrMsg(popupErr, tr('Payment could not be started. Please try again.')));
        setIsProcessing(false);
      }
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 flex-1 w-full max-w-2xl mx-auto bg-card border border-border rounded-2xl p-4 sm:p-8 shadow-sm">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-soft border border-success/25 text-success text-xs font-bold tracking-wide">
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{tr('Verified Online Clearing')}</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
          {tr('Secure Payment')}
        </h2>
        <p className="text-xs sm:text-sm text-on-surface-variant">
          {tr('Card, bank transfer & wallet checkout')}
        </p>
      </div>

      <div className="relative overflow-hidden rounded-xl bg-surface-container-low border border-border p-4 sm:p-5 flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-success">
              {tr('Total Amount Due')}
            </span>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-success-soft text-success border border-success/25">
              {tr('Instant Confirm')}
            </span>
          </div>
          <p className="text-xs text-on-surface-variant flex items-center gap-1.5 font-medium">
            <CreditCard className="w-3.5 h-3.5 text-success" aria-hidden="true" />
            {tr('Cards, Instant Bank / EFT & Wallets')}
          </p>
        </div>
        <div className="text-right">
          <div className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight font-mono tabular-nums">
            {formattedAmount}
          </div>
          <span className="text-xs font-medium text-on-surface-variant">
            {tr('Taxes included')}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl border border-border bg-surface-container-low flex flex-col items-center justify-center text-center">
          <span className="text-xs font-bold text-on-surface">{tr('Credit / Debit')}</span>
          <span className="text-xs text-on-surface-variant">Visa & Mastercard</span>
        </div>
        <div className="p-3 rounded-xl border border-border bg-surface-container-low flex flex-col items-center justify-center text-center">
          <span className="text-xs font-bold text-on-surface">{tr('Bank / EFT')}</span>
          <span className="text-xs text-on-surface-variant">{tr('Direct Clearing')}</span>
        </div>
        <div className="p-3 rounded-xl border border-border bg-surface-container-low flex flex-col items-center justify-center text-center">
          <span className="text-xs font-bold text-on-surface">{tr('Mobile Money')}</span>
          <span className="text-xs text-on-surface-variant">{tr('Instant Approval')}</span>
        </div>
        <div className="p-3 rounded-xl border border-border bg-surface-container-low flex flex-col items-center justify-center text-center">
          <span className="text-xs font-bold text-on-surface">Apple Pay</span>
          <span className="text-xs text-on-surface-variant">{tr('Touch / Face ID')}</span>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-danger-soft border border-danger/25 rounded-xl text-xs text-danger flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        onClick={() => handlePay(false)}
        disabled={isProcessing}
        className="w-full min-h-12 py-3.5 rounded-xl font-bold shadow-xs transition-opacity hover:opacity-90 flex items-center justify-center gap-2 text-base cursor-pointer disabled:opacity-60"
        style={(() => {
          const t = buildBrandTheme(primaryColor || DEFAULT_BRAND_COLOR, isDark);
          return { backgroundColor: t.brandSolid, color: t.brandFg };
        })()}
      >
        {isProcessing ? (
          <>
            <Loader2 className="w-5 h-5 motion-safe:animate-spin" aria-hidden="true" />
            <span>{tr('Processing...')}</span>
          </>
        ) : (
          <>
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>{tr('Pay {formattedAmount} Online', { formattedAmount })}</span>
          </>
        )}
      </button>

      {paystackData.authorizationUrl && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => handlePay(true)}
            className="min-h-11 px-3 text-xs text-on-surface-variant hover:text-on-surface font-medium underline underline-offset-2 transition-colors cursor-pointer"
          >
            {tr('Popup blocked? Open hosted checkout →')}
          </button>
        </div>
      )}

      {/* Cancellations & refunds notice */}
      <div className="p-4 rounded-xl border border-warning/25 bg-warning-soft/60 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs text-on-surface leading-relaxed">
          <p className="font-bold mb-0.5">{tr('Cancellations & refunds')}</p>
          <p className="text-on-surface-variant">
            {tr('Refund requests are reviewed case by case. If you need to cancel or change your booking, contact the business using the support details in your booking confirmation.')}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center justify-center pt-1 gap-1 text-xs text-on-surface-variant">
        <div className="flex items-center gap-1.5 font-semibold">
          <span>{tr('Secured by')}</span>
          <span className="font-bold text-on-surface">Paystack</span>
          <span className="text-xs font-normal">(A Stripe Company)</span>
        </div>
        <span className="text-xs">{tr('PCI-DSS Level 1 Certified')}</span>
      </div>

      <div className="flex items-center justify-between pt-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-11 px-3 text-xs font-semibold text-on-surface-variant hover:text-on-surface flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />{' '}{tr('Go Back')}
          </button>
        )}
        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            className="min-h-11 px-3 text-xs font-semibold text-on-surface-variant hover:text-on-surface ml-auto cursor-pointer"
          >
            {`${tr('Pay at Counter Instead')} →`}
          </button>
        )}
      </div>
    </div>
  );
};

const CheckoutForm = ({
  onSuccess,
  onBack,
  onSkip,
  onRedirectStart,
  primaryColor,
  paymentId,
  amount,
  currency,
  isDark,
  customerEmail,
  customerName,
  customerPhone,
}: {
  onSuccess: (paymentId: string) => void;
  onBack?: () => void;
  onSkip?: () => void;
  onRedirectStart?: () => void;
  primaryColor: string;
  paymentId: string;
  amount: number;
  currency: string;
  isDark?: boolean;
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
}) => {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [isElementReady, setIsElementReady] = useState(false);
  const [elementLoadError, setElementLoadError] = useState<string | null>(null);

  // Safety fallback: if Stripe loads but onReady event is delayed or suppressed, reveal inputs after 3.5s
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsElementReady(true);
    }, 3500);
    return () => clearTimeout(timer);
  }, []);

  const formattedAmount = formatMinorCurrency(amount, currency);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setError(null);
    setProcessing(true);

    const { error: submitError } = await elements.submit();
    if (submitError) {
      setError(submitError.message || tr('Please check your card details and try again.'));
      setProcessing(false);
      return;
    }

    onRedirectStart?.();
    const { error: confirmError } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: window.location.href,
      },
      redirect: 'if_required',
    });

    if (confirmError) {
      setError(confirmError.message || tr('Payment failed. Please verify your card details or pay at the counter.'));
      setProcessing(false);
    } else {
      try {
        await fetchApi(`/tenant-payments/public/payment/${paymentId}/complete`, {
          method: 'POST',
          body: JSON.stringify({ method: 'CARD' }),
        });
        onSuccess(paymentId);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : tr('Your payment went through, but we could not update this page. Please do not pay again. Refresh in a moment or show this screen to staff.');
        setError(msg);
        setProcessing(false);
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 sm:space-y-6 flex-1 w-full max-w-2xl mx-auto bg-card border border-border rounded-2xl p-4 sm:p-8 shadow-sm"
    >
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-soft border border-success/25 text-success text-xs font-bold tracking-wide">
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{tr('256-Bit SSL Encrypted Checkout')}</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
          {tr('Secure Payment')}
        </h2>
        <p className="text-xs sm:text-sm text-on-surface-variant">
          {tr('Enter your payment details to instantly confirm your booking')}
        </p>
      </div>

      {/* Amount Due Card */}
      <div className="relative overflow-hidden rounded-xl bg-surface-container-low border border-border p-4 sm:p-5 flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              {tr('Total Amount Due')}
            </span>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-success-soft text-success border border-success/25">
              {tr('Instant Confirm')}
            </span>
          </div>
          <p className="text-xs text-on-surface-variant flex items-center gap-1.5 font-medium">
            <CreditCard className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
            {tr('Credit / Debit / Digital Wallets')}
          </p>
        </div>
        <div className="text-right">
          <div className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight font-mono tabular-nums">
            {formattedAmount}
          </div>
          <span className="text-xs font-medium text-on-surface-variant">
            {tr('Taxes included')}
          </span>
        </div>
      </div>

      {/* Payment Element Container with Skeleton Overlay */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label
            htmlFor="stripe-payment-element"
            className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
          >
            {tr('Card or Payment Method')}
          </label>
          <div className="flex items-center gap-1 text-xs text-on-surface-variant font-medium">
            <Lock className="w-3 h-3 text-success" aria-hidden="true" />
            <span>{tr('End-to-End Encrypted')}</span>
          </div>
        </div>

        <div id="stripe-payment-element" className="relative min-h-[160px]">
          {!isElementReady && !elementLoadError && (
            <div className="absolute inset-0 z-10 bg-card space-y-3 py-1 pointer-events-none">
              <div className="h-11 bg-surface-container rounded-xl w-full flex items-center justify-center text-xs font-medium text-on-surface-variant gap-2 animate-pulse">
                <Loader2 className="w-4 h-4 motion-safe:animate-spin text-primary" aria-hidden="true" />
                {tr('Loading...')}
              </div>
              <div className="h-12 bg-surface-container rounded-xl w-full animate-pulse" />
              <div className="grid grid-cols-2 gap-3 animate-pulse">
                <div className="h-12 bg-surface-container rounded-xl" />
                <div className="h-12 bg-surface-container rounded-xl" />
              </div>
            </div>
          )}

          {elementLoadError && (
            <div role="alert" className="p-4 rounded-xl bg-warning-soft border border-warning/25 text-on-surface text-xs space-y-2 mb-3">
              <p className="font-semibold flex items-center gap-1.5 text-warning">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                {elementLoadError}
              </p>
              <p className="text-xs text-on-surface-variant">
                {tr('You can confirm your booking right now and pay in person at the counter.')}
              </p>
            </div>
          )}

          <div className={!isElementReady ? 'opacity-0' : 'opacity-100 transition-opacity duration-300'}>
            <PaymentElement
              onReady={() => setIsElementReady(true)}
              onLoadError={(err) => {
                console.error('PaymentElement failed to load:', err);
                setElementLoadError(tr('We could not reach the payment service. Check your connection and try again.'));
              }}
              options={{
                layout: {
                  type: 'accordion',
                  defaultCollapsed: false,
                  radios: 'auto',
                  spacedAccordionItems: true,
                },
                wallets: {
                  applePay: 'auto',
                  googlePay: 'auto',
                },
                defaultValues: {
                  billingDetails: {
                    email: customerEmail || undefined,
                    name: customerName || undefined,
                    phone: customerPhone || undefined,
                  },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Cancellations & refunds notice (policy: case by case via support) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-500/5 via-primary/5 to-transparent border border-amber-500/20 dark:border-amber-500/15 flex items-start gap-3.5 shadow-xs">
        <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/20">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1 min-w-0">
          <h4 className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
            {tr('Cancellations & refunds')}
          </h4>
          <p className="text-xs sm:text-xs text-gray-600 dark:text-zinc-400 leading-relaxed">
            {tr('Refund requests are reviewed case by case. If you need to cancel or change your booking, contact the business using the support details in your booking confirmation.')}
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-danger-soft border border-danger/25 text-danger text-xs font-medium flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Buttons */}
      <div className="space-y-3 pt-2">
        <div className="flex gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              disabled={processing}
              className="min-h-12 px-5 py-3.5 rounded-xl font-bold text-on-surface bg-surface-container hover:bg-surface-container-high transition-colors text-sm cursor-pointer disabled:opacity-50"
            >
              {tr('Back')}
            </button>
          )}
          <button
            type="submit"
            disabled={!stripe || !elements || !isElementReady || processing}
            className="flex-1 min-h-12 py-3.5 rounded-xl font-bold shadow-xs transition-opacity hover:opacity-90 flex justify-center items-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            style={(() => {
              const t = buildBrandTheme(primaryColor || DEFAULT_BRAND_COLOR, isDark);
              return { backgroundColor: t.brandSolid, color: t.brandFg };
            })()}
          >
            {processing ? (
              <>
                <Loader2 className="w-5 h-5 motion-safe:animate-spin" aria-hidden="true" />
                <span>{tr('Processing...')}</span>
              </>
            ) : !isElementReady ? (
              <>
                <Loader2 className="w-5 h-5 motion-safe:animate-spin" aria-hidden="true" />
                <span>{tr('Loading...')}</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>{tr('Pay Now • {formattedAmount}', { formattedAmount })}</span>
              </>
            )}
          </button>
        </div>

        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            disabled={processing}
            className="w-full min-h-11 py-3 rounded-xl font-semibold text-xs sm:text-sm text-on-surface-variant hover:text-on-surface bg-transparent hover:bg-surface-container transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {tr('Pay at Counter Instead')}
          </button>
        )}
      </div>

      {/* Deepstash-Style "Powered by stripe" and Verified Payment Network Badges */}
      <div className="pt-2 text-center space-y-2.5">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-gray-200 dark:border-zinc-800 bg-gray-50/80 dark:bg-zinc-800/60 text-xs font-semibold text-gray-700 dark:text-zinc-300">
          <span className="text-xs text-gray-400 font-medium">{tr('Powered by')}</span>
          <span className="font-extrabold tracking-tight text-[#635BFF]">stripe</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="px-2 py-0.5 rounded-md text-xs font-bold tracking-wider bg-gray-100 dark:bg-zinc-800 text-gray-800 dark:text-zinc-200 border border-gray-200 dark:border-zinc-700">
            Apple Pay
          </span>
          <span className="px-2 py-0.5 rounded-md text-xs font-bold tracking-wider bg-gray-100 dark:bg-zinc-800 text-gray-800 dark:text-zinc-200 border border-gray-200 dark:border-zinc-700">
            G Pay
          </span>
          <span className="px-2 py-0.5 rounded-md text-xs font-extrabold italic bg-blue-600 text-white shadow-xs">
            VISA
          </span>
          <span className="px-2 py-0.5 rounded-md text-xs font-extrabold bg-red-600 text-white shadow-xs">
            MC
          </span>
          <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-orange-500 text-white shadow-xs">
            DISCOVER
          </span>
          <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-cyan-700 text-white shadow-xs">
            AMEX
          </span>
        </div>
      </div>

      {/* Trust & Compliance Footer */}
      <div className="pt-4 border-t border-gray-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-gray-500 dark:text-zinc-400">
        <div className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{tr('Processed by a PCI-DSS Level 1 provider')}</span>
        </div>
        <div className="flex items-center gap-2">
          <span>{tr('256-Bit Encrypted')}</span>
          <span className="text-gray-300 dark:text-zinc-700">•</span>
          <span>{tr('Refunds case by case')}</span>
        </div>
      </div>
    </form>
  );
};

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackAmount: number;
  currency: string;
  primaryColor: string;
  isDark?: boolean;
  onPayAtCounter: () => void;
  onBack?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class PaymentErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('PaymentErrorBoundary caught an unhandled error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      const formatted = formatMinorCurrency(this.props.fallbackAmount, this.props.currency);
      const t = buildBrandTheme(this.props.primaryColor || DEFAULT_BRAND_COLOR, this.props.isDark);
      return (
        <div className="w-full max-w-2xl mx-auto bg-card border border-border rounded-2xl p-6 sm:p-8 text-center space-y-6 shadow-sm">
          <div className="w-16 h-16 bg-warning-soft text-warning rounded-2xl flex items-center justify-center mx-auto">
            <CreditCard className="w-8 h-8" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-on-surface">
              {tr('Pay at Counter')}
            </h2>
            <p className="text-sm text-on-surface-variant leading-relaxed max-w-sm mx-auto">
              {tr('Our card checkout processor is currently experiencing a brief technical delay. You can confirm your reservation now and settle your balance in person upon arrival.')}
            </p>
            <div className="p-4 rounded-xl bg-surface-container-low border border-border mt-4 text-left flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-on-surface-variant font-semibold">{tr('Total Due Upon Arrival')}</p>
                <p className="text-xs text-on-surface-variant mt-0.5">{tr('Pay at Counter')}</p>
              </div>
              <div className="text-right">
                <span className="text-xl font-bold text-on-surface font-mono tabular-nums">
                  {formatted}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={this.props.onPayAtCounter}
              className="w-full min-h-12 py-3.5 rounded-xl font-bold shadow-xs transition-opacity hover:opacity-90 flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: t.brandSolid, color: t.brandFg }}
            >
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              <span>{tr('Confirm & Pay at Counter Instead')}</span>
            </button>

            {this.props.onBack && (
              <button
                type="button"
                onClick={this.props.onBack}
                className="w-full min-h-11 py-3 rounded-xl font-semibold text-on-surface bg-surface-container hover:bg-surface-container-high transition-colors flex items-center justify-center gap-1.5 text-sm cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />{' '}{tr('Go Back')}
              </button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Customers should never see developer wording from the server. */
function friendlyPaymentError(message: string): string {
  const m = message.toLowerCase();
  if (/not (fully )?onboarded|not enabled|not available|not configured/.test(m)) {
    return tr('This business is not set up for card payments yet. You can pay at the counter instead.');
  }
  if (/offline|network|timed out|failed to fetch/.test(m)) {
    return tr('We could not reach the payment service. Check your connection and try again.');
  }
  return tr('We could not start the card payment. You have not been charged. You can try again or pay at the counter.');
}

function PaymentStepInternal({
  tenantId,
  amount,
  currency,
  stripeAccountId,
  onSuccess,
  onBack,
  onSkip,
  onRedirectStart,
  primaryColor,
  visitId,
  visitAccessToken,
  visitStepId,
  isDark,
  customerEmail,
  customerName,
  customerPhone,
}: PaymentStepProps) {
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [intentError, setIntentError] = useState<string | null>(null);
  const [counterError, setCounterError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [confirmingCounter, setConfirmingCounter] = useState(false);
  const [paystackData, setPaystackData] = useState<PaystackInitData | null>(null);

  const stripePromise = useMemo(() => {
    if (!stripeAccountId) return null;
    const pk = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';
    if (!pk) return null;
    return loadStripe(pk, { stripeAccount: stripeAccountId });
  }, [stripeAccountId]);

  const activeIntentError = intentError;

  const isPaystackPreferred = Boolean(paystackData) || !stripeAccountId;
  const minRequiredCents = isPaystackPreferred ? 100 : getMinStripeCents(currency);
  const isZeroAmount = amount <= 0;
  const isUnderLimit = !isZeroAmount && (amount < minRequiredCents || Boolean(
    activeIntentError && (
      activeIntentError.toLowerCase().includes('below') ||
      activeIntentError.toLowerCase().includes('minimum') ||
      activeIntentError.toLowerCase().includes('threshold') ||
      activeIntentError.toLowerCase().includes('limit')
    )
  ));

  const handlePayAtCounter = async () => {
    setConfirmingCounter(true);
    setCounterError(null);
    try {
      if (visitId && visitAccessToken) {
        await fetchApi('/public-visit/confirm-counter-payment', {
          method: 'POST',
          body: JSON.stringify({ visitIds: [visitId], tokens: [visitAccessToken] })
        });
      }
      if (onSkip) {
        onSkip();
      } else {
        onSuccess('COUNTER_PAY');
      }
    } catch (err: unknown) {
      setCounterError(
        getErrMsg(err, tr('Unable to confirm pay at counter right now. Please try again or ask staff.')),
      );
    } finally {
      setConfirmingCounter(false);
    }
  };

  const getSecret = useCallback(async () => {
    setIntentError(null);
    setIsRetrying(true);
    try {
      const res = await fetchApi('/tenant-payments/public/intent', {
        method: 'POST',
        body: JSON.stringify({
          tenantId,
          amount,
          description: 'Booking Prepayment',
          visitId,
          visitStepId,
          customerEmail: customerEmail || undefined,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
          returnOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
        })
      });
      if (res?.provider === 'paystack') {
        setPaystackData(res);
        setPaymentId(res.paymentId);
      } else {
        setClientSecret(res.clientSecret);
        setPaymentId(res.paymentId);
      }
    } catch (err: unknown) {
      console.error("Failed to create payment intent", err);
      const msg = err instanceof Error ? err.message : tr('Unable to initialize secure payment session.');
      setIntentError(msg);
    } finally {
      setIsRetrying(false);
    }
  }, [tenantId, amount, visitId, visitStepId, customerEmail, customerName, customerPhone]);

  useEffect(() => {
    if (tenantId && amount > 0 && amount >= minRequiredCents) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      getSecret();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, amount, visitId, visitStepId, minRequiredCents, customerEmail, customerName, customerPhone]);

  if (isZeroAmount) {
    return (
      <Card className="mx-auto w-full max-w-2xl space-y-5 p-6 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-success-soft text-success">
          <CheckCircle2 className="size-8" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-on-surface">{tr('No online payment required')}</h2>
        <p className="text-sm text-on-surface-variant">
          {tr('Your balance due right now is {amount}. Confirm below to finish.', { amount: formatMinorCurrency(0, currency) })}
        </p>
        {counterError && (
          <div role="alert" className="p-3 rounded-xl bg-danger-soft border border-danger/25 text-danger text-xs font-medium">
            {counterError}
          </div>
        )}
        <Button
          size="lg"
          block
          loading={confirmingCounter}
          onClick={handlePayAtCounter}
          style={(() => {
            const t = buildBrandTheme(primaryColor || DEFAULT_BRAND_COLOR, isDark);
            return { backgroundColor: t.brandSolid, color: t.brandFg };
          })()}
        >
          {tr('Confirm Booking')}
        </Button>
      </Card>
    );
  }

  // Seamless fallback to Pay at Counter if amount is below minimum processing limit
  if (isUnderLimit) {
    return (
      <div className="w-full max-w-2xl mx-auto bg-card border border-border rounded-2xl p-6 sm:p-8 text-center space-y-6 shadow-sm">
        <div className="w-16 h-16 bg-success-soft text-success rounded-2xl flex items-center justify-center mx-auto">
          <CreditCard className="w-8 h-8" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold text-on-surface">
            {tr('Pay at Counter')}
          </h2>
          <p className="text-sm text-on-surface-variant leading-relaxed max-w-sm mx-auto">
            {tr('Card payment online starts at {amount}. You can pay when you arrive.', {
              amount: formatMinorCurrency(minRequiredCents, currency),
            })}
          </p>
          <div className="p-4 rounded-xl bg-surface-container-low border border-border mt-4 text-left flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-on-surface-variant font-semibold">{tr('Total Due Upon Arrival')}</p>
              <p className="text-xs text-on-surface-variant mt-0.5">{tr('Pay at Counter')}</p>
            </div>
            <div className="text-right">
              <span className="text-xl font-bold text-on-surface font-mono tabular-nums">
                {formatMinorCurrency(amount, currency)}
              </span>
            </div>
          </div>
        </div>

        {counterError && (
          <div role="alert" className="p-3 rounded-xl bg-danger-soft border border-danger/25 text-danger text-xs font-medium">
            {counterError}
          </div>
        )}

        <div className="space-y-3 pt-2">
          <button
            type="button"
            onClick={handlePayAtCounter}
            disabled={confirmingCounter}
            className="w-full min-h-12 py-3.5 rounded-xl font-bold shadow-xs transition-opacity hover:opacity-90 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={(() => {
              const t = buildBrandTheme(primaryColor || DEFAULT_BRAND_COLOR, isDark);
              return { backgroundColor: t.brandSolid, color: t.brandFg };
            })()}
          >
            {confirmingCounter ? (
              <>
                <Loader2 className="w-5 h-5 motion-safe:animate-spin" aria-hidden="true" />
                <span>{tr('Confirming...')}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>{tr('Confirm & Pay at Counter Instead')}</span>
              </>
            )}
          </button>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              disabled={confirmingCounter}
              className="w-full min-h-11 py-3 rounded-xl font-semibold text-on-surface bg-surface-container hover:bg-surface-container-high transition-colors flex items-center justify-center gap-1.5 text-sm cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />{' '}{tr('Go Back')}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (activeIntentError) {
    return (
      <Card className="mx-auto w-full max-w-2xl space-y-5 p-6 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <AlertCircle className="size-8" aria-hidden />
        </div>
        <div role="alert">
          <h2 className="text-xl font-bold text-on-surface">{tr("Card payment isn't available")}</h2>
          <p className="mt-2 rounded-xl border border-border bg-surface-container-low p-3 text-sm text-on-surface-variant">
            {friendlyPaymentError(activeIntentError)}
          </p>
        </div>
        {counterError && (
          <div role="alert" className="p-3 rounded-xl bg-danger-soft border border-danger/25 text-danger text-xs font-medium">
            {counterError}
          </div>
        )}
        <div className="flex flex-col gap-2.5 pt-2">
          <Button
            size="lg"
            block
            loading={confirmingCounter}
            onClick={handlePayAtCounter}
            style={(() => {
              const t = buildBrandTheme(primaryColor || DEFAULT_BRAND_COLOR, isDark);
              return { backgroundColor: t.brandSolid, color: t.brandFg };
            })()}
          >
            <CheckCircle2 aria-hidden />
            {tr('Continue and pay at the counter ({amount})', { amount: formatMinorCurrency(amount, currency) })}
          </Button>

          {!/not (fully )?onboarded|not enabled|not available/i.test(activeIntentError) && (
            <Button variant="secondary" size="lg" block loading={isRetrying} onClick={getSecret}>
              <RefreshCw aria-hidden />
              {tr('Try card payment again')}
            </Button>
          )}
          {onBack && (
            <Button variant="ghost" size="lg" block disabled={confirmingCounter} onClick={onBack}>
              <ArrowLeft aria-hidden />{' '}{tr('Go Back')}
            </Button>
          )}
        </div>
      </Card>
    );
  }

  if (paystackData) {
    return (
      <PaystackCheckoutForm
        paystackData={paystackData}
        onSuccess={onSuccess}
        onBack={onBack}
        onSkip={onSkip}
        onRedirectStart={onRedirectStart}
        primaryColor={primaryColor}
        amount={amount}
        currency={currency}
        customerEmail={customerEmail}
        customerName={customerName}
        isDark={isDark}
      />
    );
  }

  if (!clientSecret || !stripePromise) {
    const t = buildBrandTheme(primaryColor || DEFAULT_BRAND_COLOR, isDark);
    return (
      <div className="flex flex-col items-center justify-center p-12">
        <Loader2 className="w-10 h-10 motion-safe:animate-spin mb-4" style={{ color: t.brandInk }} />
        <p className="text-on-surface-variant font-medium">{tr('Loading...')}</p>
      </div>
    );
  }

  const stripeTheme = buildBrandTheme(primaryColor || DEFAULT_BRAND_COLOR, isDark);

  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret,
        appearance: {
          theme: isDark ? 'night' : 'stripe',
          variables: {
            colorPrimary: stripeTheme.brandSolid,
            colorBackground: isDark ? '#121214' : '#ffffff',
            colorText: isDark ? '#fafafa' : '#0f172a',
            colorDanger: '#dc2626',
            borderRadius: '12px',
            fontFamily: 'Plus Jakarta Sans, system-ui, -apple-system, sans-serif',
            spacingUnit: '4px',
          },
          rules: {
            '.Input': {
              backgroundColor: isDark ? '#09090b' : '#ffffff',
              borderColor: isDark ? '#27272a' : '#e2e8f0',
              borderRadius: '10px',
            },
            '.Input:focus': {
              borderColor: stripeTheme.brandSolid,
            },
            '.AccordionItem': {
              backgroundColor: isDark ? '#121214' : '#ffffff',
              border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
              borderRadius: '12px',
              boxShadow: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
            },
            '.AccordionItem--selected': {
              borderColor: stripeTheme.brandSolid,
              boxShadow: `0 0 0 2px ${stripeTheme.brandSoft}`,
            },
            '.Radio': {
              borderColor: isDark ? '#52525b' : '#cbd5e1',
            },
            '.Tab': {
              backgroundColor: isDark ? '#121214' : '#ffffff',
              borderColor: isDark ? '#27272a' : '#e2e8f0',
            },
            '.Tab--selected': {
              borderColor: stripeTheme.brandSolid,
              backgroundColor: isDark ? '#27272a' : '#f1f5f9',
            },
          },
        },
      }}
    >
      <CheckoutForm
        onSuccess={onSuccess}
        onBack={onBack}
        onSkip={onSkip}
        onRedirectStart={onRedirectStart}
        primaryColor={primaryColor}
        paymentId={paymentId || ''}
        amount={amount}
        currency={currency}
        isDark={isDark}
        customerEmail={customerEmail}
        customerName={customerName}
        customerPhone={customerPhone}
      />
    </Elements>
  );
}

export function PaymentStep(props: PaymentStepProps) {
  const handleFallbackPayAtCounter = async () => {
    try {
      if (props.visitId && props.visitAccessToken) {
        await fetchApi('/public-visit/confirm-counter-payment', {
          method: 'POST',
          body: JSON.stringify({
            visitIds: [props.visitId],
            tokens: [props.visitAccessToken],
          }),
        });
      }
    } catch (e) {
      console.warn('Fallback pay at counter error:', e);
    }
    if (props.onSkip) {
      props.onSkip();
    } else {
      props.onSuccess('COUNTER_PAY');
    }
  };

  return (
    <PaymentErrorBoundary
      fallbackAmount={props.amount}
      currency={props.currency}
      primaryColor={props.primaryColor}
      isDark={props.isDark}
      onPayAtCounter={handleFallbackPayAtCounter}
      onBack={props.onBack}
    >
      <PaymentStepInternal {...props} />
    </PaymentErrorBoundary>
  );
}
