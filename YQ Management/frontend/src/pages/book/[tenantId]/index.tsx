import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { fetchApi } from '../../../lib/api';
import { getTenantUrl } from '../../../lib/utils';
import { Loader2, AlertCircle } from 'lucide-react';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function PublicBookingPage() {
  const router = useRouter();
  const { tenantId } = router.query;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!router.isReady || !tenantId || typeof tenantId !== 'string') return;

    const searchParams = new URLSearchParams();
    Object.entries(router.query).forEach(([key, value]) => {
      if (key === 'tenantId' || value === undefined) return;
      if (Array.isArray(value)) {
        if (value[0]) searchParams.set(key, value[0]);
      } else if (typeof value === 'string' && value) {
        searchParams.set(key, value);
      }
    });
    const qs = searchParams.toString() ? `?${searchParams.toString()}` : '';

    const endpoint = UUID_RE.test(tenantId)
      ? `/tenant/public/id/${encodeURIComponent(tenantId)}`
      : `/tenant/public/${encodeURIComponent(tenantId)}`;

    fetchApi<{ subdomain?: string }>(endpoint)
      .then((t) => {
        const sub = t?.subdomain || tenantId;
        const target = getTenantUrl(sub, `/booking${qs}`);
        if (typeof window !== 'undefined' && target.startsWith('http')) {
          window.location.replace(target);
        } else {
          router.replace(`/_tenant/${sub}/booking${qs}`);
        }
      })
      .catch(() => {
        if (UUID_RE.test(tenantId)) {
          setFailed(true);
        } else {
          router.replace(`/_tenant/${tenantId}/booking${qs}`);
        }
      });
  }, [router, tenantId]);

  return (
    <div className="min-h-dvh bg-canvas text-on-surface flex items-center justify-center p-4">
      <Head>
        <title>Opening Booking Portal...</title>
      </Head>
      <div className="flex flex-col items-center gap-3 text-center max-w-sm">
        {failed ? (
          <>
            <div className="size-12 rounded-2xl bg-danger-soft text-danger flex items-center justify-center">
              <AlertCircle className="size-6" />
            </div>
            <h1 className="text-lg font-bold text-on-surface">Booking link unavailable</h1>
            <p className="text-sm text-on-surface-variant">
              This business link is invalid or no longer active. Please check the URL or ask staff for a new link.
            </p>
          </>
        ) : (
          <>
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-on-surface-variant">
              Opening secure booking portal...
            </p>
          </>
        )}
      </div>
    </div>
  );
}
