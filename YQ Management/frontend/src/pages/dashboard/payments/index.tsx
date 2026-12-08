import React, { useState, useMemo } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle,
  ChevronRight,
  Clock,
  CreditCard,
  DollarSign,
  ExternalLink,
  FileText,
  Layers,
  MapPin,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import AdminLayout from '../../../components/AdminLayout';
import { fetchApi, getBackendUrl } from '../../../lib/api';
import { useAuth } from '../../../components/AuthContext';
import { useLocation } from '../../../components/LocationContext';
import { InvoiceModal } from '../../../components/modals/InvoiceModal';
import { formatMoney } from '../../../lib/invoicePdf';
import { BookingChargesCard } from '../../../components/booking-rules/BookingChargesCard';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  MetricTile,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Skeleton,
  Tabs,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';

type PaymentsTab = 'transactions' | 'charges';
type TimeframeOption = 'Today' | 'Week' | 'Month' | 'Year' | 'All' | 'Custom';

export default function PaymentsLedgerPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { allowedLocations: locations } = useLocation();
  const queryClient = useQueryClient();

  const canAccessPayments =
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'OWNER' ||
    user?.role === 'ADMIN' ||
    user?.role === 'MANAGER';

  const [tab, setTab] = useState<PaymentsTab>('transactions');
  const [searchOverride, setSearchOverride] = useState<string | null>(null);
  const search = searchOverride ?? (typeof router.query.q === 'string' ? router.query.q : '');
  const [timeRange, setTimeRange] = useState<TimeframeOption>('Month');
  const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);
  const [startDate, endDate] = dateRange;

  const [selectedLocationId, setSelectedLocationId] = useState<string>('all');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('all');
  const [chargeStatusFilter, setChargeStatusFilter] = useState<string>('all');
  const [chargeKindFilter, setChargeKindFilter] = useState<string>('all');

  const [selectedInvoiceVisitId, setSelectedInvoiceVisitId] = useState<string | null>(null);
  const [selectedPaymentDetail, setSelectedPaymentDetail] = useState<AnyFixMe | null>(null);
  const [confirmRefund, setConfirmRefund] = useState(false);
  const [showBreakdowns, setShowBreakdowns] = useState(true);

  const handleTimeRangeChange = (r: TimeframeOption) => {
    setTimeRange(r);
    if (r === 'Custom' && !startDate) {
      const now = new Date();
      const past = new Date();
      past.setDate(now.getDate() - 6);
      setDateRange([past, now]);
    }
  };

  const { data: services = [] } = useQuery({
    queryKey: ['services', selectedLocationId],
    queryFn: () =>
      fetchApi<AnyFixMe[]>(
        `/service${selectedLocationId && selectedLocationId !== 'all' ? `?locationId=${selectedLocationId}` : ''}`,
      ).catch(() => []),
  });

  const timeParam =
    timeRange === 'Today'
      ? 'today'
      : timeRange === 'Week'
      ? '7d'
      : timeRange === 'Month'
      ? '30d'
      : timeRange === 'Year'
      ? 'year'
      : timeRange === 'All'
      ? 'all'
      : 'custom';

  const effectiveEndDate = endDate || startDate;

  const { data: paymentsResponse, isLoading: isPaymentsLoading } = useQuery({
    queryKey: [
      'payments-records',
      timeParam,
      startDate?.toISOString() || '',
      effectiveEndDate?.toISOString() || '',
      selectedLocationId,
      selectedServiceId,
      paymentStatusFilter,
      paymentMethodFilter,
      search,
    ],
    queryFn: () => {
      const params = new URLSearchParams();
      if (selectedLocationId && selectedLocationId !== 'all') params.append('locationId', selectedLocationId);
      if (selectedServiceId && selectedServiceId !== 'all') params.append('serviceId', selectedServiceId);
      if (paymentStatusFilter !== 'all') params.append('status', paymentStatusFilter);
      if (paymentMethodFilter !== 'all') params.append('method', paymentMethodFilter);
      if (search.trim()) params.append('search', search.trim());
      params.append('timeframe', timeParam);
      if (timeRange === 'Custom' && startDate && effectiveEndDate) {
        params.append('startDate', startDate.toISOString());
        params.append('endDate', effectiveEndDate.toISOString());
      }
      params.append('limit', '500');

      return fetchApi<{
        payments: AnyFixMe[];
        pagination: { total: number; limit: number; offset: number; hasMore: boolean };
        summary: {
          totalRevenue: number;
          totalTaxAmount: number;
          netRevenue: number;
          successfulCount: number;
          refundedCount: number;
          refundedAmount: number;
          pendingCount: number;
          currency: string;
          locationBreakdown: Array<{ id: string; name: string; revenue: number; count: number }>;
          serviceBreakdown: Array<{ id: string; name: string; revenue: number; count: number }>;
          methodBreakdown: Array<{ method: string; revenue: number; count: number }>;
        };
      }>(`/tenant-payments/records?${params.toString()}`).catch(() => ({
        payments: [],
        pagination: { total: 0, limit: 100, offset: 0, hasMore: false },
        summary: {
          totalRevenue: 0,
          totalTaxAmount: 0,
          netRevenue: 0,
          successfulCount: 0,
          refundedCount: 0,
          refundedAmount: 0,
          pendingCount: 0,
          currency: 'ZAR',
          locationBreakdown: [],
          serviceBreakdown: [],
          methodBreakdown: [],
        },
      }));
    },
    enabled: canAccessPayments,
  });

  const paymentsData = paymentsResponse?.payments || [];
  const paymentsSummary = paymentsResponse?.summary || {
    totalRevenue: 0,
    totalTaxAmount: 0,
    netRevenue: 0,
    successfulCount: 0,
    refundedCount: 0,
    refundedAmount: 0,
    pendingCount: 0,
    currency: 'ZAR',
    locationBreakdown: [],
    serviceBreakdown: [],
    methodBreakdown: [],
  };

  const refundMutation = useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: string; reason?: string }) =>
      fetchApi(`/tenant-payments/${paymentId}/refund`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payments-records'] });
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      toast.success('Payment refunded successfully');
      setConfirmRefund(false);
      setSelectedPaymentDetail(null);
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Failed to refund payment'),
  });

  const sortedPayments = useMemo(() => {
    return [...paymentsData].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [paymentsData]);

  return (
    <AdminLayout pageTitle="Payments">
      <Head>
        <title>Payments | Qmova</title>
      </Head>

      <div className="w-full space-y-3.5">
        <h1 className="sr-only">Payments</h1>

        {!canAccessPayments ? (
          <EmptyState
            icon={<ShieldAlert className="size-6 text-danger" />}
            title="Access Restricted"
            description="You do not have permission to view payment transactions and financial ledgers."
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Tabs<PaymentsTab>
                value={tab}
                onChange={setTab}
                variant="pills"
                items={[
                  {
                    id: 'transactions',
                    label: 'Transactions & Invoices',
                    badge: paymentsSummary.successfulCount || paymentsData.length,
                  },
                  {
                    id: 'charges',
                    label: 'Deposits & Fee Charges',
                  },
                ]}
              />

              {tab === 'transactions' && (
                <div className="flex flex-wrap items-center gap-2">
                  <Tabs<TimeframeOption>
                    variant="pills"
                    value={timeRange}
                    onChange={handleTimeRangeChange}
                    items={[
                      { id: 'Today', label: 'Today' },
                      { id: 'Week', label: 'Week' },
                      { id: 'Month', label: 'Month' },
                      { id: 'Year', label: 'Year' },
                      { id: 'All', label: 'All Time' },
                      { id: 'Custom', label: 'Custom' },
                    ]}
                  />

                  {timeRange === 'Custom' && (
                    <div className="flex h-8 items-center gap-1.5 rounded-lg border border-input bg-card px-2.5">
                      <CalendarIcon className="size-3.5 text-primary" />
                      <DatePicker
                        selectsRange
                        startDate={startDate}
                        endDate={endDate}
                        onChange={(u: [Date | null, Date | null]) => setDateRange(u)}
                        placeholderText="Date range"
                        className="w-[155px] bg-transparent text-xs text-on-surface outline-none"
                        isClearable
                        maxDate={new Date()}
                      />
                    </div>
                  )}

                  <Button
                    type="button"
                    variant={showBreakdowns ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={() => setShowBreakdowns((v) => !v)}
                  >
                    {showBreakdowns ? 'Hide Breakdowns' : 'Show Breakdowns'}
                  </Button>
                </div>
              )}
            </div>

            {tab === 'transactions' ? (
              <div className="space-y-3.5">
                {/* Compact KPI Strip */}
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                  <MetricTile
                    density="compact"
                    tone="success"
                    label="Gross Revenue"
                    icon={<DollarSign className="size-3.5" />}
                    value={<span className="font-mono tabular-nums">{formatMoney(paymentsSummary.totalRevenue, paymentsSummary.currency)}</span>}
                    sublabel={`${paymentsSummary.successfulCount} cleared`}
                  />

                  <MetricTile
                    density="compact"
                    tone="primary"
                    label="Collected Tax"
                    icon={<Receipt className="size-3.5" />}
                    value={<span className="font-mono tabular-nums">{formatMoney(paymentsSummary.totalTaxAmount, paymentsSummary.currency)}</span>}
                    sublabel={`Net ${formatMoney(paymentsSummary.netRevenue, paymentsSummary.currency)}`}
                  />

                  <MetricTile
                    density="compact"
                    label="Cleared"
                    icon={<CheckCircle className="size-3.5" />}
                    value={<span className="font-mono tabular-nums">{paymentsSummary.successfulCount}</span>}
                    sublabel={
                      paymentsSummary.successfulCount > 0
                        ? `Avg ${formatMoney(Math.round(paymentsSummary.totalRevenue / paymentsSummary.successfulCount), paymentsSummary.currency)}`
                        : 'No sales'
                    }
                  />

                  <MetricTile
                    density="compact"
                    tone={paymentsSummary.refundedAmount > 0 ? 'warning' : 'default'}
                    label="Refunded"
                    icon={<RefreshCw className="size-3.5" />}
                    value={<span className="font-mono tabular-nums">{formatMoney(paymentsSummary.refundedAmount, paymentsSummary.currency)}</span>}
                    sublabel={`${paymentsSummary.pendingCount} pending`}
                  />
                </div>

                {/* Collapsible Breakdowns */}
                {showBreakdowns && (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                  <SectionCard>
                    <SectionCardHeader
                      className="px-4 py-2.5"
                      icon={<MapPin className="size-3.5 text-success" />}
                      title="By Location"
                      actions={
                        <Badge tone="neutral" size="sm" className="tabular-nums">
                          {paymentsSummary.locationBreakdown?.length || 0}
                        </Badge>
                      }
                    />
                    <SectionCardBody className="p-3">
                      <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
                        {paymentsSummary.locationBreakdown?.length ? (
                          paymentsSummary.locationBreakdown.map((loc) => {
                            const selected = selectedLocationId === loc.id;
                            const pct = paymentsSummary.totalRevenue
                              ? Math.round((loc.revenue / paymentsSummary.totalRevenue) * 100)
                              : 0;
                            return (
                              <button
                                key={loc.id}
                                type="button"
                                onClick={() => setSelectedLocationId(selected ? 'all' : loc.id)}
                                className={cn(
                                  'w-full cursor-pointer rounded-lg border p-2 text-left transition-colors',
                                  selected
                                    ? 'border-primary/40 bg-info-soft/50'
                                    : 'border-border bg-muted/40 hover:bg-muted/70',
                                )}
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="truncate font-medium text-on-surface">{loc.name}</span>
                                  <span className="font-mono font-semibold tabular-nums text-on-surface">
                                    {formatMoney(loc.revenue, paymentsSummary.currency)}
                                  </span>
                                </div>
                                <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                                </div>
                              </button>
                            );
                          })
                        ) : (
                          <p className="py-4 text-center text-xs text-on-surface-variant">No location payments yet.</p>
                        )}
                      </div>
                    </SectionCardBody>
                  </SectionCard>

                  <SectionCard>
                    <SectionCardHeader
                      className="px-4 py-2.5"
                      icon={<Layers className="size-3.5 text-primary" />}
                      title="By Service"
                      actions={
                        <Badge tone="neutral" size="sm" className="tabular-nums">
                          {paymentsSummary.serviceBreakdown?.length || 0}
                        </Badge>
                      }
                    />
                    <SectionCardBody className="p-3">
                      <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
                        {paymentsSummary.serviceBreakdown?.length ? (
                          paymentsSummary.serviceBreakdown.map((svc) => {
                            const selected = selectedServiceId === svc.id;
                            const pct = paymentsSummary.totalRevenue
                              ? Math.round((svc.revenue / paymentsSummary.totalRevenue) * 100)
                              : 0;
                            return (
                              <button
                                key={svc.id}
                                type="button"
                                onClick={() => setSelectedServiceId(selected ? 'all' : svc.id)}
                                className={cn(
                                  'w-full cursor-pointer rounded-lg border p-2 text-left transition-colors',
                                  selected
                                    ? 'border-primary/40 bg-info-soft/50'
                                    : 'border-border bg-muted/40 hover:bg-muted/70',
                                )}
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="truncate font-medium text-on-surface">{svc.name}</span>
                                  <span className="font-mono font-semibold tabular-nums text-on-surface">
                                    {formatMoney(svc.revenue, paymentsSummary.currency)}
                                  </span>
                                </div>
                                <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                                  <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                                </div>
                              </button>
                            );
                          })
                        ) : (
                          <p className="py-4 text-center text-xs text-on-surface-variant">No service payments yet.</p>
                        )}
                      </div>
                    </SectionCardBody>
                  </SectionCard>

                  <SectionCard>
                    <SectionCardHeader
                      className="px-4 py-2.5"
                      icon={<CreditCard className="size-3.5 text-sky-500" />}
                      title="By Method"
                    />
                    <SectionCardBody className="p-3">
                      <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
                        {paymentsSummary.methodBreakdown?.length ? (
                          paymentsSummary.methodBreakdown.map((m) => {
                            const selected = paymentMethodFilter === m.method;
                            const pct = paymentsSummary.totalRevenue
                              ? Math.round((m.revenue / paymentsSummary.totalRevenue) * 100)
                              : 0;
                            return (
                              <button
                                key={m.method}
                                type="button"
                                onClick={() => setPaymentMethodFilter(selected ? 'all' : m.method)}
                                className={cn(
                                  'w-full cursor-pointer rounded-lg border p-2 text-left transition-colors',
                                  selected
                                    ? 'border-primary/40 bg-info-soft/50'
                                    : 'border-border bg-muted/40 hover:bg-muted/70',
                                )}
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="truncate font-medium text-on-surface">{m.method}</span>
                                  <span className="font-mono font-semibold tabular-nums text-on-surface">
                                    {formatMoney(m.revenue, paymentsSummary.currency)}
                                  </span>
                                </div>
                                <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                                  <div className="h-full rounded-full bg-sky-500" style={{ width: `${pct}%` }} />
                                </div>
                              </button>
                            );
                          })
                        ) : (
                          <p className="py-4 text-center text-xs text-on-surface-variant">No methods recorded yet.</p>
                        )}
                      </div>
                    </SectionCardBody>
                  </SectionCard>
                </div>
                )}

                {/* Single-Bar Filters */}
                <SectionCard>
                  <SectionCardBody className="flex flex-wrap items-center gap-2 p-2.5">
                    <div className="relative min-w-[200px] max-w-xs flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-on-surface-variant" />
                      <Input
                        type="search"
                        value={search}
                        onChange={(e) => setSearchOverride(e.target.value)}
                        placeholder="Search invoice #, customer, amount..."
                        className="h-8 pl-8 text-xs"
                      />
                    </div>

                    <select
                      value={selectedLocationId}
                      onChange={(e) => setSelectedLocationId(e.target.value)}
                      aria-label="Location filter"
                      className={cn(fieldBase, 'h-8 w-auto text-xs')}
                    >
                      <option value="all">All Locations</option>
                      {locations.map((l: AnyFixMe) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedServiceId}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                      aria-label="Service filter"
                      className={cn(fieldBase, 'h-8 w-auto text-xs')}
                    >
                      <option value="all">All Services</option>
                      {(services || []).map((s: AnyFixMe) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={paymentStatusFilter}
                      onChange={(e) => setPaymentStatusFilter(e.target.value)}
                      aria-label="Payment status filter"
                      className={cn(fieldBase, 'h-8 w-auto text-xs')}
                    >
                      <option value="all">All Statuses</option>
                      <option value="SUCCEEDED">Succeeded</option>
                      <option value="PENDING">Pending</option>
                      <option value="REFUNDED">Refunded</option>
                      <option value="FAILED">Failed</option>
                      <option value="CANCELLED">Cancelled</option>
                    </select>

                    <select
                      value={paymentMethodFilter}
                      onChange={(e) => setPaymentMethodFilter(e.target.value)}
                      aria-label="Payment method filter"
                      className={cn(fieldBase, 'h-8 w-auto text-xs')}
                    >
                      <option value="all">All Methods</option>
                      <option value="CASH">Cash</option>
                      <option value="CARD_TERMINAL">Card POS</option>
                      <option value="STRIPE_ONLINE">Stripe</option>
                      <option value="EFT">EFT</option>
                    </select>
                  </SectionCardBody>
                </SectionCard>

                {/* Ledger Table */}
                <SectionCard className="overflow-hidden">
                  {isPaymentsLoading ? (
                    <div className="space-y-3 p-5">
                      {[1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} className="h-12 w-full rounded-lg" />
                      ))}
                    </div>
                  ) : sortedPayments.length === 0 ? (
                    <EmptyState
                      className="rounded-none border-0"
                      icon={<CreditCard className="size-6" />}
                      title="No payment records found"
                      description="Try adjusting your date filters or status criteria."
                    />
                  ) : (
                    <div className="max-h-[calc(100dvh-20rem)] min-h-[300px] overflow-auto">
                      <table className="w-full text-left text-[0.8125rem]">
                        <thead className="sticky top-0 z-10 border-b border-border bg-muted/80 backdrop-blur-sm">
                          <tr className="text-[0.6875rem] font-semibold uppercase tracking-wider text-on-surface-variant">
                            <th className="px-3.5 py-2.5">Date</th>
                            <th className="px-3.5 py-2.5">Customer</th>
                            <th className="px-3.5 py-2.5">Service &amp; Location</th>
                            <th className="px-3.5 py-2.5">Method</th>
                            <th className="px-3.5 py-2.5">Invoice</th>
                            <th className="px-3.5 py-2.5 text-right">Amount</th>
                            <th className="px-3.5 py-2.5 text-center">Status</th>
                            <th className="px-3.5 py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {sortedPayments.map((payment: AnyFixMe) => {
                            const customerName =
                              payment.customer?.name ||
                              payment.visit?.customer?.name ||
                              payment.appointment?.customer?.name ||
                              'Walk-in Customer';
                            const serviceName =
                              payment.service?.name ||
                              payment.visit?.service?.name ||
                              payment.appointment?.service?.name ||
                              'General Service';
                            const locationName =
                              payment.location?.name ||
                              payment.visit?.location?.name ||
                              payment.appointment?.location?.name ||
                              '—';
                            const invoiceNumber =
                              payment.invoice?.invoiceNumber ||
                              payment.visit?.visitInvoice?.invoiceNumber ||
                              payment.appointment?.visit?.visitInvoice?.invoiceNumber ||
                              null;
                            const visitId =
                              payment.visitId || payment.appointment?.visitId || payment.visit?.id || null;

                            return (
                              <tr
                                key={payment.id}
                                onClick={() => {
                                  setConfirmRefund(false);
                                  setSelectedPaymentDetail(payment);
                                }}
                                className="cursor-pointer transition-colors hover:bg-muted/40"
                              >
                                <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-on-surface-variant">
                                  <div className="font-medium text-on-surface tabular-nums">
                                    {new Date(payment.createdAt).toLocaleDateString()}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-1 font-mono tabular-nums">
                                    <Clock className="size-3" />
                                    {new Date(payment.createdAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </div>
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <p className="max-w-[160px] truncate font-medium text-on-surface">{customerName}</p>
                                  {(payment.customer?.phone || payment.visit?.customer?.phone) && (
                                    <p className="font-mono text-xs tabular-nums text-on-surface-variant">
                                      {payment.customer?.phone || payment.visit?.customer?.phone}
                                    </p>
                                  )}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <p className="max-w-[160px] truncate text-on-surface">{serviceName}</p>
                                  <p className="text-xs text-on-surface-variant">{locationName}</p>
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5">
                                  <Badge tone="neutral" size="sm">
                                    {payment.method || 'OTHER'}
                                  </Badge>
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5">
                                  {invoiceNumber ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (visitId) setSelectedInvoiceVisitId(visitId);
                                      }}
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-primary/25 bg-info-soft px-2 py-0.5 font-mono text-xs font-medium text-primary hover:opacity-90"
                                    >
                                      <FileText className="size-3" />
                                      {invoiceNumber}
                                    </button>
                                  ) : payment.proofUrl ? (
                                    <a
                                      href={
                                        payment.proofUrl.startsWith('/')
                                          ? `${getBackendUrl()}${payment.proofUrl}`
                                          : payment.proofUrl
                                      }
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                                    >
                                      <ExternalLink className="size-3" />
                                      Slip
                                    </a>
                                  ) : (
                                    <span className="text-xs text-on-surface-variant">—</span>
                                  )}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-on-surface">
                                  {formatMoney(payment.amount, payment.currency)}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 text-center">
                                  <Badge
                                    tone={
                                      payment.status === 'SUCCEEDED' || payment.status === 'PAID'
                                        ? 'success'
                                        : payment.status === 'REFUNDED'
                                        ? 'warning'
                                        : payment.status === 'FAILED'
                                        ? 'danger'
                                        : 'neutral'
                                    }
                                    size="sm"
                                  >
                                    {payment.status === 'FAILED' && <AlertCircle className="size-3" />}
                                    {payment.status}
                                  </Badge>
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                                  <Button
                                    type="button"
                                    size="xs"
                                    variant="ghost"
                                    onClick={() => {
                                      setConfirmRefund(false);
                                      setSelectedPaymentDetail(payment);
                                    }}
                                  >
                                    Details
                                    <ChevronRight className="size-3.5" />
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </SectionCard>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={chargeStatusFilter}
                    onChange={(e) => setChargeStatusFilter(e.target.value)}
                    aria-label="Charge status filter"
                    className={cn(fieldBase, 'h-9 w-auto text-xs')}
                  >
                    <option value="all">All Charge Statuses</option>
                    <option value="PENDING">Pending</option>
                    <option value="COLLECTED">Collected</option>
                    <option value="WAIVED">Waived</option>
                    <option value="REFUNDED">Refunded</option>
                    <option value="FAILED">Failed</option>
                  </select>
                  <select
                    value={chargeKindFilter}
                    onChange={(e) => setChargeKindFilter(e.target.value)}
                    aria-label="Charge type filter"
                    className={cn(fieldBase, 'h-9 w-auto text-xs')}
                  >
                    <option value="all">All Charge Types</option>
                    <option value="DEPOSIT">Booking Deposit</option>
                    <option value="CANCELLATION_FEE">Late Cancellation Fee</option>
                    <option value="NO_SHOW_FEE">No-Show Fee</option>
                    <option value="ADJUSTMENT">Adjustment</option>
                  </select>
                </div>

                <BookingChargesCard
                  statusFilter={chargeStatusFilter}
                  kindFilter={chargeKindFilter}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Payment Details Modal */}
      <Dialog
        flush
        size="md"
        open={!!selectedPaymentDetail}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmRefund(false);
            setSelectedPaymentDetail(null);
          }
        }}
      >
        {selectedPaymentDetail && (
          <>
            <DialogHeader
              onClose={() => {
                setConfirmRefund(false);
                setSelectedPaymentDetail(null);
              }}
            >
              <DialogTitle>Payment Details</DialogTitle>
            </DialogHeader>
            <DialogBody className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-success/25 bg-success-soft p-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-success">Amount</p>
                  <p className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-on-surface">
                    {formatMoney(selectedPaymentDetail.amount, selectedPaymentDetail.currency)}
                  </p>
                </div>
                <Badge tone={selectedPaymentDetail.status === 'SUCCEEDED' ? 'success' : 'neutral'} size="sm">
                  {selectedPaymentDetail.status}
                </Badge>
              </div>
              <dl className="divide-y divide-border text-xs">
                <div className="flex justify-between py-2.5">
                  <dt className="text-on-surface-variant">Customer</dt>
                  <dd className="font-medium text-on-surface">
                    {selectedPaymentDetail.customer?.name || selectedPaymentDetail.visit?.customer?.name || 'Walk-in'}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-on-surface-variant">Method</dt>
                  <dd className="font-medium text-on-surface">{selectedPaymentDetail.method}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-on-surface-variant">Recorded</dt>
                  <dd className="font-mono tabular-nums text-on-surface">
                    {new Date(selectedPaymentDetail.createdAt).toLocaleString()}
                  </dd>
                </div>
              </dl>
            </DialogBody>
            <DialogFooter>
              {selectedPaymentDetail.status === 'SUCCEEDED' && !confirmRefund && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive-soft"
                  onClick={() => setConfirmRefund(true)}
                >
                  Refund Payment
                </Button>
              )}
              {selectedPaymentDetail.status === 'SUCCEEDED' && confirmRefund && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-danger">Confirm refund?</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmRefund(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    loading={refundMutation.isPending}
                    onClick={() =>
                      refundMutation.mutate({
                        paymentId: selectedPaymentDetail.id,
                        reason: 'Customer requested refund',
                      })
                    }
                  >
                    Yes, Refund
                  </Button>
                </div>
              )}
              {(selectedPaymentDetail.visitId || selectedPaymentDetail.visit?.id) && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    setSelectedInvoiceVisitId(selectedPaymentDetail.visitId || selectedPaymentDetail.visit?.id)
                  }
                >
                  <FileText className="size-4" />
                  View Invoice
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </Dialog>

      <InvoiceModal
        isOpen={!!selectedInvoiceVisitId}
        visitId={selectedInvoiceVisitId}
        onClose={() => setSelectedInvoiceVisitId(null)}
      />
    </AdminLayout>
  );
}
