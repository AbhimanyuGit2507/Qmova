import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ListOrdered, Printer, Settings2 } from 'lucide-react';
import SettingsLayout from '@/components/SettingsLayout';
import PrintQRModal from '@/components/PrintQRModal';
import { useLocation } from '@/components/LocationContext';
import { QuotaFreezeGuard } from '@/components/QuotaFreezeGuard';
import { QuotaWarningBanner } from '@/components/QuotaWarningBanner';
import { LineStatusBadge } from '@/components/settings/LineStatusBadge';
import { Button, buttonVariants, EmptyState, SectionCard, Skeleton } from '@/components/ui';
import { usePlan } from '@/hooks/usePlan';
import { fetchApi } from '@/lib/api';

export default function LinesList() {
  const { activeLocationId } = useLocation();
  const [printing, setPrinting] = useState(false);
  const plan = usePlan();
  const branch = activeLocationId && activeLocationId !== 'all' ? `?locationId=${activeLocationId}` : '';

  const { data: lines, isLoading } = useQuery<AnyFixMe[]>({
    queryKey: ['queues', activeLocationId],
    queryFn: async () => (await fetchApi(`/queue${branch}`)) ?? [],
  });

  return (
    <SettingsLayout pageTitle="Lines and tickets">
      <Head>
        <title>Lines and tickets | Qmova</title>
      </Head>

      <div className="w-full space-y-4">
        <h1 className="sr-only">Lines and tickets</h1>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-on-surface-variant">
            Every service has a line people wait in. Set breaks, how many people can wait, and how ticket numbers look.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => setPrinting(true)} disabled={!lines?.length}>
            <Printer className="size-4" />
            Print QR codes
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
          ) : !lines?.length ? (
            <EmptyState
              className="border-0 rounded-none"
              icon={<ListOrdered className="size-6" />}
              title="No lines yet"
              description="A line is made for you when you add a service."
              action={
                <Link href="/dashboard/services" className={buttonVariants({ size: 'sm' })}>
                  Go to services
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {lines.map((line) => (
                <li key={line.id}>
                  <QuotaFreezeGuard isFrozen={line.frozenByQuota} resourceName="line">
                    <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-sm font-semibold text-on-surface">{line.name}</h2>
                          <LineStatusBadge status={line.status} />
                        </div>
                        <p className="text-sm text-on-surface-variant">
                          {[
                            line.location?.name,
                            `${line._count?.visits ?? 0} waiting`,
                            line.maxCapacity ? `up to ${line.maxCapacity} people` : null,
                            line.services?.length > 1 ? `${line.services.length} services` : null,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      </div>
                      <Link
                        href={`/dashboard/settings/lines/${line.id}`}
                        aria-label={`Change ${line.name}`}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        <Settings2 className="size-3.5" aria-hidden="true" />
                        Change
                      </Link>
                    </div>
                  </QuotaFreezeGuard>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <PrintQRModal open={printing} onClose={() => setPrinting(false)} queues={lines ?? []} />
    </SettingsLayout>
  );
}
