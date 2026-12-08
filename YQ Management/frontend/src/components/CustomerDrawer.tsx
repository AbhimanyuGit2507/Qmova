import React from 'react';
import {
  X,
  Phone,
  Mail,
  Calendar,
  Hash,
  User,
  MessageSquare,
  ShieldAlert,
  FileText,
  Loader2,
  Clock,
  MapPin,
  CheckCircle2,
  Star,
  ArrowUpRight,
} from 'lucide-react';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../lib/api';
import { VisitDrawer } from './VisitDrawer';
import { useAuth } from './AuthContext';
import { CustomerTimeline } from './customers/CustomerTimeline';
import { CustomerDataSection } from './customers/CustomerDataSection';
import { Badge, Button, Tabs, Textarea } from '@/components/ui';
import { cn } from '@/lib/utils';

interface CustomerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  customerId: string | null;
  onOpenPayments?: (searchQuery?: string) => void;
}

export function CustomerDrawer({ isOpen, onClose, customerId, onOpenPayments }: CustomerDrawerProps) {
  const [selectedVisit, setSelectedVisit] = React.useState<AnyFixMe>(null);
  const [renderTime] = React.useState(() => Date.now());
  const queryClient = useQueryClient();
  const [notes, setNotes] = React.useState('');
  const [tabState, setTabState] = React.useState<{ id: string | null; tab: 'overview' | 'timeline' }>({
    id: customerId,
    tab: 'overview',
  });
  const tab = tabState.id === customerId ? tabState.tab : 'overview';
  const setTab = (t: 'overview' | 'timeline') => setTabState({ id: customerId, tab: t });
  const { user } = useAuth();
  const canManageData = user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const { data: customer, isLoading } = useQuery({
    queryKey: ['customer', customerId],
    queryFn: () => {
      if (!customerId) return null;
      return fetchApi(`/customer/${customerId}`);
    },
    enabled: !!customerId && isOpen,
  });

  React.useEffect(() => {
    if (customer?.notes) setNotes(customer.notes);
    else setNotes('');
  }, [customer]);

  const updateMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi(`/customer/${customerId}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer', customerId] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Customer profile updated');
    },
    onError: () => toast.error('Failed to update customer'),
  });

  const toggleBlock = () => updateMutation.mutate({ isBlocked: !customer?.isBlocked });
  const saveNotes = () => {
    if (notes !== (customer?.notes || '')) {
      updateMutation.mutate({ notes });
    }
  };

  if (!isOpen) return null;

  const latestVisit = customer?.visits?.[0];
  const age =
    customer?.age ||
    latestVisit?.metadata?.age ||
    latestVisit?.formResponses?.age ||
    '—';
  const gender =
    customer?.gender ||
    latestVisit?.metadata?.gender ||
    latestVisit?.formResponses?.gender ||
    '—';
  const preferredLocation =
    latestVisit?.queue?.location?.name ||
    latestVisit?.location?.name ||
    '—';

  return (
    <>
      <div
        className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm transition-opacity animate-in fade-in"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 z-[90] flex w-full max-w-md flex-col border-l border-border bg-card shadow-2xl transition-transform duration-300 ease-in-out">
        {/* Top Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-on-surface">Customer Details</h2>
            {customer?.phone && (
              <span className="flex items-center gap-1 font-mono text-xs tabular-nums text-on-surface-variant">
                <span>{customer.phone}</span>
                <a
                  href={`https://wa.me/${customer.phone.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center text-emerald-600 hover:text-emerald-500"
                  title="Open WhatsApp chat"
                >
                  <MessageSquare className="size-3.5" />
                </a>
              </span>
            )}
          </div>
          <Button type="button" variant="ghost" size="icon-xs" onClick={onClose} title="Close customer details" aria-label="Close customer details">
            <X className="size-4" />
          </Button>
        </div>

        {/* Tabs */}
        <div className="shrink-0 border-b border-border px-4 pt-2">
          <Tabs<'overview' | 'timeline'>
            variant="underline"
            value={tab}
            onChange={setTab}
            aria-label="Customer sections"
            items={[
              { id: 'overview', label: 'Overview' },
              { id: 'timeline', label: 'Timeline' },
            ]}
          />
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isLoading || !customer ? (
            <div className="flex flex-col items-center justify-center gap-2 p-8 text-center text-sm text-on-surface-variant">
              <Loader2 className="size-5 animate-spin text-primary" />
              <span>Loading customer profile...</span>
            </div>
          ) : tab === 'timeline' ? (
            <CustomerTimeline customerId={customer.id} />
          ) : (
            <div className="flex flex-col gap-4 p-4">
              {customer.isBlocked && (
                <div className="flex items-center justify-center gap-1.5 rounded-xl border border-danger/30 bg-danger-soft p-2.5 text-xs font-semibold uppercase tracking-wide text-danger">
                  <ShieldAlert className="size-4" /> Blocked from booking
                </div>
              )}

              {/* Profile Card */}
              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <div className="mb-4 flex items-center gap-3.5">
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-lg font-bold text-primary">
                    {customer.name?.charAt(0).toUpperCase() || <User className="size-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base font-semibold text-on-surface">
                      {customer.name || 'Unknown Customer'}
                    </h3>
                    {customer.phone && (
                      <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs tabular-nums text-on-surface-variant">
                        <Phone className="size-3.5 shrink-0" />
                        <span>{customer.phone}</span>
                      </p>
                    )}
                    {customer.email && (
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-on-surface-variant">
                        <Mail className="size-3.5 shrink-0" />
                        <span className="truncate">{customer.email}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex gap-2">
                  {customer.phone && (
                    <a
                      href={`https://wa.me/${customer.phone.replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-600 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400"
                    >
                      <MessageSquare className="size-3.5" /> WhatsApp
                    </a>
                  )}
                  {customer.email && (
                    <a
                      href={`mailto:${customer.email}`}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
                    >
                      <Mail className="size-3.5" /> Email
                    </a>
                  )}
                  <Button
                    type="button"
                    variant={customer.isBlocked ? 'destructive-soft' : 'outline'}
                    size="sm"
                    className="flex-1"
                    onClick={toggleBlock}
                    disabled={updateMutation.isPending}
                  >
                    <ShieldAlert className="size-3.5" />
                    {customer.isBlocked ? 'Unblock Customer' : 'Block Customer'}
                  </Button>
                </div>

                {/* Customer Details Metrics */}
                {(() => {
                  const allCustomerPayments = (customer.visits || []).flatMap((v: AnyFixMe) => v.bookingPayments || []);
                  const totalPaidCents = allCustomerPayments
                    .filter((p: AnyFixMe) => p.status === 'SUCCEEDED')
                    .reduce((sum: number, p: AnyFixMe) => sum + (p.amount || 0), 0);
                  const firstPaid = allCustomerPayments.find((p: AnyFixMe) => p.status === 'SUCCEEDED');
                  const currency = firstPaid?.currency || 'ZAR';

                  return (
                    <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      <div className="rounded-lg border border-border bg-card p-3">
                        <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                          Age
                        </div>
                        <div className="text-sm font-semibold capitalize text-on-surface">
                          {age !== '—' ? `${age} yrs` : '—'}
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-card p-3">
                        <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                          Gender
                        </div>
                        <div className="text-sm font-semibold capitalize text-on-surface">{gender}</div>
                      </div>

                      <div className="rounded-lg border border-border bg-card p-3">
                        <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                          Total Visits
                        </div>
                        <div className="text-sm font-semibold tabular-nums text-on-surface">
                          {customer.visits?.length || 0}
                        </div>
                      </div>

                      <div className="col-span-2 rounded-lg border border-border bg-card p-3 sm:col-span-1">
                        <div className="mb-0.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-success">
                          <span>Total Paid</span>
                          {onOpenPayments && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenPayments(customer.name || customer.phone || '');
                              }}
                              className="flex cursor-pointer items-center gap-0.5 text-[10px] font-semibold text-primary hover:underline"
                              title="View all payments in Payments tab"
                            >
                              View <ArrowUpRight className="size-3" />
                            </button>
                          )}
                        </div>
                        <div className="font-mono text-sm font-semibold tabular-nums text-success">
                          {totalPaidCents > 0
                            ? new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(totalPaidCents / 100)
                            : '—'}
                        </div>
                      </div>

                      <div className="col-span-2 rounded-lg border border-border bg-card p-3">
                        <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                          <MapPin className="size-3" /> Location
                        </div>
                        <div className="truncate text-xs font-semibold text-on-surface" title={preferredLocation}>
                          {preferredLocation}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Past Visits Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface">
                    <Calendar className="size-3.5 text-on-surface-variant" />
                    Past Visits
                  </h3>
                  <span className="text-[11px] font-medium tabular-nums text-on-surface-variant">
                    {customer.visits?.length || 0} total
                  </span>
                </div>

                <div className="space-y-2.5">
                  {!customer.visits || customer.visits.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center text-xs text-on-surface-variant">
                      No visits recorded for this customer.
                    </div>
                  ) : (
                    customer.visits.map((v: AnyFixMe) => {
                      const startTime = v.serviceStart || v.waitingStart || v.checkInTime || v.createdAt;
                      const endTime = v.completedAt || v.serviceEnd;

                      let actualServiceStart = v.serviceStart;
                      if (Array.isArray(v.steps) && v.steps.length > 0) {
                        const actSteps = v.steps
                          .filter((s: AnyFixMe) => s.activatedAt)
                          .sort(
                            (a: AnyFixMe, b: AnyFixMe) =>
                              new Date(a.activatedAt).getTime() - new Date(b.activatedAt).getTime(),
                          );
                        if (actSteps.length > 0) actualServiceStart = actSteps[0].activatedAt;
                      }

                      let durationDisplay = '—';
                      if (v.completedAt && (actualServiceStart || v.serviceStart)) {
                        const startMs = new Date(actualServiceStart || v.serviceStart).getTime();
                        const endMs = new Date(v.completedAt).getTime();
                        const mins = Math.max(0, Math.round((endMs - startMs) / 60000));
                        durationDisplay = `${mins} mins`;
                      } else if (v.currentState === 'IN_SERVICE' && (actualServiceStart || v.serviceStart)) {
                        const elapsed = Math.max(
                          0,
                          Math.round((Date.now() - new Date(actualServiceStart || v.serviceStart).getTime()) / 60000),
                        );
                        durationDisplay = `${elapsed}m (in service)`;
                      } else if (v.service?.expectedDuration) {
                        durationDisplay = `~${v.service.expectedDuration} mins (est.)`;
                      }

                      const paid = v.bookingPayments?.find((p: AnyFixMe) => p.status === 'SUCCEEDED');
                      const isVisitActive = ['WAITING', 'CALLED', 'CHECKED_IN', 'IN_SERVICE', 'SCHEDULED'].includes(
                        v.currentState,
                      );
                      const due =
                        isVisitActive &&
                        !paid &&
                        (Boolean(v.isPayAtCounter) ||
                          v.bookingPayments?.some((p: AnyFixMe) => p.status === 'PENDING' && p.method !== 'CARD'));
                      const currency = paid?.currency || v.service?.priceCurrency || 'ZAR';
                      const statusTone =
                        v.currentState === 'COMPLETED'
                          ? 'success'
                          : v.currentState === 'MISSED' || v.currentState === 'NO_SHOW'
                          ? 'warning'
                          : v.currentState === 'CANCELLED'
                          ? 'danger'
                          : 'info';

                      return (
                        <div
                          key={v.id}
                          onClick={() => setSelectedVisit(v)}
                          className="relative cursor-pointer overflow-hidden rounded-xl border border-border bg-card p-3.5 shadow-xs transition-colors hover:border-primary/40"
                        >
                          <div
                            className={cn(
                              'absolute left-0 top-0 h-full w-1',
                              v.currentState === 'COMPLETED'
                                ? 'bg-emerald-500'
                                : v.currentState === 'MISSED' || v.currentState === 'NO_SHOW'
                                ? 'bg-amber-500'
                                : v.currentState === 'CANCELLED'
                                ? 'bg-rose-500'
                                : v.currentState === 'IN_SERVICE'
                                ? 'bg-sky-500'
                                : 'bg-primary',
                            )}
                          />

                          <div className="pl-2">
                            <div className="mb-1.5 flex items-start justify-between gap-2">
                              <span className="truncate text-xs font-semibold text-on-surface">
                                {v.service?.name || 'General Service'}
                              </span>
                              <div className="flex shrink-0 items-center gap-1">
                                {paid && (
                                  <div className="flex items-center gap-1">
                                    <Badge tone="success" size="sm" className="tabular-nums">
                                      Paid {currency} {(paid.amount / 100).toFixed(2)}
                                    </Badge>
                                    {v.visitInvoice && (
                                      <Badge tone="neutral" size="sm" className="font-mono">
                                        {v.visitInvoice.invoiceNumber}
                                      </Badge>
                                    )}
                                    {onOpenPayments && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onClose();
                                          onOpenPayments(v.displayId || v.customer?.name || v.id);
                                        }}
                                        className="flex cursor-pointer items-center gap-0.5 rounded border border-primary/25 bg-info-soft px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:underline"
                                        title="View payment record details in Payments page"
                                      >
                                        View <ArrowUpRight className="size-2.5" />
                                      </button>
                                    )}
                                  </div>
                                )}
                                {due && (
                                  <Badge tone="warning" size="sm">
                                    Payment Due
                                  </Badge>
                                )}
                                <Badge tone={statusTone} size="sm">
                                  {v.currentState.replace(/_/g, ' ')}
                                </Badge>
                              </div>
                            </div>

                            <div className="mb-2 flex items-center gap-1 truncate text-[11px] text-on-surface-variant">
                              <Hash className="size-3 shrink-0" />
                              <span className="truncate">
                                Queue: {v.queue?.name || 'General'}
                                {v.queue?.location?.name || v.location?.name
                                  ? ` (${v.queue?.location?.name || v.location?.name})`
                                  : ''}
                              </span>
                            </div>

                            <div className="space-y-1 rounded-lg border border-border bg-muted/40 p-2 text-[11px]">
                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1 text-on-surface-variant">
                                  <Clock className="size-3" /> Duration:
                                </span>
                                <span className="font-mono font-semibold tabular-nums text-on-surface">
                                  {durationDisplay}
                                </span>
                              </div>
                              <div className="flex items-center justify-between border-t border-border/60 pt-1 text-on-surface-variant">
                                <span>
                                  Start:{' '}
                                  <strong className="font-mono tabular-nums text-on-surface">
                                    {startTime
                                      ? new Date(startTime).toLocaleTimeString([], {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })
                                      : '—'}
                                  </strong>
                                </span>
                                <span>
                                  End:{' '}
                                  <strong className="font-mono tabular-nums text-on-surface">
                                    {endTime
                                      ? new Date(endTime).toLocaleTimeString([], {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })
                                      : v.currentState === 'IN_SERVICE'
                                      ? 'Active'
                                      : '—'}
                                  </strong>
                                </span>
                              </div>
                            </div>

                            <div className="mt-1.5 flex items-center gap-1 text-[10px] text-on-surface-variant">
                              <Calendar className="size-3" />
                              {v.scheduledTime
                                ? `Booked for ${new Date(v.scheduledTime).toLocaleDateString()} at ${new Date(v.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                : `Created on ${new Date(v.createdAt).toLocaleDateString()} at ${new Date(v.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                            </div>

                            {v.rating !== null && v.rating !== undefined && (
                              <div className="mt-2 space-y-0.5 rounded-lg border border-amber-500/25 bg-amber-500/10 p-2 text-[11px]">
                                <div className="flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                                  <Star className="size-3.5 fill-amber-400 text-amber-500" />
                                  Rated {v.rating} / 5
                                </div>
                                {v.feedbackText && (
                                  <p className="border-l-2 border-amber-400 pl-1.5 text-[11px] italic text-on-surface">
                                    &ldquo;{v.feedbackText}&rdquo;
                                  </p>
                                )}
                              </div>
                            )}

                            {Array.isArray(v.steps) && v.steps.length > 0 && (
                              <div className="mt-2.5 border-t border-border/70 pt-2">
                                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-on-surface">
                                  <span className="flex items-center gap-1">
                                    <CheckCircle2 className="size-3.5 text-primary" />
                                    Stage Details ({v.steps.filter((s: AnyFixMe) => s.status === 'DONE').length}/{v.steps.length} completed)
                                  </span>
                                </div>
                                <div className="space-y-1.5">
                                  {v.steps.map((st: AnyFixMe, sIdx: number) => {
                                    const isDone = st.status === 'DONE';
                                    const isActive = st.status === 'ACTIVE';
                                    const startTs = st.activatedAt || st.unlockedAt;
                                    const endTs = st.completedAt;
                                    let durationText = '—';
                                    if (startTs && endTs) {
                                      const diffM = Math.max(
                                        1,
                                        Math.round((new Date(endTs).getTime() - new Date(startTs).getTime()) / 60000),
                                      );
                                      durationText = `${diffM}m`;
                                    } else if (isActive && startTs) {
                                      const diffM = Math.max(
                                        1,
                                        Math.round((renderTime - new Date(startTs).getTime()) / 60000),
                                      );
                                      durationText = `${diffM}m elapsed`;
                                    }
                                    const allowedM = st.templateStep?.expectedDuration;
                                    const isOverdue =
                                      allowedM &&
                                      startTs &&
                                      endTs &&
                                      new Date(endTs).getTime() - new Date(startTs).getTime() > allowedM * 60000;

                                    return (
                                      <div
                                        key={st.id || sIdx}
                                        className="rounded-lg border border-border/70 bg-muted/40 p-1.5 text-[10px]"
                                      >
                                        <div className="flex items-center justify-between gap-1">
                                          <span className="truncate font-semibold text-on-surface">
                                            {sIdx + 1}. {st.name}
                                          </span>
                                          <Badge
                                            tone={isDone ? 'success' : isActive ? 'warning' : 'neutral'}
                                            size="sm"
                                          >
                                            {st.status}
                                          </Badge>
                                        </div>
                                        <div className="mt-0.5 flex items-center justify-between font-mono text-[9px] tabular-nums text-on-surface-variant">
                                          <span>
                                            {startTs
                                              ? `Started: ${new Date(startTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                              : 'Waiting'}
                                            {endTs
                                              ? ` → Done: ${new Date(endTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                              : ''}
                                          </span>
                                          <span className={cn('font-semibold', isOverdue && 'font-bold text-danger')}>
                                            {durationText} {allowedM ? `(${allowedM}m allowed)` : ''}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Private Notes Section */}
              <div className="mt-2 rounded-xl border border-warning/30 bg-warning-soft/40 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-warning">
                    <FileText className="size-3.5" />
                    Private Notes
                  </h3>
                  {updateMutation.isPending && (
                    <span className="flex items-center gap-1 text-[10px] text-warning">
                      <Loader2 className="size-3 animate-spin" /> Saving...
                    </span>
                  )}
                </div>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onBlur={saveNotes}
                  placeholder="Add internal notes about this customer (allergies, special requirements, history)..."
                  rows={3}
                  className="bg-card text-xs"
                />
                <p className="mt-1.5 text-[10px] text-on-surface-variant">
                  Notes are private to staff and auto-save on blur.
                </p>
              </div>

              {canManageData && (
                <CustomerDataSection
                  customerId={customer.id}
                  name={customer.name}
                  phone={customer.phone}
                  erased={!!customer.erasedAt}
                  onErased={onClose}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {selectedVisit && (
        <VisitDrawer
          isOpen={!!selectedVisit}
          onClose={() => setSelectedVisit(null)}
          visit={selectedVisit}
        />
      )}
    </>
  );
}
