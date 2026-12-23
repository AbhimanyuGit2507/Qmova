import React, { useEffect, useMemo, useState } from 'react';
import { LoadProblem } from '@/components/offline/LoadProblem';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Copy, Mail, Megaphone, MessageSquare, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useIndustry } from '@/hooks/useIndustry';
import { useUI } from '@/components/UIContext';
import { Badge, Button, EmptyState, Skeleton, StatusBadge } from '@/components/ui';
import { useVisitActions, type VisitActionsController } from './useVisitActions';
import {
  getLateInfo,
  getPrimaryAction,
  getSteps,
  getStepProgression,
  getTicketLabel,
  getTriageBadge,
  getVisitEmail,
  getVisitName,
  getVisitPayChip,
  getVisitPhone,
  isAppointmentVisit,
  isClosedState,
  isEffectivelyInService,
  isPureAppointment,
} from './helpers';
import { useNow } from './useNow';
import { OverviewTab } from './OverviewTab';
import { JourneyTab } from './JourneyTab';
import { ClinicalTab } from './ClinicalTab';
import { BillingTab } from './BillingTab';
import { MessagesTab } from './MessagesTab';
import { HistoryTab } from './HistoryTab';
import { CustomerPanel } from './CustomerPanel';
import { MoreActions } from './MoreActions';
import type { VisitTabProps } from './parts';

export type VisitSheetTab = 'flow' | 'billing' | 'messages' | 'history';

export interface VisitSheetProps {
  /** Visit to show. Pass the list row for an instant first paint; details are fetched on top. */
  visit?: AnyFixMe | null;
  /** Alternative to `visit`: load by id. */
  visitId?: string | null;
  /** Open by customer: shows their active visit, or the customer with a walk-in button. */
  customerId?: string | null;
  /** Open by phone (Inbox): same as `customerId`, looked up through the conversation. */
  phone?: string | null;
  onClose: () => void;
  /** `pane`: docked column (md+). `sheet`: slide-over (mobile and other pages). */
  layout?: 'pane' | 'sheet';
  /** Share one controller with the page so its dialogs render once. Created internally when omitted. */
  controller?: VisitActionsController;
  initialTab?: VisitSheetTab;
  /** People ahead in the Today list, for wait estimates. */
  peopleAhead?: number;
  /** 1-based position shown as a badge when the visit is in the Today list. */
  queuePosition?: number | null;
  /** Customer being served in the same queue, for estimates. */
  activeServingVisit?: AnyFixMe;
  /** Used by the internal controller's "start service" dialog. */
  onOpenScanner?: () => void;
  /** Escape closes the sheet unless a dialog or field has focus. Default true. */
  closeOnEscape?: boolean;
}

/** Prefer whichever copy was updated last; the list row may be fresher than a cached detail. */
function mergeVisit(base: AnyFixMe | null | undefined, detail: AnyFixMe | null | undefined): AnyFixMe | null {
  if (!base && !detail) return null;
  if (!base) return detail;
  if (!detail) return base;
  const baseAt = base.updatedAt ? new Date(base.updatedAt).getTime() : 0;
  const detailAt = detail.updatedAt ? new Date(detail.updatedAt).getTime() : 0;
  return detailAt >= baseAt ? { ...base, ...detail } : { ...detail, ...base };
}

const TAB_LABELS: Record<VisitSheetTab, string> = {
  flow: 'Flow & Details',
  billing: 'Billing & Pay',
  messages: 'WhatsApp & Alerts',
  history: 'History & Notes',
};

/** Open today (or earlier) and not finished: the visit the desk is working on. */
function isActiveToday(v: AnyFixMe) {
  if (!v || isClosedState(v.currentState)) return false;
  if (!v.scheduledTime) return true;
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  return new Date(v.scheduledTime).getTime() <= endOfToday.getTime();
}

interface CustomerLookup {
  customer: AnyFixMe | null;
  activeVisitId: string | null;
}

