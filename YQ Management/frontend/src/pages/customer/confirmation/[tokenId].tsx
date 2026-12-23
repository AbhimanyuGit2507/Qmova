import { tr, useLanguage } from '@/lib/i18n';
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { Spinner } from '@/components/ui';
import { CustomerPortalShell } from '@/components/customer/CustomerPortalShell';

/**
 * Legacy confirmation route consolidated into the canonical live pass tracker
 * (`/customer/status/[id]`) so every notification, SMS, and QR link lands on one view.
 */
export default function ConfirmationRedirectPage() {
  useLanguage();
  const router = useRouter();
  const tokenId = typeof router.query.tokenId === 'string' ? router.query.tokenId : null;

  useEffect(() => {
    if (!router.isReady || !tokenId) return;
    router.replace(`/customer/status/${encodeURIComponent(tokenId)}?confirmed=1`);
  }, [router, tokenId]);

  return (
    <CustomerPortalShell title={tr('Loading...')} mode="minimal" maxWidth="sm">
      <div className="flex flex-col items-center justify-center gap-3 text-center" role="status" aria-live="polite">
        <Spinner />
        <p className="text-sm text-on-surface-variant">{tr('Loading...')}</p>
      </div>
    </CustomerPortalShell>
  );
}
