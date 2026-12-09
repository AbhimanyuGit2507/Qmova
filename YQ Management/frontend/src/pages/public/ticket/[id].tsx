import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarPlus, TicketX } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { downloadIcsCalendar } from '@/lib/calendarExport';
import { CustomerLiveAlertsBar } from '@/components/CustomerLiveAlertsBar';
import { TicketPass, toTicketPassData } from '@/components/ticket/TicketPass';
import { Button, buttonVariants, EmptyState, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils';

/** The customer's digital ticket, opened from a message or a saved link. */
export default function DigitalTicket() {
  const router = useRouter();
  const token = typeof router.query.id === 'string' ? router.query.id : undefined;

  const { data, isLoading, isError } = useQuery({
    queryKey: ['public-visit', token],
    queryFn: () => fetchApi(`/public-visit/${token}`),
    enabled: !!token,
    // A missing ticket will not appear on a retry; only retry network/server errors.
    retry: (count, err) => {
      const status = (err as { status?: number })?.status ?? 0;
      return (status === 0 || status >= 500) && count < 2;
    },
    refetchInterval: 15000,
  });

  const visit = data?.token;
  const statusPath = `/customer/status/${visit?.accessToken || token}`;
  const pass = toTicketPassData(
    data,
    `${typeof window !== 'undefined' ? window.location.origin : ''}${statusPath}`,
  );
  const finished = pass ? ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'MISSED', 'ABANDONED'].includes(pass.state) : false;

  return (
    <div className="flex min-h-screen flex-col items-center bg-canvas p-5 text-on-surface">
      <Head>
        <title>{pass ? `Ticket ${pass.displayId}` : 'Your ticket'}</title>
      </Head>

      <main className="mt-6 w-full max-w-sm">
        {(isLoading || (!token && !isError)) && (
          <div className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6" aria-busy>
            <Skeleton className="mx-auto h-4 w-32" />
            <Skeleton className="mx-auto h-14 w-40" />
            <Skeleton className="mx-auto h-7 w-24 rounded-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}

        {!isLoading && !pass && (
          <div className="rounded-3xl border border-border bg-card">
            <EmptyState
              icon={<TicketX />}
              title="We couldn't find this ticket"
              description="The link may be incomplete or the ticket has expired. Check the message you received, or ask the front desk."
            />
          </div>
        )}

        {pass && (
          <>
            <TicketPass data={pass} />

            {!finished && visit?.tenant?.id && (
              <div className="mt-4">
                <CustomerLiveAlertsBar
                  ticketId={visit.id}
                  tenantId={visit.tenant.id}
                  customerPhone={visit.customer?.phone}
                  hasEmail={Boolean(visit.customer?.email)}
                  isServing={pass.state === 'IN_SERVICE' || pass.state === 'CALLED'}
                  isCompleted={false}
                  whatsappConnected={visit.tenant?.whatsappConnected}
                  pwaEnabled={visit.tenant?.customerExperience?.pwa?.enabled !== false}
                  webPushEnabled={visit.tenant?.communicationChannels?.webPush !== false}
                  emailEnabled={visit.tenant?.communicationChannels?.email !== false}
                  pwaPromptMessage={visit.tenant?.customerExperience?.pwa?.promptMessage}
                  compact
                />
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2.5">
              <Link href={statusPath} className={cn(buttonVariants({ size: 'lg', block: true }))}>
                Open live tracker
                <ArrowRight aria-hidden />
              </Link>
              {visit?.scheduledTime && !finished && (
                <Button
                  variant="outline"
                  size="lg"
                  block
                  onClick={() =>
                    downloadIcsCalendar({
                      title: `${pass.serviceName || 'Appointment'} - ${pass.tenantName || 'Booking'}`,
                      description: `Ticket ${pass.displayId}${pass.tenantName ? ` at ${pass.tenantName}` : ''}.`,
                      location: pass.locationName || pass.tenantName || '',
                      startDate: new Date(visit.scheduledTime),
                      durationMinutes: visit.service?.expectedDuration || 30,
                    })
                  }
                >
                  <CalendarPlus aria-hidden />
                  Add to calendar
                </Button>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
