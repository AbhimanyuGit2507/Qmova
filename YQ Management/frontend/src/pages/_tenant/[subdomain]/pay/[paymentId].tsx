import { tr, useLanguage } from '@/lib/i18n';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { CheckCircle2, Clock, TriangleAlert } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { PaymentStep } from '@/components/booking/PaymentStep';
import { CustomerPortalShell, type PortalTenantMeta } from '@/components/customer/CustomerPortalShell';
import { buttonVariants } from '@/components/ui/button';
import { Button, Card, EmptyState, Notice, Skeleton } from '@/components/ui';
import { DEFAULT_BRAND_COLOR } from '@/lib/brand-theme';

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
  isHeld?: boolean;
  ranOut?: boolean;
  visitStepId?: string | null;
  tenantPaymentAccount?: { connectedAccountId?: string; provider?: string } | null;
  customer?: { name?: string | null } | null;
}

interface PublicTenant extends PortalTenantMeta {
  id: string;
  name?: string;
}

type View = 'loading' | 'pay' | 'done' | 'counter' | 'closed' | 'not-found' | 'unavailable';

/** Pay link: opened from a message, so it must always end in a clear state. */
export default function PublicPaymentPage() {
  useLanguage();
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
        tr('Your payment went through, but we could not update this page. Please do not pay again. Refresh in a moment or show this screen to staff.'),
      );
    } finally {
      setCompleting(false);
    }
  };

  const isBrandingEnabled =
    tenant?.planFeatures?.customBranding !== false &&
    tenant?.branding?.enabled !== false;
  const primaryColor =
    isBrandingEnabled && tenant?.branding?.primaryColor
      ? tenant.branding.primaryColor
      : DEFAULT_BRAND_COLOR;

  return (
    <CustomerPortalShell
      tenant={tenant}
      title={tr('Checkout | {name}', { name: tenant?.name || tr('Secure Checkout') })}
      subtitle={tr('Payment')}
      mode="compact"
      maxWidth="sm"
    >
      <div className="w-full max-w-lg mx-auto">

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
              title={tr("This payment link isn't valid")}
              description={tr('It may have expired or been replaced. Ask the business to send you a new one.')}
            />
          </Card>
        )}

        {view === 'closed' && (
          <Card>
            {payment?.ranOut ? (
              <EmptyState
                icon={<Clock />}
                title={tr('This booking ran out')}
                description={tr('It was not paid in time, so the place was given up. You have not been charged.')}
                action={
                  <Link href="/booking" className={buttonVariants({ size: 'lg' })}>
                    {tr('Book again')}
                  </Link>
                }
              />
            ) : (
              <EmptyState
                icon={<TriangleAlert />}
                title={tr('This payment is no longer open')}
                description={tr('It was cancelled or replaced. If you still need to pay, ask the business to send you a new link.')}
              />
            )}
          </Card>
        )}

        {view === 'unavailable' && (
          <Card>
            <EmptyState
              icon={<TriangleAlert />}
              title={tr("We couldn't load this payment")}
              description={tr('Check your connection and try again. You have not been charged.')}
              action={<Button onClick={() => router.reload()}>{tr('Try again')}</Button>}
            />
          </Card>
        )}

        {view === 'counter' && (
          <Card>
            <EmptyState
              icon={<Clock />}
              title={tr('Pay at the counter')}
              description={tr('Please settle this payment with staff at the counter. They will confirm it for you.')}
            />
          </Card>
        )}

        {view === 'done' && payment && (
          <Card className="p-8 text-center">
            <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="size-9" />
            </div>
            <h2 className="text-headline-md font-bold">{tr('Payment received')}</h2>
            <p className="mt-1 text-body-lg text-on-surface-variant">{tr('Thank you. Your payment is complete.')}</p>
            <p className="mt-6 inline-flex items-center gap-2 rounded-xl bg-surface-container px-4 py-2.5 text-body-sm">
              <span className="text-on-surface-variant">{tr('Receipt')}</span>
              <span className="font-mono font-semibold">{payment.id.slice(0, 8).toUpperCase()}</span>
            </p>
            <p className="mt-5 text-body-sm text-on-surface-variant">
              {tr('You can close this page or hand the device back to the receptionist.')}
            </p>
          </Card>
        )}

        {view === 'pay' && payment && (
          <div className="flex flex-col gap-5">
            {payment.isHeld && (
              <Notice tone="info" icon={<Clock />}>
                {tr('Please pay within 15 minutes. After that your place may go to someone else.')}
              </Notice>
            )}

            {completeError && (
              <Notice tone="warning" title={tr('Almost done')}>
                {completeError}
              </Notice>
            )}

            <div aria-busy={completing}>
              <PaymentStep
                // The payment itself says which business it belongs to, so
                // checkout never waits on the optional branding request.
                tenantId={payment.tenantId}
                amount={payment.amount}
                currency={payment.currency}
                description={payment.description}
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

      </div>
    </CustomerPortalShell>
  );
}
