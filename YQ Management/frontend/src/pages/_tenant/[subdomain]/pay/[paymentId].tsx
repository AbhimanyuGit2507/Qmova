import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { CheckCircle2, Clock, Lock, TriangleAlert } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { PaymentStep } from '@/components/booking/PaymentStep';
import { Button, Card, EmptyState, Notice, Skeleton } from '@/components/ui';

interface PublicPayment {
  id: string;
  tenantId: string;
  amount: number;
  currency: string;
  status: string;
  isSettled: boolean;
  isPayable?: boolean;
  description?: string | null;
  visitId?: string | null;
  visitStepId?: string | null;
  tenantPaymentAccount?: { connectedAccountId?: string; provider?: string } | null;
  customer?: { name?: string | null } | null;
}

interface PublicTenant {
  id: string;
  name?: string;
  branding?: { primaryColor?: string; logoUrl?: string };
}

type View = 'loading' | 'pay' | 'done' | 'counter' | 'closed' | 'not-found' | 'unavailable';

const money = (cents: number, currency: string) =>
  new Intl.NumberFormat('en-ZA', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100);

/** Pay link: opened from a message, so it must always end in a clear state. */
export default function PublicPaymentPage() {
  const router = useRouter();
  const { subdomain, paymentId } = router.query;
  const [payment, setPayment] = useState<PublicPayment | null>(null);
  const [tenant, setTenant] = useState<PublicTenant | null>(null);
  const [view, setView] = useState<View>('loading');
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!subdomain || !paymentId) return;
    let cancelled = false;

    // Branding is optional: a failure here must not block payment.
    fetchApi(`/tenant/public/${subdomain}`)
      .then((res) => !cancelled && setTenant(res))
      .catch(() => undefined);

    fetchApi(`/tenant-payments/public/payment/${paymentId}`)
      .then((res: PublicPayment) => {
        if (cancelled) return;
        setPayment(res);
        setView(
          res.isSettled
            ? 'done'
            : res.status === 'PENDING_COUNTER'
              ? 'counter'
              : res.isPayable === false
                ? 'closed'
                : 'pay',
        );
      })
      .catch((err: { status?: number }) => {
        if (cancelled) return;
        setView(err?.status === 404 || err?.status === 400 ? 'not-found' : 'unavailable');
      });

    return () => {
      cancelled = true;
    };
  }, [subdomain, paymentId]);

  // `settledPaymentId` is the provider-verified payment PaymentStep created.
  // The server only closes this link payment if that one is confirmed paid.
  const handleSuccess = async (settledPaymentId: string) => {
    if (settledPaymentId === 'COUNTER_PAY') {
      setView('counter');
      return;
    }
    setCompleting(true);
    setCompleteError(null);
    try {
      await fetchApi(`/tenant-payments/public/payment/${paymentId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ settledByPaymentId: settledPaymentId }),
      });
      setView('done');
    } catch {
      // The card may already be charged, so never show "not found" here.
      setCompleteError(
        'Your payment went through, but we could not update this page. Please do not pay again. Refresh in a moment or show this screen to staff.',
      );
    } finally {
      setCompleting(false);
    }
  };

  const primaryColor = tenant?.branding?.primaryColor || '#1571FF';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4 text-on-surface">
      <Head>
        <title>{`Checkout | ${tenant?.name || 'Secure Checkout'}`}</title>
      </Head>

      <div className="w-full max-w-lg">
        <header className="mb-8 flex flex-col items-center">
          {tenant?.branding?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={tenant.branding.logoUrl} alt={tenant.name ?? ''} className="mb-4 h-16 w-auto" />
          ) : (
            <div className="mb-4 flex size-16 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
              <span className="text-2xl font-black" style={{ color: primaryColor }}>
                {tenant?.name?.charAt(0) || 'Q'}
              </span>
            </div>
          )}
          <h1 className="text-center text-headline-md font-bold">{tenant?.name || 'Checkout'}</h1>
        </header>

        {view === 'loading' && (
          <Card className="flex flex-col gap-4 p-6" aria-busy>
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-12 w-full" />
          </Card>
        )}

        {view === 'not-found' && (
          <Card>
            <EmptyState
              icon={<TriangleAlert />}
              title="This payment link isn't valid"
              description="It may have expired or been replaced. Ask the business to send you a new one."
            />
          </Card>
        )}

        {view === 'closed' && (
          <Card>
            <EmptyState
              icon={<TriangleAlert />}
              title="This payment is no longer open"
              description="It was cancelled or replaced. If you still need to pay, ask the business to send you a new link."
            />
          </Card>
        )}

        {view === 'unavailable' && (
          <Card>
            <EmptyState
              icon={<TriangleAlert />}
              title="We couldn't load this payment"
              description="Check your connection and try again. You have not been charged."
              action={<Button onClick={() => router.reload()}>Try again</Button>}
            />
          </Card>
        )}

        {view === 'counter' && (
          <Card>
            <EmptyState
              icon={<Clock />}
              title="Pay at the counter"
              description="Please settle this payment with staff at the counter. They will confirm it for you."
            />
          </Card>
        )}

        {view === 'done' && payment && (
          <Card className="p-8 text-center">
            <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="size-9" />
            </div>
            <h2 className="text-headline-md font-bold">Payment received</h2>
            <p className="mt-1 text-body-lg text-on-surface-variant">Thank you. Your payment is complete.</p>
            <p className="mt-6 inline-flex items-center gap-2 rounded-xl bg-surface-container px-4 py-2.5 text-body-sm">
              <span className="text-on-surface-variant">Receipt</span>
              <span className="font-mono font-semibold">{payment.id.slice(0, 8).toUpperCase()}</span>
            </p>
            <p className="mt-6 text-body-sm text-on-surface-variant">
              You can close this page or hand the device back to the receptionist.
            </p>
          </Card>
        )}

        {view === 'pay' && payment && (
          <div className="flex flex-col gap-5">
            <Card className="p-6">
              <p className="text-body-sm font-medium text-on-surface-variant">Total due</p>
              <p className="mt-1 text-4xl font-black tracking-tight">{money(payment.amount, payment.currency)}</p>
              {payment.description && (
                <p className="mt-3 rounded-xl border border-border bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
                  {payment.description}
                </p>
              )}
            </Card>

            {completeError && (
              <Notice tone="warning" title="Almost done">
                {completeError}
              </Notice>
            )}

            <div aria-busy={completing}>
              <PaymentStep
                // The payment itself says which business it belongs to, so
                // checkout never waits on the optional branding request.
                tenantId={payment.tenantId}
                amount={payment.amount}
                currency={payment.currency.toLowerCase()}
                stripeAccountId={payment.tenantPaymentAccount?.connectedAccountId}
                onSuccess={handleSuccess}
                primaryColor={primaryColor}
                visitId={payment.visitId ?? undefined}
                visitStepId={payment.visitStepId ?? undefined}
                customerName={payment.customer?.name || undefined}
              />
            </div>
          </div>
        )}

        <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs font-medium text-on-surface-variant">
          <Lock className="size-3.5" aria-hidden />
          {tenant?.name
            ? `Secure encrypted checkout powered by ${tenant.name}`
            : 'Secure encrypted payment processing'}
        </p>
      </div>
    </div>
  );
}
