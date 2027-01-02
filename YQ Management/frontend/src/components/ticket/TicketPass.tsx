import * as React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CalendarClock, Clock, MapPin, TriangleAlert, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/badge';
import { getLocale, msg, tr } from '@/lib/i18n';

/** Everything the pass shows. Build it with `toTicketPassData`. */
export interface TicketPassData {
  /** The number the customer is called by, e.g. "A014". */
  displayId: string;
  state: string;
  tenantName?: string;
  serviceName?: string;
  customerName?: string;
  locationName?: string;
  locationAddress?: string;
  timezone?: string;
  /** Set for appointments: shown as the appointment time. */
  scheduledTime?: string | null;
  /** When the customer joined, for walk-ins. */
  joinedAt?: string | null;
  /** 1 = next. Only meaningful while waiting. */
  position?: number | null;
  estimatedWaitMins?: number | null;
  /** What the desk / kiosk scanner reads. */
  qrValue: string;
}

const FINISHED = ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'MISSED', 'ABANDONED'];
const YOUR_TURN = ['CALLED', 'IN_SERVICE'];

/** In the customer's words and language; other states keep the usual label. */
const STATE_WORDS: Record<string, string> = {
  CREATED: msg('Scheduled'),
  SCHEDULED: msg('Scheduled'),
  CHECKED_IN: msg('Checked In · Waiting'),
  WAITING: msg('Waiting'),
  CALLED: msg('Being Called Now'),
  IN_SERVICE: msg('Being Served Now'),
  COMPLETED: msg('Completed'),
  CANCELLED: msg('Cancelled'),
};

/** The parts of the `/public-visit/:token` response the pass reads. */
interface PublicVisitResponse {
  token?: {
    id?: string;
    displayId?: string;
    currentState: string;
    waitingStart?: string | null;
    createdAt?: string | null;
    scheduledTime?: string | null;
    tenant?: { name?: string };
    service?: { name?: string };
    customer?: { name?: string };
    location?: { name?: string; address?: string; timezone?: string };
  };
  position?: number;
  estimatedWaitTime?: number;
}

/** Turns the `/public-visit/:token` response into pass data. */
export function toTicketPassData(
  res: PublicVisitResponse | null | undefined,
  qrValue: string,
): TicketPassData | null {
  const v = res?.token;
  if (!v) return null;
  return {
    displayId: v.displayId || String(v.id ?? '').slice(0, 8).toUpperCase(),
    state: v.currentState,
    tenantName: v.tenant?.name,
    serviceName: v.service?.name,
    customerName: v.customer?.name,
    locationName: v.location?.name,
    locationAddress: v.location?.address,
    timezone: v.location?.timezone,
    scheduledTime: v.scheduledTime,
    joinedAt: v.waitingStart || v.createdAt,
    position: res?.position,
    estimatedWaitMins: res?.estimatedWaitTime,
    qrValue,
  };
}

function formatPassDateTime(iso: string, isScheduled: boolean, timezone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  try {
    return d.toLocaleString(
      getLocale(),
      isScheduled
        ? {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            ...(timezone ? { timeZone: timezone, timeZoneName: 'short' as const } : {}),
          }
        : {
            hour: 'numeric',
            minute: '2-digit',
            ...(timezone ? { timeZone: timezone } : {}),
          },
    );
  } catch {
    return d.toLocaleTimeString(getLocale(), { hour: 'numeric', minute: '2-digit' });
  }
}

function Fact({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-label-caps uppercase text-on-surface-variant [&_svg]:size-3.5">
        {icon}
        {label}
      </p>
      <p className="mt-1 truncate text-body-lg font-semibold text-on-surface">{children}</p>
    </div>
  );
}

export interface TicketPassProps {
  data: TicketPassData;
  /** Smaller pass for dialogs: no position/location details. */
  compact?: boolean;
  className?: string;
}

/**
 * The customer's ticket: number, status, when, where and the scan code.
 * One component for every place a customer sees their pass.
 */
