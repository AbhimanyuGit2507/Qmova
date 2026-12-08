import React, { useState } from 'react';
import Link from 'next/link';
import {
  X,
  Phone,
  Mail,
  Calendar,
  User,
  ShieldAlert,
  Loader2,
  Clock,
  MapPin,
  CheckCircle2,
  Star,
  ExternalLink,
  Copy,
  Edit3,
  Save,
  RefreshCw,
  Ticket,
  ChevronDown,
  ChevronUp,
  Check,
  History,
  CreditCard,
  Plus,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../lib/api';
import { toast } from 'sonner';
import { Badge, Button, Input, Tabs, Textarea } from '@/components/ui';
import { cn } from '@/lib/utils';

interface CustomerDossierSidebarProps {
  phone: string;
  onClose: () => void;
  onOpenCustomerDrawer?: (customerId: string) => void;
  onInspectVisit?: (visit: AnyFixMe) => void;
}

export function CustomerDossierSidebar({
  phone,
  onClose,
  onOpenCustomerDrawer,
  onInspectVisit,
}: CustomerDossierSidebarProps) {
  const queryClient = useQueryClient();

  // ── Dossier Query ────────────────────────────────────────────────────────
  const {
    data: dossier,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['inbox-dossier', phone],
    queryFn: () => fetchApi<AnyFixMe>(`/messages/inbox/${phone}/dossier`),
    enabled: !!phone,
    staleTime: 10000,
  });

  // ── State for Contact Editing ───────────────────────────────────────────
  const customer = dossier?.customer;
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');

  const startEditing = () => {
    setEditName(customer?.name || '');
    setEditEmail(customer?.email || '');
    setIsEditingContact(true);
  };

  // ── State for Staff Notes ───────────────────────────────────────────────
  const [localNotes, setLocalNotes] = useState<string | null>(null);
  const notes = localNotes !== null ? localNotes : (customer?.notes || '');
  const [isSavingNotes, setIsSavingNotes] = useState(false);

  // ── State for History Filter & Accordions ───────────────────────────────
  const [historyFilter, setHistoryFilter] = useState<'all' | 'visits' | 'appointments'>('all');
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(true);
  const [isReviewsExpanded, setIsReviewsExpanded] = useState(true);

  // ── Customer Update Mutation ────────────────────────────────────────────
  const updateCustomerMutation = useMutation({
    mutationFn: (body: {
      name?: string;
      email?: string;
      notes?: string;
      isVip?: boolean;
      isBlocked?: boolean;
    }) =>
      fetchApi(`/messages/inbox/${phone}/customer`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inbox-dossier', phone] });
      queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
      toast.success('Customer details updated');
      setIsEditingContact(false);
      setLocalNotes(null);
    },
    onError: () => {
      toast.error('Failed to update customer');
    },
  });

  // ── Send Payment Link Mutation ──────────────────────────────────────────
  const sendPaymentLinkMutation = useMutation({
    mutationFn: (body: { visitId: string; visitStepId?: string }) =>
      fetchApi(`/messages/inbox/${phone}/payment-link`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inbox-messages', phone] });
      toast.success('💳 Payment link sent to customer via WhatsApp');
    },
    onError: () => {
      toast.error('Failed to send payment link');
    },
  });

  const handleSaveContact = () => {
    updateCustomerMutation.mutate({
      name: editName.trim() || undefined,
      email: editEmail.trim() || undefined,
    });
  };


  const handleToggleBlock = () => {
    const newBlocked = !dossier?.customer?.isBlocked;
    updateCustomerMutation.mutate({ isBlocked: newBlocked });
  };

  const handleSaveNotes = async () => {
    setIsSavingNotes(true);
    try {
      await updateCustomerMutation.mutateAsync({ notes });
      toast.success('Staff notes saved');
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleCopyPhone = () => {
    if (!phone) return;
    navigator.clipboard.writeText(phone);
    setCopiedPhone(true);
    toast.success('Phone copied to clipboard');
    setTimeout(() => setCopiedPhone(false), 2000);
  };

  // ── Helpers ─────────────────────────────────────────────────────────────
  const stats = dossier?.stats;
  const activeTicket = dossier?.activeTicket;
  const activePaymentStep = activeTicket?.rawVisit?.visitSteps?.find(
    (s: AnyFixMe) =>
      (s.type === 'PAYMENT' || s.templateStep?.type === 'PAYMENT') &&
      s.paymentStatus !== 'PAID' &&
      s.status !== 'COMPLETED'
  );
  const upcomingAppointments = dossier?.upcomingAppointments || [];
  const pastBookings = dossier?.pastBookings || [];
  const reviews = dossier?.reviews || [];
  const conversationMeta = dossier?.conversationMeta;

  const displayName = customer?.name || 'Anonymous Visitor';
  const initial = displayName.trim().charAt(0).toUpperCase() || 'U';

  const formatCurrency = (amountCents?: number, curr: string = 'ZAR') => {
    if (amountCents === undefined || amountCents === null || amountCents <= 0) return '—';
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: curr || 'ZAR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amountCents / 100);
    } catch {
      return `${curr || 'ZAR'} ${(amountCents / 100).toFixed(2)}`;
    }
  };

  const formatDate = (dateStr?: string | Date | null) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatTime = (dateStr?: string | Date | null) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const filteredBookings = pastBookings.filter((b: AnyFixMe) => {
    if (historyFilter === 'visits') return b.bookingType === 'VISIT';
    if (historyFilter === 'appointments') return b.bookingType === 'APPOINTMENT';
    return true;
  });

  return (
    <div className="flex h-full min-h-0 w-80 shrink-0 flex-col overflow-hidden border-l border-border bg-card text-on-surface lg:w-88">
      {/* ── Top Header Bar ─────────────────────────────────────────────────── */}
      <div className="flex shrink-0 items-center justify-between border-b border-border bg-muted/40 px-3.5 py-3">
        <div className="flex items-center gap-2">
          <User className="size-4 text-primary" />
          <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            Customer Dossier
          </h4>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => refetch()}
            title="Refresh Dossier"
            aria-label="Refresh Dossier"
          >
            <RefreshCw className={`size-3.5 ${isRefetching ? 'animate-spin text-primary' : ''}`} />
          </Button>
          {customer?.id && onOpenCustomerDrawer && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onOpenCustomerDrawer(customer.id)}
              title="Open Full Customer CRM Drawer"
              aria-label="Open Full Customer CRM Drawer"
            >
              <ExternalLink className="size-3.5" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            title="Collapse Sidebar"
            aria-label="Collapse Sidebar"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      {/* ── Scrollable Body ─────────────────────────────────────────────────── */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-2 p-8 text-center text-xs text-on-surface-variant">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span>Loading customer details...</span>
          </div>
        ) : (
          <>
            {/* ── Blocked Alert Banner ────────────────────────────────────── */}
            {customer?.isBlocked && (
              <div className="flex items-center justify-between gap-1.5 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">
                <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide">
                  <ShieldAlert className="size-4 shrink-0" /> Blocked Client
                </span>
                <button
                  type="button"
                  onClick={handleToggleBlock}
                  className="cursor-pointer text-[10px] underline hover:no-underline"
                >
                  Unblock
                </button>
              </div>
            )}

            {/* ── Identity & Contact Card ─────────────────────────────────── */}
            <div className="relative rounded-xl border border-border bg-muted/30 p-4">
              <div className="flex items-start gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-sm font-bold text-primary">
                  {initial}
                </div>

                <div className="min-w-0 flex-1">
                  {isEditingContact ? (
                    <div className="space-y-2">
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                          Name
                        </label>
                        <Input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Customer Name"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                          Email
                        </label>
                        <Input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          placeholder="client@example.com"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="flex gap-2 pt-1">
                        <Button
                          type="button"
                          size="xs"
                          className="flex-1"
                          onClick={handleSaveContact}
                          loading={updateCustomerMutation.isPending}
                        >
                          <Save className="size-3" />
                          Save
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setIsEditingContact(false)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <h3 className="truncate text-sm font-semibold text-on-surface">
                          {displayName}
                        </h3>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={startEditing}
                          title="Edit Customer Info"
                          aria-label="Edit Customer Info"
                        >
                          <Edit3 className="size-3.5" />
                        </Button>
                      </div>

                      <div className="mt-1 flex items-center gap-1.5 font-mono text-xs tabular-nums text-on-surface-variant">
                        <Phone className="size-3 shrink-0" />
                        <span className="truncate">{phone}</span>
                        <button
                          type="button"
                          onClick={handleCopyPhone}
                          className="cursor-pointer p-0.5 text-on-surface-variant transition-colors hover:text-primary"
                          title="Copy phone"
                          aria-label="Copy phone"
                        >
                          {copiedPhone ? (
                            <Check className="size-3 text-success" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                        </button>
                      </div>

                      {customer?.email ? (
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-on-surface-variant">
                          <Mail className="size-3 shrink-0" />
                          <span className="truncate">{customer.email}</span>
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={startEditing}
                          className="mt-0.5 block cursor-pointer text-[11px] font-medium text-primary hover:underline"
                        >
                          + Add Email
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Badges Bar */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3">
                {(stats?.totalBookings || 0) > 1 ? (
                  <Badge tone="success" size="sm">
                    Repeat Client ({stats.totalBookings}x)
                  </Badge>
                ) : (
                  <Badge tone="info" size="sm">
                    New Prospect
                  </Badge>
                )}

                {customer && (
                  <button
                    type="button"
                    onClick={handleToggleBlock}
                    className={cn(
                      'cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors',
                      customer.isBlocked
                        ? 'bg-danger text-white'
                        : 'text-on-surface-variant hover:bg-danger-soft hover:text-danger',
                    )}
                  >
                    {customer.isBlocked ? 'Blocked' : 'Block'}
                  </button>
                )}
              </div>

              {/* Quick Actions Call / CRM */}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <a
                  href={`tel:${phone}`}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-on-surface transition-colors hover:bg-muted"
                >
                  <Phone className="size-3.5 text-primary" />
                  Call Customer
                </a>

                {customer?.id && onOpenCustomerDrawer ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8"
                    onClick={() => onOpenCustomerDrawer(customer.id)}
                  >
                    <ExternalLink className="size-3.5" />
                    Open CRM
                  </Button>
                ) : (
                  <Button type="button" size="sm" className="h-8" onClick={startEditing}>
                    <User className="size-3.5" />
                    Save Contact
                  </Button>
                )}
              </div>
            </div>

            {/* ── Active Ticket Today Status Card ─────────────────────────── */}
            {activeTicket ? (
              <div className="space-y-2 rounded-xl border border-primary/25 bg-info-soft/50 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
                    <Ticket className="size-3" /> Active Queue Ticket
                  </span>
                  <Badge tone="info" variant="solid" size="sm">
                    {activeTicket.currentState}
                  </Badge>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-xl font-bold tabular-nums text-on-surface">
                    #{activeTicket.displayId}
                  </span>
                  <span className="text-xs font-medium text-on-surface-variant">
                    {activeTicket.serviceName}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-primary/15 pt-1.5 text-[11px] text-on-surface-variant">
                  <span>{activeTicket.queueName} · {activeTicket.locationName}</span>
                  {onInspectVisit && (
                    <button
                      type="button"
                      onClick={() => onInspectVisit(activeTicket.rawVisit)}
                      className="flex cursor-pointer items-center gap-0.5 font-semibold text-primary hover:underline"
                    >
                      View Ticket <ExternalLink className="size-3" />
                    </button>
                  )}
                </div>

                {activePaymentStep ? (
                  <div className="flex flex-col gap-1.5 border-t border-primary/20 pt-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-success">
                      <span className="flex items-center gap-1.5">
                        <CreditCard className="size-3.5" />
                        Payment Required
                      </span>
                      {activePaymentStep.amountCharged && (
                        <span className="font-mono tabular-nums">
                          R{(activePaymentStep.amountCharged / 100).toFixed(2)}
                        </span>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="success"
                      size="xs"
                      block
                      loading={sendPaymentLinkMutation.isPending}
                      onClick={() =>
                        sendPaymentLinkMutation.mutate({
                          visitId: activeTicket.id,
                          visitStepId: activePaymentStep.id,
                        })
                      }
                    >
                      <CreditCard className="size-3.5" />
                      Send Payment Link via WhatsApp
                    </Button>
                  </div>
                ) : (
                  <div className="border-t border-primary/15 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      block
                      loading={sendPaymentLinkMutation.isPending}
                      onClick={() =>
                        sendPaymentLinkMutation.mutate({
                          visitId: activeTicket.id,
                        })
                      }
                    >
                      <CreditCard className="size-3.5" />
                      Send Payment Link via WhatsApp
                    </Button>
                  </div>
                )}
              </div>
            ) : upcomingAppointments.length > 0 ? (
              <div className="space-y-1.5 rounded-xl border border-primary/25 bg-info-soft/50 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
                    <Calendar className="size-3" /> Upcoming Appointment
                  </span>
                  <Badge tone="info" variant="solid" size="sm">
                    {upcomingAppointments[0].status}
                  </Badge>
                </div>
                <p className="text-xs font-semibold text-on-surface">
                  {upcomingAppointments[0].serviceName}
                </p>
                <p className="flex items-center gap-1 font-mono text-[11px] tabular-nums text-on-surface-variant">
                  <Clock className="size-3" />
                  {formatDate(upcomingAppointments[0].scheduledStart)} at {formatTime(upcomingAppointments[0].scheduledStart)}
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-on-surface-variant">
                    <Ticket className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface">No Active Ticket Today</p>
                    <p className="text-[10px] text-on-surface-variant">Customer is not currently queued.</p>
                  </div>
                </div>
                <Link href={`/dashboard/service-desk?new=true&phone=${encodeURIComponent(phone)}&name=${encodeURIComponent(customer?.name || '')}`}>
                  <Button type="button" size="xs" title="Queue or book this customer now">
                    <Plus className="size-3.5" />
                    Queue
                  </Button>
                </Link>
              </div>
            )}

            {/* ── 4 Insight Metric Tiles ──────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-border bg-card p-3">
                <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  <History className="size-3" /> Total Visits
                </div>
                <div className="font-mono text-base font-semibold tabular-nums text-on-surface">
                  {stats?.totalVisits || stats?.totalBookings || 0}
                </div>
                <div className="mt-0.5 truncate text-[10px] text-on-surface-variant">
                  {stats?.completedCount !== undefined
                    ? `${stats.completedCount} Attended (${stats?.reliabilityRate ?? 0}%)`
                    : `${stats?.totalVisits || 0} Total`}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-card p-3">
                <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-success">
                  <CheckCircle2 className="size-3" /> Total Spent
                </div>
                <div className="font-mono text-base font-semibold tabular-nums text-success">
                  {formatCurrency(stats?.totalSpent, stats?.currency)}
                </div>
                <div className="mt-0.5 truncate text-[10px] text-on-surface-variant">
                  {stats?.paidCount !== undefined ? `${stats.paidCount} Paid Visits` : 'Lifetime Spend'}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-card p-3">
                <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-500">
                  <Star className="size-3 fill-current" /> Rating
                </div>
                <div className="flex items-baseline gap-1 font-mono text-base font-semibold tabular-nums text-amber-500">
                  {stats?.avgRating ? `${stats.avgRating}` : '—'}
                  {stats?.avgRating && <span className="font-sans text-[10px] font-normal text-on-surface-variant">/ 5.0</span>}
                </div>
                <div className="mt-0.5 text-[10px] text-on-surface-variant">
                  {stats?.totalReviews || 0} Reviews given
                </div>
              </div>

              <div className="rounded-lg border border-border bg-card p-3">
                <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  <MapPin className="size-3" /> Location
                </div>
                <div className="truncate text-xs font-semibold text-on-surface" title={stats?.preferredLocation}>
                  {stats?.preferredLocation || '—'}
                </div>
                <div className="mt-0.5 text-[10px] text-on-surface-variant">Primary Branch</div>
              </div>
            </div>

            {/* ── Past Bookings & Visits History ──────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <button
                type="button"
                onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
                className="flex w-full cursor-pointer items-center justify-between p-3 text-left transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center gap-2">
                  <Calendar className="size-3.5 text-primary" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-on-surface">
                    Past Bookings &amp; Visits
                  </span>
                  <Badge tone="neutral" size="sm" className="tabular-nums">
                    {pastBookings.length}
                  </Badge>
                </div>
                {isHistoryExpanded ? (
                  <ChevronUp className="size-4 text-on-surface-variant" />
                ) : (
                  <ChevronDown className="size-4 text-on-surface-variant" />
                )}
              </button>

              {isHistoryExpanded && (
                <div className="space-y-2.5 p-3 pt-0">
                  {pastBookings.length > 0 && (
                    <Tabs<'all' | 'visits' | 'appointments'>
                      variant="pills"
                      value={historyFilter}
                      onChange={setHistoryFilter}
                      className="grid w-full grid-cols-3"
                      items={[
                        { id: 'all', label: `All (${pastBookings.length})` },
                        { id: 'visits', label: 'Visits' },
                        { id: 'appointments', label: 'Appts' },
                      ]}
                    />
                  )}

                  {filteredBookings.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border bg-muted/30 p-4 text-center text-xs text-on-surface-variant">
                      No bookings or visits found.
                    </div>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                      {filteredBookings.map((b: AnyFixMe) => {
                        const isCompleted = b.currentState === 'COMPLETED';
                        const isCancelled =
                          b.currentState === 'CANCELLED' || b.currentState === 'NO_SHOW';

                        return (
                          <div
                            key={b.id}
                            onClick={() => b.rawVisit && onInspectVisit && onInspectVisit(b.rawVisit)}
                            className={cn(
                              'rounded-lg border border-border bg-muted/20 p-2.5 transition-colors hover:border-primary/40',
                              b.rawVisit && onInspectVisit && 'cursor-pointer',
                            )}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {b.ticketNumber && (
                                    <Badge tone="info" size="sm" className="font-mono shrink-0">
                                      #{b.ticketNumber}
                                    </Badge>
                                  )}
                                  <span className="truncate text-xs font-semibold text-on-surface">
                                    {b.serviceName}
                                  </span>
                                </div>
                                <span className="mt-0.5 flex items-center gap-1 text-[10px] text-on-surface-variant">
                                  <Clock className="size-2.5 shrink-0" />
                                  {formatDate(b.date)} · {formatTime(b.date)}
                                </span>
                              </div>
                              <Badge
                                tone={isCompleted ? 'success' : isCancelled ? 'danger' : 'info'}
                                size="sm"
                                className="shrink-0"
                              >
                                {b.currentState}
                              </Badge>
                            </div>

                            <div className="mt-1.5 flex items-center justify-between border-t border-border/60 pt-1.5 text-[10px] text-on-surface-variant">
                              <span className="max-w-[130px] truncate">{b.locationName}</span>
                              {b.amount > 0 ? (
                                <span className="flex items-center gap-1 font-mono font-semibold tabular-nums text-success">
                                  <span>{formatCurrency(b.amount, b.currency)}</span>
                                  {b.paymentMethod && (
                                    <Badge tone="neutral" size="sm">
                                      {b.paymentMethod}
                                    </Badge>
                                  )}
                                </span>
                              ) : (
                                <span className="text-[10px] opacity-70">Free / Unpaid</span>
                              )}
                            </div>

                            {b.cancelReason && (
                              <p className="mt-1 text-[10px] italic leading-tight text-danger">
                                Note: {b.cancelReason}
                              </p>
                            )}

                            {b.rating && (
                              <div className="mt-1.5 rounded-lg border border-amber-500/20 bg-amber-500/10 p-1.5 text-[10px]">
                                <div className="flex items-center gap-0.5 font-semibold text-amber-500">
                                  {Array.from({ length: b.rating }).map((_, i) => (
                                    <Star key={i} className="size-2.5 fill-current" />
                                  ))}
                                  <span className="ml-1 text-[9px] text-amber-600 dark:text-amber-400">
                                    {b.rating}/5
                                  </span>
                                </div>
                                {b.feedback && (
                                  <p className="mt-0.5 text-[10px] italic text-on-surface">
                                    &ldquo;{b.feedback}&rdquo;
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ── Customer Reviews & Feedback Section ──────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <button
                type="button"
                onClick={() => setIsReviewsExpanded(!isReviewsExpanded)}
                className="flex w-full cursor-pointer items-center justify-between p-3 text-left transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center gap-2">
                  <Star className="size-3.5 fill-current text-amber-500" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-on-surface">
                    Reviews &amp; Feedback
                  </span>
                  <Badge tone="neutral" size="sm" className="tabular-nums">
                    {reviews.length}
                  </Badge>
                </div>
                {isReviewsExpanded ? (
                  <ChevronUp className="size-4 text-on-surface-variant" />
                ) : (
                  <ChevronDown className="size-4 text-on-surface-variant" />
                )}
              </button>

              {isReviewsExpanded && (
                <div className="space-y-2 p-3 pt-0">
                  {reviews.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border bg-muted/30 p-4 text-center text-xs text-on-surface-variant">
                      No ratings or reviews submitted yet.
                    </div>
                  ) : (
                    reviews.map((r: AnyFixMe, idx: number) => (
                      <div
                        key={r.id || idx}
                        className="space-y-1 rounded-lg border border-border bg-muted/20 p-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-0.5 text-amber-500">
                            {Array.from({ length: r.rating || 5 }).map((_, i) => (
                              <Star key={i} className="size-3 fill-current" />
                            ))}
                          </div>
                          <span className="font-mono text-[10px] tabular-nums text-on-surface-variant">
                            {formatDate(r.date)}
                          </span>
                        </div>
                        {r.feedback && (
                          <p className="text-xs italic text-on-surface">
                            &ldquo;{r.feedback}&rdquo;
                          </p>
                        )}
                        <p className="text-[10px] font-medium text-on-surface-variant">
                          {r.serviceName} · {r.locationName}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* ── Internal Staff Notes ────────────────────────────────────── */}
            <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  <Edit3 className="size-3" /> Staff Notes &amp; Preferences
                </span>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={handleSaveNotes}
                  disabled={isSavingNotes || updateCustomerMutation.isPending}
                >
                  {isSavingNotes ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <Save className="size-3" />
                  )}
                  Save Note
                </Button>
              </div>
              <Textarea
                value={notes}
                onChange={(e) => setLocalNotes(e.target.value)}
                placeholder="e.g. Prefers afternoon bookings, allergic to penicillin, speaks Hindi/English..."
                rows={3}
                className="resize-none bg-card text-xs"
              />
            </div>

            {/* ── WhatsApp Channel Meta (Bottom) ─────────────────────────── */}
            <div className="space-y-1.5 rounded-xl border border-border bg-muted/30 p-3 text-[11px] text-on-surface-variant">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
                  Channel
                </span>
                <span className="font-semibold text-on-surface">
                  {conversationMeta?.channel || 'WhatsApp Cloud'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>First Contact</span>
                <span className="font-mono tabular-nums text-on-surface">
                  {formatDate(conversationMeta?.firstContactAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Last Activity</span>
                <span className="font-mono tabular-nums text-on-surface">
                  {formatDate(conversationMeta?.lastMessageAt)} {formatTime(conversationMeta?.lastMessageAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Total Messages</span>
                <span className="font-mono font-semibold tabular-nums text-on-surface">
                  {conversationMeta?.totalMessages || 0}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
