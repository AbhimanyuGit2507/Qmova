import { useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Spinner } from '@/components/ui';

/**
 * Legacy confirmation route consolidated into the canonical live pass tracker
 * (`/customer/status/[id]`) so every notification, SMS, and QR link lands on one view.
 */
export default function ConfirmationRedirectPage() {
  const router = useRouter();
  const tokenId = typeof router.query.tokenId === 'string' ? router.query.tokenId : null;

  useEffect(() => {
    if (!router.isReady || !tokenId) return;
    router.replace(`/customer/status/${encodeURIComponent(tokenId)}?confirmed=1`);
  }, [router, tokenId]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas p-6 text-on-surface">
      <Head>
        <title>Loading Your Ticket | Qmova</title>
      </Head>
      <Spinner />
      <p className="text-sm text-on-surface-variant">Opening your live ticket pass...</p>
    </div>
  );
}