export function TicketPass({ data, compact, className }: TicketPassProps) {
  const finished = FINISHED.includes(data.state);
  const isTurn = YOUR_TURN.includes(data.state);
  const waiting = !finished && !isTurn;
  const when = data.scheduledTime || data.joinedAt;

  return (
    <article
      aria-label={tr('Ticket {displayId}', { displayId: data.displayId })}
      className={cn('overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-lg', className)}
    >
      <header
        className="px-6 pb-6 pt-5 text-center"
        style={{
          backgroundColor: 'var(--brand, var(--primary))',
          color: 'var(--brand-fg, var(--primary-foreground))',
        }}
      >
        <p className="text-label-caps uppercase opacity-80">{data.tenantName || tr('Your ticket')}</p>
        {data.serviceName && <p className="mt-0.5 text-body-lg font-semibold">{data.serviceName}</p>}
      </header>

      <div className="px-6 pb-6 pt-5">
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-label-caps uppercase text-on-surface-variant">{tr('Ticket number')}</p>
          <p className="font-mono text-5xl font-black leading-none tracking-wider text-on-surface">{data.displayId}</p>
          <StatusBadge
            status={data.state}
            size="md"
            label={STATE_WORDS[data.state] && tr(STATE_WORDS[data.state])}
          />
        </div>

        {isTurn && (
          <p
            role="status"
            className={cn(
              'mt-5 rounded-2xl px-4 py-3 text-center text-body-md font-semibold border',
              data.state === 'CALLED'
                ? 'bg-call text-call-foreground border-call'
                : 'bg-success-soft text-success border-success/30',
            )}
          >
            {data.state === 'CALLED' ? tr('It is your turn. Please go to the desk.') : tr('You are being served now.')}
          </p>
        )}

        {waiting && !compact && data.position != null && data.position > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-surface-container-low p-4 text-center">
            <div>
              <p className="text-headline-md font-bold text-on-surface">{data.position}</p>
              <p className="text-body-sm text-on-surface-variant">{data.position === 1 ? tr('You are next') : tr('Your place in line')}</p>
            </div>
            <div>
              <p className="text-headline-md font-bold text-on-surface">
                {data.estimatedWaitMins != null ? tr('~{minutes} min', { minutes: Math.max(1, data.estimatedWaitMins) }) : '--'}
              </p>
              <p className="text-body-sm text-on-surface-variant">{tr('Estimated wait')}</p>
            </div>
          </div>
        )}

        {!compact && (
          <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5">
            <Fact icon={<User aria-hidden />} label={tr('Name')}>
              {data.customerName || '--'}
            </Fact>
            <Fact
              icon={data.scheduledTime ? <CalendarClock aria-hidden /> : <Clock aria-hidden />}
              label={data.scheduledTime ? tr('Appointment') : tr('Joined')}
            >
              {when ? formatPassDateTime(when, Boolean(data.scheduledTime), data.timezone) : '--'}
            </Fact>
          </dl>
        )}

        {!compact && data.locationName && (
          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-border p-4">
            <MapPin className="mt-0.5 size-4 shrink-0 text-on-surface-variant" aria-hidden />
            <div className="min-w-0">
              <p className="text-body-md font-semibold text-on-surface">{data.locationName}</p>
              {data.locationAddress && <p className="text-body-sm text-on-surface-variant">{data.locationAddress}</p>}
            </div>
          </div>
        )}
      </div>

      <footer className="flex flex-col items-center gap-2 border-t border-dashed border-border bg-surface-container-low px-6 py-6">
        {finished ? (
          <p className="flex items-center gap-2 text-body-sm text-on-surface-variant">
            <TriangleAlert className="size-4" aria-hidden />
            {tr('This ticket is no longer active.')}
          </p>
        ) : (
          <>
            {/* Always dark-on-white so scanners can read it, even in dark mode. */}
            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <QRCodeSVG value={data.qrValue} size={compact ? 140 : 160} level="H" title={tr('QR code for ticket {displayId}', { displayId: data.displayId })} />
            </div>
            <p className="text-body-sm text-on-surface-variant">{tr('Show this code at the desk or kiosk.')}</p>
          </>
        )}
      </footer>
    </article>
  );
}
