import React, { useEffect } from 'react';
import { useRouter } from 'next/router';
import AdminLayout from '@/components/AdminLayout';
import { Skeleton } from '@/components/ui';

/** Legacy alias: `/dashboard/offerings/[id]` moved to `/dashboard/services/[id]`. */
export default function LegacyOfferingDetailRedirect() {
  const router = useRouter();

  useEffect(() => {
    if (!router.isReady) return;
    const { id, ...rest } = router.query;
    const targetPath = typeof id === 'string' ? `/dashboard/services/${encodeURIComponent(id)}` : '/dashboard/services';
    router.replace({ pathname: targetPath, query: rest });
  }, [router]);

  return (
    <AdminLayout pageTitle="Services">
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Opening service">
        <Skeleton className="h-11" />
        <Skeleton className="h-48" />
      </div>
    </AdminLayout>
  );
}
