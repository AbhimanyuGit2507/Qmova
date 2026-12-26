import { tr } from '@/lib/i18n';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { AlertCircle, ArrowLeft, Loader2, Lock, RefreshCw } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { Button, Card, Notice, Skeleton } from '@/components/ui';
import { buildBrandTheme, DEFAULT_BRAND_COLOR } from '@/lib/brand-theme';
import { formatMinorCurrency, getMinStripeCents } from '@/lib/currency';

interface PaymentStepProps {
  tenantId: string;
  amount: number;
  currency: string;
  /** What is being paid for, in the customer's words. */
  description?: string | null;
  stripeAccountId?: string;
  onSuccess: (paymentId: string) => void;
  onBack?: () => void;
  /** Only given where the business lets this customer pay at the desk. */
  onPayAtCounter?: () => Promise<void> | void;
  onRedirectStart?: () => void;
  primaryColor: string;
  isDark?: boolean;
  visitId?: string;
  visitStepId?: string;
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
}

interface Intent {
  provider?: string;
  paymentId: string;
  /** What the server will charge, which wins over what the page expected. */
  amount?: number;
  currency?: string;
  clientSecret?: string;
  accessCode?: string;
  authorizationUrl?: string;
  reference?: string;
}

interface PaystackTransaction {
  reference?: string;
  trxref?: string;
}

interface PaystackPopup {
  resumeTransaction: (
    accessCode: string,
    callbacks: {
      onSuccess: (transaction: PaystackTransaction) => void;
      onCancel: () => void;
      onError: (err: unknown) => void;
    },
  ) => void;
}

interface PaystackWindow extends Window {
  PaystackPop?: (new () => PaystackPopup) | PaystackPopup;
}

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

const paidButNotShown = () =>
  tr('Your payment went through, but we could not update this page. Please do not pay again. Refresh in a moment or show this screen to staff.');

/** Customers should never see developer wording from the server. */
function friendlyPaymentError(message: string): string {
  const m = message.toLowerCase();
  if (/already paid/.test(m)) return tr('This visit is already paid. There is nothing left to pay.');
  if (/cancelled/.test(m)) return tr('This booking was cancelled, so it cannot be paid.');
  if (/not (fully )?onboarded|not enabled|not available|not configured/.test(m)) {
    return tr('This business cannot take online payments right now. Please contact them.');
  }
  if (/offline|network|timed out|failed to fetch/.test(m)) {
    return tr('We could not reach the payment service. Check your connection and try again.');
  }
  return tr('We could not start the payment. You have not been charged.');
}

