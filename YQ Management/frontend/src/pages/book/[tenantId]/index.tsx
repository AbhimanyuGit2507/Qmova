import { tr, useLanguage } from '@/lib/i18n';
import React from 'react';
import { GetServerSideProps } from 'next';
import { useRouter } from 'next/router';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { ssrFetch } from '../../../lib/ssr-fetch';
import { CustomerPortalShell, type PortalTenantMeta } from '@/components/customer/CustomerPortalShell';
import { Button } from '@/components/ui';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const getServerSideProps: GetServerSideProps = async (context) => {
  const { tenantId, ...rest } = context.query;
  const rawId = typeof tenantId === 'string' ? tenantId : '';
  if (!rawId) {
    return { notFound: true };
  }

  const sp = new URLSearchParams();
  Object.entries(rest).forEach(([key, val]) => {
    if (Array.isArray(val)) {
      val.forEach((v) => {
        if (v) sp.append(key, v);
      });
    } else if (typeof val === 'string' && val) {
      sp.set(key, val);
    }
  });
  const qs = sp.toString() ? `?${sp.toString()}` : '';

  const endpoint = UUID_RE.test(rawId)
    ? `/tenant/public/id/${encodeURIComponent(rawId)}`
    : `/tenant/public/${encodeURIComponent(rawId)}`;

  try {
    const res = await ssrFetch(context.req, endpoint);
    if (res.ok) {
      const tenant = await res.json();
      const sub = tenant?.subdomain || (!UUID_RE.test(rawId) ? rawId : '');
      if (sub) {
        return {
          redirect: {
            destination: `/t/${encodeURIComponent(sub)}/booking${qs}`,
            permanent: false,
          },
        };
      }
    }
    if (!UUID_RE.test(rawId) && res.status >= 500) {
      return {
        redirect: {
          destination: `/t/${encodeURIComponent(rawId)}/booking${qs}`,
          permanent: false,
        },
      };
    }
  } catch {
    if (!UUID_RE.test(rawId)) {
      return {
        redirect: {
          destination: `/t/${encodeURIComponent(rawId)}/booking${qs}`,
          permanent: false,
        },
      };
    }
  }

  return {
    props: {
      tenantMeta: null,
    },
  };
};

export default function PublicBookingPage({
  tenantMeta,
}: {
  tenantMeta?: PortalTenantMeta | null;
}) {
  useLanguage();
  const router = useRouter();

  return (
    <CustomerPortalShell
      tenant={tenantMeta || null}
      title={tr('Booking link unavailable')}
      mode="minimal"
      maxWidth="sm"
    >
      <div className="flex flex-col items-center gap-3 text-center max-w-sm mx-auto py-8" role="alert">
        <div className="size-12 rounded-xl bg-danger-soft text-danger flex items-center justify-center">
          <AlertCircle className="size-6" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold text-on-surface">{tr('Booking link unavailable')}</h1>
        <p className="text-sm text-on-surface-variant">
          {tr('This business link is invalid or no longer active. Please check the URL or ask reception for a fresh link.')}
        </p>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={() => router.reload()}
          className="min-h-11 mt-1"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          {tr('Try again')}
        </Button>
      </div>
    </CustomerPortalShell>
  );
}
