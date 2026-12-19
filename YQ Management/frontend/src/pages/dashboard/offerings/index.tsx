import React, { useEffect } from 'react';
import { useRouter } from 'next/router';
import AdminLayout from '@/components/AdminLayout';
import { Skeleton } from '@/components/ui';

/** Legacy alias: `/dashboard/offerings` moved to `/dashboard/services`. */
export default function LegacyOfferingsRedirect() {
  const router = useRouter();

  useEffect(() => {
    if (!router.isReady) return;
    router.replace({ pathname: '/dashboard/services', query: router.query });
  }, [router]);

  return (
    <AdminLayout pageTitle="Services">
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Opening services">
        <Skeleton className="h-11" />
        <Skeleton className="h-48" />
      </div>
    </AdminLayout>
  );
}