/** One drawer for a visit and its customer, used by the Live Board, Schedule, Inbox and Customers. */
export function VisitSheet({
  visit: visitProp,
  visitId: visitIdProp,
  customerId: customerIdProp,
  phone: phoneProp,
  onClose,
  layout = 'sheet',
  controller,
  initialTab = 'flow',
  peopleAhead = 0,
  queuePosition = null,
  activeServingVisit,
  onOpenScanner,
  closeOnEscape = true,
}: VisitSheetProps) {
  const industry = useIndustry();
  const { registerVisitCloseHandler, notifyVisitPaneOpened } = useUI();
  // A past visit picked from the customer history replaces the opened one.
  const [picked, setPicked] = useState<AnyFixMe | null>(null);

  useEffect(() => {
    if (layout !== 'pane') return;
    notifyVisitPaneOpened();
    registerVisitCloseHandler(onClose);
    return () => {
      registerVisitCloseHandler(null);
    };
  }, [layout, onClose, notifyVisitPaneOpened, registerVisitCloseHandler]);

  const byCustomer = !visitIdProp && !visitProp?.id && Boolean(customerIdProp || phoneProp);
  const {
    data: lookup,
    isPending: lookupPending,
    isError: lookupFailed,
    refetch: refetchLookup,
  } = useQuery<CustomerLookup>({
    queryKey: ['drawer-lookup', customerIdProp ?? null, phoneProp ?? null],
    enabled: byCustomer,
    staleTime: 10_000,
    queryFn: async () => {
      if (customerIdProp) {
        const customer = await fetchApi(`/customer/${customerIdProp}`);
        const active = (customer?.visits || []).find(isActiveToday);
        return { customer, activeVisitId: active?.id ?? null };
      }
      const dossier = await fetchApi(`/messages/inbox/${encodeURIComponent(phoneProp || '')}/dossier`);
      return { customer: dossier?.customer ?? null, activeVisitId: dossier?.activeTicket?.id ?? null };
    },
  });

  const baseVisit = picked ?? (byCustomer ? null : visitProp);
  const id: string | undefined =
    picked?.id || (byCustomer ? lookup?.activeVisitId : visitIdProp || visitProp?.id) || undefined;

  const own = useVisitActions({
    onVisitClosed: (closedId) => {
      if (closedId === id && !byCustomer) onClose();
    },
    onOpenScanner,
  });
  const ctl = controller ?? own;

  // Queue tokens, bare appointments and placeholder objects have no /visits/:id record.
  const canFetch = Boolean(id) && id !== 'UNKNOWN' && !baseVisit?.isToken && !isPureAppointment(baseVisit);
  const {
    data: detail,
    isPending: detailPending,
    isError: detailFailed,
    error: detailError,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['visit-detail', id],
    queryFn: () => fetchApi(`/visits/${id}`),
    enabled: canFetch,
    staleTime: 10_000,
  });

  const visit = useMemo(() => {
    const merged = mergeVisit(baseVisit, canFetch ? detail : null);
    // Appointment records carry `status` instead of `currentState`.
    return merged && !merged.currentState ? { ...merged, currentState: merged.status || 'SCHEDULED' } : merged;
  }, [baseVisit, detail, canFetch]);

  const [tab, setTab] = useState<VisitSheetTab>(initialTab);
  const now = useNow(30000);

  // Escape closes, unless a dialog is open or a field has focus.
  useEffect(() => {
    if (!closeOnEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (ctl.isDialogOpen) return;
      if (document.querySelector("[role='dialog'], [role='alertdialog'], [role='menu']")) return;
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeOnEscape, ctl.isDialogOpen, onClose]);

  const customerId: string | undefined =
    visit?.customerId || visit?.customer?.id || lookup?.customer?.id || customerIdProp || undefined;

  // Tabs that have something to show for this visit.
  const tabs = useMemo<VisitSheetTab[]>(() => {
    if (!visit) return ['flow'];
    const list: VisitSheetTab[] = ['flow'];
    if (!visit.isToken && !isPureAppointment(visit)) list.push('billing');
    if ((getVisitPhone(visit) || getVisitEmail(visit)) && !isPureAppointment(visit)) list.push('messages');
    list.push('history');
    return list;
  }, [visit]);

  const activeTab: VisitSheetTab = tabs.includes(tab) ? tab : 'flow';

  if (!id && !byCustomer) return null;

  const shell = (children: React.ReactNode) => (
    <SheetShell layout={layout} onClose={onClose}>
      {children}
      {!controller && own.dialogs}
    </SheetShell>
  );

  const loading = (
    <>
      <div className="flex items-center justify-between border-b border-border p-4">
        <Skeleton className="h-6 w-40" />
        <CloseButton onClose={onClose} />
      </div>
      <div className="flex flex-col gap-3 p-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-32" />
      </div>
    </>
  );

  // Opened by customer with nothing on today: the customer, plus a quick walk-in.
  if (byCustomer && !id && !picked) {
    if (lookupPending) return shell(loading);
    const c = lookup?.customer;
    const walkInHref = `/dashboard/service-desk?new=true${c?.phone || phoneProp ? `&phone=${encodeURIComponent(c?.phone || phoneProp || '')}` : ''}${c?.name ? `&name=${encodeURIComponent(c.name)}` : ''}`;
    return shell(
      <>
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-card p-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-on-surface md:text-lg">
              {c?.name || phoneProp || 'Customer'}
            </h2>
            <p className="text-xs text-on-surface-variant">No active visit today</p>
          </div>
          <CloseButton onClose={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {lookupFailed && !lookup ? (
            <LoadProblem what="this customer" onRetry={() => void refetchLookup()} />
          ) : c?.id ? (
            <CustomerPanel customerId={c.id} onOpenVisit={setPicked} onErased={onClose} />
          ) : (
            <EmptyState title="No customer record yet" description="They have not booked or visited before." />
          )}
        </div>
        <footer className="shrink-0 border-t border-border bg-card p-3">
          <Link href={walkInHref} className="block">
            <Button className="w-full">
              <UserPlus className="size-4" />
              Add as walk-in
            </Button>
          </Link>
        </footer>
      </>,
    );
  }

  if (!visit) {
    return shell(
      detailPending || lookupPending || !detailFailed ? (
        loading
      ) : (
        <>
          <div className="flex items-center justify-end border-b border-border p-4">
            <CloseButton onClose={onClose} />
          </div>
          {[403, 404].includes((detailError as { status?: number } | null)?.status ?? 0) ? (
            <EmptyState title="Visit not found" description="It may have been removed or you may not have access." />
          ) : (
            <LoadProblem what="this visit" onRetry={() => void refetchDetail()} />
          )}
        </>
      ),
    );
  }

  // ── Derived state ──
  const closed = isClosedState(visit.currentState);
  const isAppt = isAppointmentVisit(visit);
  const prog = getStepProgression(visit);
  const late = getLateInfo(visit);
  const inService = isEffectivelyInService(visit, late, prog);
  const pureAppt = isPureAppointment(visit);
  const phone = getVisitPhone(visit);
  const email = getVisitEmail(visit);
  const triage = getTriageBadge(visit);
  const payChip = getVisitPayChip(visit);
  const ticket = getTicketLabel(visit);
  const primary = getPrimaryAction(visit);
  const announcedAt = visit.metadata?.lastAnnouncedAt ? new Date(visit.metadata.lastAnnouncedAt).getTime() : 0;
  const recentlyCalled = announcedAt > 0 && now - announcedAt < 10 * 60 * 1000;
  const showClinical = industry.uiFlags.showPrivacyBadge && !visit.isToken && !pureAppt;
  const hasSteps = getSteps(visit).length > 0;

  const tabProps: VisitTabProps = { visit, controller: ctl, peopleAhead, activeServingVisit };

  return shell(
    <>
      {/* Header */}
      <header className="shrink-0 space-y-2.5 border-b border-border bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5">
            {queuePosition ? (
              <span
                className="inline-flex min-w-9 items-center justify-center rounded-lg bg-primary px-2.5 py-0.5 font-mono text-base font-black text-white"
                title={`Position #${queuePosition} in the queue`}
              >
                #{queuePosition}
              </span>
            ) : null}
            <h2 className="truncate text-base font-bold text-on-surface md:text-lg">
              {getVisitName(visit, industry.terminology.walkIn)}
            </h2>
            {phone && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-container px-2 py-0.5">
                <span className="font-mono text-xs font-medium text-on-surface-variant">{phone}</span>
                <Link
                  href={`/dashboard/inbox?phone=${encodeURIComponent(phone)}`}
                  className="inline-flex items-center rounded p-0.5 text-primary hover:bg-primary/10"
                  title="Open conversation in Customer Care Portal"
                  aria-label="Open conversation in Customer Care Portal"
                >
                  <MessageSquare className="size-3.5" />
                </Link>
              </span>
            )}
            {email && (
              <span className="hidden max-w-44 items-center gap-1 rounded-lg border border-border bg-surface-container px-2 py-0.5 sm:inline-flex">
                <Mail className="size-3 shrink-0 text-info" />
                <span className="truncate text-xs text-on-surface-variant">{email}</span>
              </span>
            )}
          </div>
          <CloseButton onClose={onClose} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(ticket);
              toast.success(`Copied ${ticket}`);
            }}
            title="Click to copy ticket number"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 font-mono text-xs font-bold text-primary transition-colors hover:bg-primary/20"
          >
            Ticket: {ticket}
            <Copy className="size-3 opacity-70" />
          </button>
          <Badge tone={isAppt ? 'info' : 'success'} size="sm">
            {isAppt ? 'Appointment' : 'Walk-in'}
          </Badge>
          {(!isAppt || visit.currentState !== 'SCHEDULED') && <StatusBadge status={visit.currentState} size="sm" />}
          {recentlyCalled && !closed && !inService && <StatusBadge status="CALLED" size="sm" />}
          {triage && (
            <Badge tone={triage.tone} variant={triage.variant} size="sm" className="font-bold">
              {triage.label}
            </Badge>
          )}
          {payChip && (
            <Badge tone={payChip.tone} size="sm" dot>
              {payChip.label}
            </Badge>
          )}
          {late && !closed && (
            <Badge tone="warning" size="sm" title={`Expected at ${late.timeStr}`}>
              Late ~{late.minsOverdue}m
            </Badge>
          )}
          {visit.metadata?.whatsappDeliveryFailed && (
            <Badge
              tone="danger"
              size="sm"
              title={`WhatsApp delivery failed: ${visit.metadata?.whatsappError || 'Unreachable phone or rate limited'}`}
            >
              WhatsApp failed
            </Badge>
          )}
        </div>

        {picked && (
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="w-fit cursor-pointer text-xs font-semibold text-primary hover:underline"
          >
            ← Back to the current visit
          </button>
        )}

        {tabs.length > 1 && (
          <div role="tablist" aria-label="Visit sections" className="-mb-px flex gap-1 overflow-x-auto pt-1 no-scrollbar">
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                id={`visit-tab-${t}`}
                aria-selected={activeTab === t}
                aria-controls="visit-tabpanel"
                onClick={() => setTab(t)}
                className={cn(
                  'min-h-9 shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors',
                  activeTab === t
                    ? 'bg-primary/10 text-primary'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
                )}
              >
                {TAB_LABELS[t]}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Body */}
      <div
        id="visit-tabpanel"
        role="tabpanel"
        aria-labelledby={`visit-tab-${activeTab}`}
        className="min-h-0 flex-1 overflow-y-auto p-4"
      >
        {activeTab === 'flow' && (
          <div className="flex flex-col gap-5">
            {hasSteps && <JourneyTab {...tabProps} />}
            <OverviewTab {...tabProps} />
          </div>
        )}
        {activeTab === 'billing' && <BillingTab {...tabProps} />}
        {activeTab === 'messages' && <MessagesTab {...tabProps} />}
        {activeTab === 'history' && (
          <div className="flex flex-col gap-5">
            <HistoryTab {...tabProps} />
            {showClinical && <ClinicalTab {...tabProps} />}
            {customerId && (
              <CustomerPanel
                customerId={customerId}
                currentVisitId={visit.id}
                onOpenVisit={(v) => {
                  setPicked(v);
                  setTab('flow');
                }}
                onErased={onClose}
              />
            )}
          </div>
        )}
      </div>

      {/* Actions: ⋯ · Announce · the one next step */}
      <footer className="shrink-0 border-t border-border bg-card p-3">
        {closed ? (
          <p className="py-1.5 text-center text-sm font-semibold text-on-surface-variant">
            {visit.currentState === 'COMPLETED'
              ? 'Visit completed'
              : visit.currentState === 'CANCELLED' || visit.currentState === 'REJECTED'
                ? 'Visit cancelled'
                : 'Marked as no-show'}
          </p>
        ) : (
          <div className="flex items-center gap-2">
            <MoreActions visit={visit} controller={ctl} />
            {!pureAppt && (
              <Button
                variant="outline"
                size="sm"
                loading={ctl.callingId === visit.id}
                onClick={() => ctl.call(visit)}
                title="Announce on the TV and WhatsApp"
              >
                <Megaphone className="size-4" />
                Announce
              </Button>
            )}
            {primary.kind !== 'none' && (
              <Button
                className="ml-auto max-w-[60%]"
                size="sm"
                variant={primary.kind === 'complete' ? 'success' : 'default'}
                loading={ctl.startingId === visit.id || ctl.completingId === visit.id}
                onClick={() => ctl.runPrimary(visit)}
                title={primary.needsScan ? 'This stage asks for a QR scan' : undefined}
              >
                <span className="truncate">{primary.label}</span>
              </Button>
            )}
          </div>
        )}
      </footer>
    </>,
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close details" aria-label="Close details">
      <X className="size-4" />
    </Button>
  );
}

/** Docked column (`pane`) or slide-over (`sheet`). */
function SheetShell({
  layout,
  onClose,
  children,
}: {
  layout: 'pane' | 'sheet';
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (layout === 'pane') {
    return (
      <aside
        aria-label="Visit details"
        className="flex h-full min-h-0 w-full flex-col overflow-hidden border-l border-border bg-card md:w-96 md:shrink-0 lg:w-[26rem] xl:w-[30rem]"
      >
        {children}
      </aside>
    );
  }
  return (
    <>
      <div
        aria-hidden
        className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm animate-in fade-in dark:bg-black/80"
        onClick={onClose}
      />
      <aside
        aria-label="Visit details"
        className="fixed inset-y-0 right-0 z-[90] flex w-full flex-col overflow-hidden border-l border-border bg-card shadow-2xl animate-in slide-in-from-right-8 duration-300 sm:max-w-md"
      >
        {children}
      </aside>
    </>
  );
}
