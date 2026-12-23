import { tr, useLanguage } from '@/lib/i18n';
import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarPlus,
  Download,
  ExternalLink,
  RefreshCw,
  TicketX,
  WifiOff,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { fetchApi } from '@/lib/api';
import { buildGoogleCalendarUrl, downloadIcsCalendar } from '@/lib/calendarExport';
import { CustomerPortalShell } from '@/components/customer/CustomerPortalShell';
import { CustomerLiveAlertsBar } from '@/components/CustomerLiveAlertsBar';
import { TicketPass, toTicketPassData } from '@/components/ticket/TicketPass';
import { useResilientVisitSync } from '@/hooks/useResilientVisitSync';
import { Button, buttonVariants, EmptyState, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils';

/** The customer's digital ticket, opened from a message or a saved link. */
export default function DigitalTicket() {
  useLanguage();
  const router = useRouter();
  const token = typeof router.query.id === 'string' ? router.query.id : undefined;
  const [downloadingPng, setDownloadingPng] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-visit', token],
    queryFn: () => fetchApi(`/public-visit/${token}`),
    enabled: !!token,
    // A missing ticket will not appear on a retry; only retry network/server errors.
    retry: (count, err) => {
      const status = (err as { status?: number })?.status ?? 0;
      return (status === 0 || status >= 500) && count < 2;
    },
  });

  const visit = data?.token;
  const statusPath = `/customer/status/${visit?.accessToken || token}`;
  const pass = toTicketPassData(
    data,
    `${typeof window !== 'undefined' ? window.location.origin : ''}${statusPath}`,
  );
  const finished = pass ? ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'MISSED', 'ABANDONED'].includes(pass.state) : false;

  const refreshSnapshot = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const {
    connectionState,
    secondsAgo,
    isRefreshing,
    manualRefresh,
  } = useResilientVisitSync({
    isTerminal: !visit || finished,
    onFetchSnapshot: refreshSnapshot,
    socketJoin:
      visit?.id && token
        ? {
            visitId: visit.id,
            accessToken: token,
            queueId: visit.queueId,
            tenantId: visit.tenant?.id,
          }
        : null,
  });

  const googleCalUrl =
    pass && visit?.scheduledTime && !finished
      ? buildGoogleCalendarUrl({
          title: `${pass.serviceName || tr('Appointment')} - ${pass.tenantName || tr('Booking')}`,
          description: tr('Ticket {displayId}', { displayId: pass.displayId }),
          location: pass.locationName || pass.tenantName || '',
          startDate: visit.scheduledTime,
          durationMinutes: visit.service?.expectedDuration || 30,
        })
      : null;

  const handleDownloadPng = async () => {
    const el = document.getElementById('digital-ticket-pass-card');
    if (!el || !pass || downloadingPng) return;
    setDownloadingPng(true);
    try {
      const dataUrl = await toPng(el, { cacheBust: true, pixelRatio: 2 });
      const a = document.createElement('a');
      a.download = `Ticket-${pass.displayId}.png`;
      a.href = dataUrl;
      a.click();
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <CustomerPortalShell
      tenant={visit?.tenant || null}
      title={pass ? tr('Ticket {displayId}', { displayId: pass.displayId }) : tr('Your ticket')}
      subtitle={pass?.serviceName}
      lookupHref="/customer/lookup"
      mode="compact"
      maxWidth="sm"
    >
      <div className="mx-auto w-full max-w-sm">
        {(isLoading || (!token && !isError)) && (
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6" aria-busy>
            <Skeleton className="mx-auto h-4 w-32" />
            <Skeleton className="mx-auto h-14 w-40" />
            <Skeleton className="mx-auto h-7 w-24 rounded-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}

        {!isLoading && !pass && (
          <div className="rounded-xl border border-border bg-card">
            <EmptyState
              icon={<TicketX />}
              title={tr("We couldn't find this ticket")}
              description={tr('The link may be incomplete or the ticket has expired. Check the message you received, or ask the front desk.')}
              action={
                <Link href="/customer/lookup" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'min-h-11')}>
                  {tr('Find your bookings')}
                </Link>
              }
            />
          </div>
        )}

        {pass && (
          <>
            {!finished && (
              <div className="mb-3 flex items-center justify-between text-xs text-on-surface-variant">
                <span className="inline-flex items-center gap-1.5 font-semibold" aria-live="polite">
                  {connectionState === 'offline' ? (
                    <>
                      <WifiOff className="size-3.5 text-danger" />
                      <span className="text-danger">{tr('Offline')}</span>
                    </>
                  ) : connectionState === 'reconnecting' ? (
                    <>
                      <span className="size-2 rounded-full bg-warning" />
                      <span className="text-warning">{tr('Reconnecting…')}</span>
                    </>
                  ) : (
                    <>
                      <span className="size-2 rounded-full bg-success" />
                      <span>{secondsAgo === 0 ? tr('Live • Just updated') : tr('Live • Updated {secondsAgo}s ago', { secondsAgo })}</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={manualRefresh}
                  disabled={isRefreshing}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-[11px] font-semibold text-on-surface hover:border-primary/40 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`size-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                  {tr('Refresh')}
                </button>
              </div>
            )}

            <div id="digital-ticket-pass-card">
              <TicketPass data={pass} />
            </div>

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
                  connectionState={connectionState}
                  secondsAgo={secondsAgo}
                  compact
                />
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2.5">
              <Link
                href={statusPath}
                className={cn(buttonVariants({ size: 'lg', block: true }), 'min-h-12 font-bold')}
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                {tr('Open live tracker')}
                <ArrowRight aria-hidden />
              </Link>

              <Button
                type="button"
                variant="outline"
                size="lg"
                block
                loading={downloadingPng}
                onClick={handleDownloadPng}
                className="min-h-12"
              >
                <Download aria-hidden />
                {tr('Save Pass Image')}
              </Button>

              {googleCalUrl && (
                <a
                  href={googleCalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonVariants({ variant: 'outline', size: 'lg', block: true }), 'min-h-12')}
                >
                  <ExternalLink aria-hidden />
                  {tr('Add to Google Calendar')}
                </a>
              )}

              {visit?.scheduledTime && !finished && (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  block
                  className="min-h-12"
                  onClick={() =>
                    downloadIcsCalendar({
                      title: `${pass.serviceName || tr('Appointment')} - ${pass.tenantName || tr('Booking')}`,
                      description: tr('Ticket {displayId}', { displayId: pass.displayId }),
                      location: pass.locationName || pass.tenantName || '',
                      startDate: new Date(visit.scheduledTime),
                      durationMinutes: visit.service?.expectedDuration || 30,
                      brandName: pass.tenantName,
                    })
                  }
                >
                  <CalendarPlus aria-hidden />
                  {tr('Download Calendar File (.ics)')}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </CustomerPortalShell>
  );
}
