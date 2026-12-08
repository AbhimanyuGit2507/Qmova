import React, { useState } from 'react';
import Head from 'next/head';
import AdminLayout from '../../../components/AdminLayout';
import { ListOrdered, Settings2, PlayCircle, PauseCircle, CheckCircle2, Printer } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import { useRouter } from 'next/router';
import { usePlan } from '../../../hooks/usePlan';
import { QuotaExhaustedModal } from '../../../components/QuotaExhaustedModal';
import Link from 'next/link';
import PrintQRModal from '../../../components/PrintQRModal';
import { useLocation } from '../../../components/LocationContext';
import { useAuth } from '../../../components/AuthContext';
import { QuotaFreezeGuard } from '../../../components/QuotaFreezeGuard';
import { QuotaWarningBanner } from '../../../components/QuotaWarningBanner';
import { Badge, Button, EmptyState, SectionCard, Skeleton } from '@/components/ui';

export default function QueuesList() {
  const router = useRouter();
  const { activeLocationId } = useLocation();
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [isPrintQRModalOpen, setIsPrintQRModalOpen] = useState(false);
  const plan = usePlan();

  const locParamPrefix = activeLocationId && activeLocationId !== 'all' ? `?locationId=${activeLocationId}` : '';

  const { user } = useAuth();
  const { data: queues = [], isLoading } = useQuery({
    queryKey: ['queues', activeLocationId],
    queryFn: () => fetchApi(`/queue${locParamPrefix}`),
  });

  const filteredQueues = React.useMemo(() => {
    let q = queues;
    if (user && user.role === 'MANAGER') {
      if (user.allowedServiceIds && user.allowedServiceIds.length > 0) {
        q = q.filter((queue: AnyFixMe) => {
          if (queue.services && queue.services.length > 0) {
            return queue.services.some((svc: AnyFixMe) => user.allowedServiceIds!.includes(svc.id));
          }
          return false;
        });
      }
    }
    return q;
  }, [queues, user]);

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
  });

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <Badge tone="success" dot size="sm">
            <PlayCircle strokeWidth={1.5} className="size-3" aria-hidden /> Active
          </Badge>
        );
      case 'PAUSED':
        return (
          <Badge tone="warning" dot size="sm">
            <PauseCircle strokeWidth={1.5} className="size-3" aria-hidden /> Paused
          </Badge>
        );
      case 'CLOSED':
        return (
          <Badge tone="neutral" size="sm">
            <CheckCircle2 strokeWidth={1.5} className="size-3" aria-hidden /> Closed
          </Badge>
        );
      default:
        return (
          <Badge tone="neutral" size="sm">
            {status}
          </Badge>
        );
    }
  };

  return (
    <AdminLayout pageTitle="Queues">
      <Head>
        <title>Queues | Qmova</title>
      </Head>

      <div className="w-full space-y-4">
        <h1 className="sr-only">Queues</h1>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-on-surface-variant">
            Monitor live queue status, ticket capacity, and customer self-check-in QR boards.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsPrintQRModalOpen(true)}
            disabled={isLoading || filteredQueues.length === 0}
          >
            <Printer className="size-4" />
            Print QR
          </Button>
        </div>

        <QuotaWarningBanner
          resourceType="queues"
          frozenCount={plan.frozenCounts.queues}
          limit={plan.limits.maxQueues || plan.limits.maxServices}
        />

        <SectionCard>
          {isLoading ? (
            <div className="space-y-3 p-5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : filteredQueues.length === 0 ? (
            <EmptyState
              className="border-0 rounded-none"
              icon={<ListOrdered className="size-6" />}
              title="No queues yet"
              description={
                locations.length === 0 || services.length === 0
                  ? `Before you can create a queue, you need to set up at least one ${locations.length === 0 ? 'location' : 'service'}.`
                  : 'No queues have been auto-generated yet. Create a service to automatically generate a queue.'
              }
              action={
                locations.length === 0 || services.length === 0 ? (
                  <Link href="/dashboard/settings/operations">
                    <Button type="button" size="sm">
                      <Settings2 className="size-4" />
                      Go to Operations
                    </Button>
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <div className="divide-y divide-border">
              {filteredQueues.map((queue: AnyFixMe) => (
                <QuotaFreezeGuard key={queue.id} isFrozen={queue.frozenByQuota} resourceName="queue">
                  <div className="flex flex-col justify-between gap-4 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-primary/10 text-primary">
                        <ListOrdered strokeWidth={1.75} className="size-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-on-surface">{queue.name}</h3>
                          {getStatusBadge(queue.status)}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                          <span>
                            {queue.services?.length || 0} linked service{(queue.services?.length || 0) !== 1 ? 's' : ''}
                          </span>
                          {queue.location?.name && <span>· {queue.location.name}</span>}
                          {queue._count && typeof queue._count.tokens === 'number' && (
                            <Badge tone="info" size="sm" className="tabular-nums">
                              {queue._count.tokens} active tokens
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/dashboard/queues/${queue.id}`)}
                      >
                        <Settings2 strokeWidth={1.75} className="size-3.5" />
                        Manage
                      </Button>
                    </div>
                  </div>
                </QuotaFreezeGuard>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {showQuotaModal && (
        <QuotaExhaustedModal
          type="queues"
          isOpen={showQuotaModal}
          onClose={() => setShowQuotaModal(false)}
          usage={plan.usage.queues}
          limit={plan.limits.maxQueues || plan.limits.maxServices}
          planName={plan.planName}
        />
      )}

      <PrintQRModal
        open={isPrintQRModalOpen}
        onClose={() => setIsPrintQRModalOpen(false)}
        queues={queues}
      />
    </AdminLayout>
  );
}
