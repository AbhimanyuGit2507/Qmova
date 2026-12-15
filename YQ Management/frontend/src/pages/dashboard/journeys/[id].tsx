import React from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import AdminLayout from '@/components/AdminLayout';
import { Skeleton } from '@/components/ui';
import { fetchApi } from '@/lib/api';

/**
 * Old journey-builder links. A flow is now edited inside its offering, so
 * send the visitor there; flows without an offering go to the list.
 */
export default function JourneyRedirect() {
  const router = useRouter();
  const flowId = typeof router.query.id === 'string' ? router.query.id : undefined;
  const { data, isError, isSuccess } = useQuery<{ serviceId?: string | null } | null>({
    queryKey: ['service-flow', flowId],
    queryFn: () => fetchApi(`/service-flows/${flowId}`),
    enabled: Boolean(flowId),
    retry: false,
  });

  React.useEffect(() => {
    if (!isSuccess && !isError) return;
    router.replace(data?.serviceId ? `/dashboard/offerings/${data.serviceId}?tab=flow` : '/dashboard/offerings');
  }, [data, isError, isSuccess, router]);

  return (
    <AdminLayout pageTitle="Offerings">
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Opening offering">
        <Skeleton className="h-11" />
        <Skeleton className="h-48" />
      </div>
    </AdminLayout>
  );
}