/** The amount, the way to pay it and the way out: the same for every provider. */
function PayCard({
  amount,
  currency,
  description,
  children,
  error,
  busy,
  onBack,
  onPayAtCounter,
}: {
  amount: number;
  currency: string;
  description?: string | null;
  children: React.ReactNode;
  error?: string | null;
  busy?: boolean;
  onBack?: () => void;
  onPayAtCounter?: () => Promise<void> | void;
}) {
  const [atCounter, setAtCounter] = useState(false);
  const [counterError, setCounterError] = useState<string | null>(null);

  const payAtCounter = async () => {
    setAtCounter(true);
    setCounterError(null);
    try {
      await onPayAtCounter?.();
    } catch (err: unknown) {
      setCounterError(errorText(err, tr('Something went wrong.')));
    } finally {
      setAtCounter(false);
    }
  };

  const problem = error || counterError;
  return (
    <Card className="mx-auto flex w-full max-w-lg flex-col gap-5 p-5 sm:p-6">
      <div>
        <p className="text-sm font-medium text-on-surface-variant">{description || tr('To pay')}</p>
        <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums text-on-surface">
          {formatMinorCurrency(amount, currency)}
        </p>
      </div>
      {problem && (
        <Notice tone="danger" icon={<AlertCircle />}>
          {problem}
        </Notice>
      )}
      {children}
      {(onBack || onPayAtCounter) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          {onBack && (
            <Button type="button" variant="ghost" size="lg" disabled={busy || atCounter} onClick={onBack}>
              <ArrowLeft aria-hidden /> {tr('Go Back')}
            </Button>
          )}
          {onPayAtCounter && (
            <Button type="button" variant="ghost" size="lg" loading={atCounter} disabled={busy} onClick={payAtCounter}>
              {tr('Pay at the counter instead')}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function PayButton({
  label,
  color,
  isDark,
  loading,
  disabled,
  type = 'button',
  onClick,
}: {
  label: string;
  color: string;
  isDark?: boolean;
  loading?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  onClick?: () => void;
}) {
  const brand = buildBrandTheme(color || DEFAULT_BRAND_COLOR, isDark);
  return (
    <Button
      type={type}
      size="lg"
      block
      loading={loading}
      disabled={disabled}
      onClick={onClick}
      className="min-h-12 text-base"
      style={{ backgroundColor: brand.brandSolid, color: brand.brandFg }}
    >
      <Lock aria-hidden />
      {label}
    </Button>
  );
}

/** Who handles the card, and who to ask for the money back. */
function SmallPrint({ provider }: { provider: string }) {
  return (
    <p className="text-sm text-on-surface-variant">
      {tr('Your card details go straight to {provider}. The business never sees them.', { provider })}{' '}
      {tr('The business decides about refunds: contact them if you need to cancel or change something.')}
    </p>
  );
}

const PaystackForm = ({
  intent,
  color,
  isDark,
  onSuccess,
  onRedirectStart,
  ...card
}: {
  intent: Intent;
  color: string;
  isDark?: boolean;
  onSuccess: (paymentId: string) => void;
  onRedirectStart?: () => void;
  amount: number;
  currency: string;
  description?: string | null;
  onBack?: () => void;
  onPayAtCounter?: () => Promise<void> | void;
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (document.getElementById('paystack-inline-v2-script')) return;
    const script = document.createElement('script');
    script.id = 'paystack-inline-v2-script';
    script.src = 'https://js.paystack.co/v2/inline.js';
    script.async = true;
    document.body.appendChild(script);
  }, []);

  const openHostedPage = () => {
    if (!intent.authorizationUrl) {
      setError(tr('Payment could not be started. Please try again.'));
      setBusy(false);
      return;
    }
    onRedirectStart?.();
    window.location.href = intent.authorizationUrl;
  };

  const confirm = async (transaction?: PaystackTransaction) => {
    try {
      const res = (await fetchApi('/tenant-payments/public/paystack/verify', {
        method: 'POST',
        body: JSON.stringify({ reference: transaction?.reference || transaction?.trxref || intent.reference }),
      })) as { status?: string } | null;
      if (res?.status === 'REFUNDED') {
        setError(tr('Your payment arrived after this time was given away. Your money is being refunded. Please book another time.'));
        setBusy(false);
        return;
      }
      onSuccess(intent.paymentId);
    } catch (err: unknown) {
      console.error('Paystack verification error:', err);
      setError(paidButNotShown());
      setBusy(false);
    }
  };

  const pay = () => {
    setError(null);
    setBusy(true);
    const Pop = (window as PaystackWindow).PaystackPop;
    // Without the popup script (blocked, offline) their own page does the same.
    if (!Pop || !intent.accessCode) return openHostedPage();
    try {
      const popup = typeof Pop === 'function' ? new Pop() : Pop;
      popup.resumeTransaction(intent.accessCode, {
        onSuccess: (t) => void confirm(t),
        onCancel: () => setBusy(false),
        onError: openHostedPage,
      });
    } catch {
      openHostedPage();
    }
  };

  return (
    <PayCard {...card} error={error} busy={busy}>
      <PayButton
        label={tr('Pay {amount}', { amount: formatMinorCurrency(card.amount, card.currency) })}
        color={color}
        isDark={isDark}
        loading={busy}
        onClick={pay}
      />
      {intent.authorizationUrl && (
        <button
          type="button"
          onClick={openHostedPage}
          className="min-h-11 self-center px-3 text-sm font-medium text-on-surface-variant underline underline-offset-2 hover:text-on-surface"
        >
          {tr('Nothing opened? Open the payment page')}
        </button>
      )}
      <SmallPrint provider="Paystack" />
    </PayCard>
  );
};

const StripeForm = ({
  paymentId,
  color,
  isDark,
  onSuccess,
  onRedirectStart,
  customerEmail,
  customerName,
  customerPhone,
  ...card
}: {
  paymentId: string;
  color: string;
  isDark?: boolean;
  onSuccess: (paymentId: string) => void;
  onRedirectStart?: () => void;
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
  amount: number;
  currency: string;
  description?: string | null;
  onBack?: () => void;
  onPayAtCounter?: () => Promise<void> | void;
}) => {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);

  // Stripe sometimes shows its fields without saying that it is ready.
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 3500);
    return () => clearTimeout(timer);
  }, []);

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setError(null);
    setBusy(true);

    const { error: fieldError } = await elements.submit();
    if (fieldError) {
      setError(fieldError.message || tr('Please check your card details and try again.'));
      setBusy(false);
      return;
    }
    onRedirectStart?.();
    const { error: payError } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: window.location.href },
      redirect: 'if_required',
    });
    if (payError) {
      setError(payError.message || tr('The payment did not go through. Please check your card details and try again.'));
      setBusy(false);
      return;
    }
    try {
      await fetchApi(`/tenant-payments/public/payment/${paymentId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ method: 'CARD' }),
      });
      onSuccess(paymentId);
    } catch {
      setError(paidButNotShown());
      setBusy(false);
    }
  };

  return (
    <form onSubmit={pay}>
      <PayCard
        {...card}
        busy={busy}
        error={
          broken
            ? tr('We could not reach the payment service. Check your connection and try again.')
            : error
        }
      >
        <div className="relative min-h-40" aria-busy={!ready}>
          {!ready && !broken && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-3 bg-card">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          )}
          <PaymentElement
            onReady={() => setReady(true)}
            onLoadError={(err) => {
              console.error('PaymentElement failed to load:', err);
              setBroken(true);
            }}
            options={{
              layout: { type: 'accordion', defaultCollapsed: false, radios: 'auto', spacedAccordionItems: true },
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
        <PayButton
          type="submit"
          label={tr('Pay {amount}', { amount: formatMinorCurrency(card.amount, card.currency) })}
          color={color}
          isDark={isDark}
          loading={busy}
          disabled={!stripe || !elements || !ready || broken}
        />
        <SmallPrint provider="Stripe" />
      </PayCard>
    </form>
  );
};

function PaymentStepInner(props: PaymentStepProps) {
  const {
    tenantId,
    amount,
    currency,
    description,
    stripeAccountId,
    onSuccess,
    onBack,
    onPayAtCounter,
    onRedirectStart,
    primaryColor,
    isDark,
    visitId,
    visitStepId,
    customerEmail,
    customerName,
    customerPhone,
  } = props;
  const [intent, setIntent] = useState<Intent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const stripePromise = useMemo(() => {
    const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';
    return stripeAccountId && key ? loadStripe(key, { stripeAccount: stripeAccountId }) : null;
  }, [stripeAccountId]);

  const least = stripeAccountId && intent?.provider !== 'paystack' ? getMinStripeCents(currency) : 100;
  const canStart = Boolean(tenantId) && amount >= least;

  const start = useCallback(async () => {
    setError(null);
    setStarting(true);
    try {
      setIntent(
        await fetchApi('/tenant-payments/public/intent', {
          method: 'POST',
          body: JSON.stringify({
            tenantId,
            amount,
            visitId,
            visitStepId,
            customerEmail: customerEmail || undefined,
            customerName: customerName || undefined,
            customerPhone: customerPhone || undefined,
            returnOrigin: window.location.origin,
          }),
        }),
      );
    } catch (err: unknown) {
      console.error('Could not start the payment', err);
      setError(friendlyPaymentError(errorText(err, '')));
    } finally {
      setStarting(false);
    }
  }, [tenantId, amount, visitId, visitStepId, customerEmail, customerName, customerPhone]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (canStart) start();
  }, [canStart, start]);

  const card = {
    amount: intent?.amount ?? amount,
    currency: intent?.currency ?? currency,
    description,
    onBack,
    onPayAtCounter,
  };
  const form = { ...card, color: primaryColor, isDark, onSuccess, onRedirectStart };

  if (amount > 0 && amount < least) {
    return (
      <PayCard {...card}>
        <p className="text-sm text-on-surface">
          {tr('Card payment online starts at {amount}. You can pay when you arrive.', {
            amount: formatMinorCurrency(least, currency),
          })}
        </p>
      </PayCard>
    );
  }
  if (error) {
    return (
      <PayCard {...card} error={error}>
        <Button type="button" variant="secondary" size="lg" block loading={starting} onClick={start}>
          <RefreshCw aria-hidden />
          {tr('Try again')}
        </Button>
      </PayCard>
    );
  }
  if (intent?.provider === 'paystack') return <PaystackForm intent={intent} {...form} />;

  if (!intent?.clientSecret || !stripePromise) {
    return (
      <PayCard {...card}>
        <p className="flex min-h-12 items-center gap-2 text-sm text-on-surface-variant" role="status">
          <Loader2 className="size-5 motion-safe:animate-spin" aria-hidden />
          {tr('Loading...')}
        </p>
      </PayCard>
    );
  }

  const brand = buildBrandTheme(primaryColor || DEFAULT_BRAND_COLOR, isDark);
  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret: intent.clientSecret,
        appearance: {
          theme: isDark ? 'night' : 'stripe',
          variables: {
            colorPrimary: brand.brandSolid,
            colorBackground: isDark ? '#121933' : '#ffffff',
            colorText: isDark ? '#fafafa' : '#0f172a',
            colorDanger: '#dc2626',
            borderRadius: '12px',
            fontFamily: 'Plus Jakarta Sans, system-ui, -apple-system, sans-serif',
            spacingUnit: '4px',
          },
        },
      }}
    >
      <StripeForm
        {...form}
        paymentId={intent.paymentId}
        customerEmail={customerEmail}
        customerName={customerName}
        customerPhone={customerPhone}
      />
    </Elements>
  );
}

/** A provider's own code runs in here: if it breaks, the customer can still go on. */
class PaymentErrorBoundary extends React.Component<
  { fallback: (retry: () => void) => React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error('The payment form crashed:', error);
  }

  render() {
    return this.state.failed
      ? this.props.fallback(() => this.setState({ failed: false }))
      : this.props.children;
  }
}

export function PaymentStep(props: PaymentStepProps) {
  return (
    <PaymentErrorBoundary
      fallback={(retry) => (
        <PayCard {...props} error={friendlyPaymentError('')}>
          <Button type="button" variant="secondary" size="lg" block onClick={retry}>
            <RefreshCw aria-hidden />
            {tr('Try again')}
          </Button>
        </PayCard>
      )}
    >
      <PaymentStepInner {...props} />
    </PaymentErrorBoundary>
  );
}
