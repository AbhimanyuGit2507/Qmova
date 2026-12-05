import React, { useState, useMemo, useEffect } from 'react';
import Head from 'next/head';
import AdminLayout from '../../../components/AdminLayout';
import {
  Search,
  Users,
  Phone,
  Mail,
  Clock,
  BarChart2,
  Plus,
  MessageSquare,
  Star,
  ShieldAlert,
  Calendar as CalendarIcon,
  MapPin,
  Layers,
  ArrowRight,
  User,
  Timer,
  ChevronRight,
  Quote,
  ThumbsUp,
  Sparkles,
  X,
  MessageCircle,
  CreditCard,
  Receipt,
  FileText,
  Download,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  DollarSign,
  PieChart,
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
} from 'lucide-react';
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi, getBackendUrl } from '../../../lib/api';
import { useAuth } from '../../../components/AuthContext';
import { CreateVisitModal } from '../../../components/modals/CreateVisitModal';
import { CustomerDrawer } from '../../../components/CustomerDrawer';
import { DuplicatesBanner } from '../../../components/customers/MergeDuplicatesDialog';
import { VisitDrawer } from '../../../components/VisitDrawer';
import { InvoiceModal } from '../../../components/modals/InvoiceModal';
import { downloadInvoicePdf, printInvoice, formatMoney } from '../../../lib/invoicePdf';
import { useLocation } from '../../../components/LocationContext';
import { useRouter } from 'next/router';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { toast } from 'sonner';

export default function RecordsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { allowedLocations: locations } = useLocation();
  const queryClient = useQueryClient();

  // Role access check for payments sub-page
  const canAccessPayments = user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.role === 'MANAGER';

  // ── View Mode: Timeline vs Reviews & Ratings vs Unique Visitors vs Payments ──────────
  const [viewMode, setViewMode] = useState<'timeline' | 'reviews' | 'unique_visitors' | 'payments'>('timeline');

  // Selected invoice modal for fast PDF preview/download from payments tab
  const [selectedInvoiceVisitId, setSelectedInvoiceVisitId] = useState<string | null>(null);

  // Payments sub-tab filters
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('all');
  const [selectedPaymentDetail, setSelectedPaymentDetail] = useState<any | null>(null);

  // ── Filters State ─────────────────────────────────────────────────────────
  const [timeRange, setTimeRange] = useState<'Today' | 'Week' | 'Month' | 'Year' | 'All' | 'Custom'>('All');
  const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);
  const [startDate, endDate] = dateRange;

  const [selectedLocationId, setSelectedLocationId] = useState<string>('all');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('all');
  
  // Star / Rating Filter: 'all' | 'reviewed' | '5' | '4' | '3' | '2' | '1' | 'has_comment'
  const [starFilter, setStarFilter] = useState<string>('all');

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<string>('date');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  // Modal & Drawer State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);
  const [selectedVisit, setSelectedVisit] = useState<any | null>(null);

  // Timeframe change handler
  const handleTimeRangeChange = (r: 'Today' | 'Week' | 'Month' | 'Year' | 'All' | 'Custom') => {
    setTimeRange(r);
    if (r === 'Custom' && !startDate) {
      const now = new Date();
      const past = new Date();
      past.setDate(now.getDate() - 6);
      setDateRange([past, now]);
    }
  };

  // ── Query Services for dropdown ───────────────────────────────────────────
  const { data: services = [] } = useQuery({
    queryKey: ['services', selectedLocationId],
    queryFn: () =>
      fetchApi<any[]>(
        `/service${selectedLocationId && selectedLocationId !== 'all' ? `?locationId=${selectedLocationId}` : ''}`,
      ).catch(() => []),
  });

  // ── Query Visits (Filtered Scope: records) ────────────────────────────────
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
  const customRangeParam =
    timeRange === 'Custom' && startDate && effectiveEndDate
      ? `&startDate=${startDate.toISOString()}&endDate=${effectiveEndDate.toISOString()}`
      : '';

  const locParam = selectedLocationId && selectedLocationId !== 'all' ? `&locationId=${selectedLocationId}` : '';
  const svcParam = selectedServiceId && selectedServiceId !== 'all' ? `&serviceId=${selectedServiceId}` : '';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  // Pass rating filter to server when in reviews view or when explicit star filter is set
  const ratingQueryParam =
    starFilter !== 'all'
      ? `&rating=${starFilter}`
      : viewMode === 'reviews'
      ? '&rating=reviewed'
      : '';

  const { data: visitsResponse, isLoading: isVisitsLoading } = useQuery({
    queryKey: ['visits', 'records', timeParam, customRangeParam, selectedLocationId, selectedServiceId, ratingQueryParam, tz],
    queryFn: () =>
      fetchApi<{ data: any[]; meta: any }>(
        `/visits?scope=records&timeframe=${timeParam}&limit=1000${locParam}${svcParam}${customRangeParam}${ratingQueryParam}&tz=${encodeURIComponent(tz)}`,
      ).catch(() => ({ data: [], meta: { total: 0 } })),
  });
  const visitsRaw: any[] = visitsResponse?.data || [];

  // Also query count of reviews across the tenant/filter for tab badges
  const { data: allReviewsResponse } = useQuery({
    queryKey: ['visits', 'records', 'reviews-count', timeParam, customRangeParam, selectedLocationId, selectedServiceId, tz],
    queryFn: () =>
      fetchApi<{ data: any[]; meta: any }>(
        `/visits?scope=records&timeframe=${timeParam}&limit=1000${locParam}${svcParam}${customRangeParam}&rating=reviewed&tz=${encodeURIComponent(tz)}`,
      ).catch(() => ({ data: [], meta: { total: 0 } })),
  });
  const allReviewedVisits: any[] = allReviewsResponse?.data || [];
  const totalReviewsCount = allReviewedVisits.length;

  // ── Query All Customers (for complete profile details & all-time merge) ───
  const {
    data: customersData,
    isLoading: isCustomersLoading,
  } = useInfiniteQuery({
    queryKey: ['customers'],
    queryFn: async ({ pageParam }) => {
      const url = pageParam ? `/customer?cursor=${pageParam}&limit=100` : '/customer?limit=100';
      return fetchApi(url);
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage: any) => lastPage?.nextCursor,
  });
  const allCustomers: any[] = customersData?.pages.flatMap((page) => page?.items || []) || [];

  // ── Customer Block / Unblock Mutation ─────────────────────────────────────
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      fetchApi(`/customer/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      toast.success('Customer profile updated');
    },
    onError: () => toast.error('Failed to update customer'),
  });

  // ── Query Payments Records (4th Page / Tab) ──────────────────────────────
  const {
    data: paymentsResponse,
    isLoading: isPaymentsLoading,
    refetch: refetchPayments,
  } = useQuery({
    queryKey: [
      'payments-records',
      timeParam,
      customRangeParam,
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
      if (paymentStatusFilter && paymentStatusFilter !== 'all') params.append('status', paymentStatusFilter);
      if (paymentMethodFilter && paymentMethodFilter !== 'all') params.append('method', paymentMethodFilter);
      if (search && search.trim()) params.append('search', search.trim());
      params.append('timeframe', timeParam);
      if (timeRange === 'Custom' && startDate && effectiveEndDate) {
        params.append('startDate', startDate.toISOString());
        params.append('endDate', effectiveEndDate.toISOString());
      }
      params.append('limit', '500');

      return fetchApi<{
        payments: any[];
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

  // Refund mutation for payments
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
      setSelectedPaymentDetail(null);
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to refund payment'),
  });

  // ── Review Analytics Computations ─────────────────────────────────────────
  const reviewAnalytics = useMemo(() => {
    const list = allReviewedVisits;
    const total = list.length;
    if (total === 0) {
      return {
        totalReviews: 0,
        avgRating: '—',
        avgRatingNum: 0,
        csatPercentage: 0,
        commentsCount: 0,
        starCounts: [
          { star: 5, count: 0, pct: 0 },
          { star: 4, count: 0, pct: 0 },
          { star: 3, count: 0, pct: 0 },
          { star: 2, count: 0, pct: 0 },
          { star: 1, count: 0, pct: 0 },
        ],
        serviceBreakdown: [],
        locationBreakdown: [],
        topService: null,
      };
    }

    const totalSum = list.reduce((sum, v) => sum + (Number(v.rating) || 0), 0);
    const avgRatingNum = totalSum / total;
    const avgRating = avgRatingNum.toFixed(1);

    const positiveReviews = list.filter((v) => Number(v.rating) >= 4).length;
    const csatPercentage = Math.round((positiveReviews / total) * 100);

    const commentsCount = list.filter((v) => Boolean(v.feedbackText && v.feedbackText.trim())).length;

    // Star distribution
    const starCounts = [5, 4, 3, 2, 1].map((star) => {
      const count = list.filter((v) => Math.round(Number(v.rating)) === star).length;
      const pct = Math.round((count / total) * 100);
      return { star, count, pct };
    });

    // Service Breakdown
    const serviceMap = new Map<string, { id: string; name: string; totalRating: number; count: number; feedbackCount: number }>();
    list.forEach((v) => {
      const sid = v.serviceId || v.service?.id || 'unknown';
      const sname = v.service?.name || 'Unassigned Service';
      if (!serviceMap.has(sid)) {
        serviceMap.set(sid, { id: sid, name: sname, totalRating: 0, count: 0, feedbackCount: 0 });
      }
      const item = serviceMap.get(sid)!;
      item.totalRating += Number(v.rating) || 0;
      item.count += 1;
      if (v.feedbackText && v.feedbackText.trim()) item.feedbackCount += 1;
    });

    const serviceBreakdown = Array.from(serviceMap.values())
      .map((item) => ({
        ...item,
        avgRating: (item.totalRating / item.count).toFixed(1),
        avgRatingNum: item.totalRating / item.count,
      }))
      .sort((a, b) => {
        if (b.avgRatingNum !== a.avgRatingNum) return b.avgRatingNum - a.avgRatingNum;
        return b.count - a.count;
      });

    // Location Breakdown
    const locationMap = new Map<string, { id: string; name: string; totalRating: number; count: number; feedbackCount: number }>();
    list.forEach((v) => {
      const lid = v.locationId || v.location?.id || 'unknown';
      const lname = v.location?.name || 'Main Branch';
      if (!locationMap.has(lid)) {
        locationMap.set(lid, { id: lid, name: lname, totalRating: 0, count: 0, feedbackCount: 0 });
      }
      const item = locationMap.get(lid)!;
      item.totalRating += Number(v.rating) || 0;
      item.count += 1;
      if (v.feedbackText && v.feedbackText.trim()) item.feedbackCount += 1;
    });

    const locationBreakdown = Array.from(locationMap.values())
      .map((item) => ({
        ...item,
        avgRating: (item.totalRating / item.count).toFixed(1),
        avgRatingNum: item.totalRating / item.count,
      }))
      .sort((a, b) => {
        if (b.avgRatingNum !== a.avgRatingNum) return b.avgRatingNum - a.avgRatingNum;
        return b.count - a.count;
      });

    return {
      totalReviews: total,
      avgRating,
      avgRatingNum,
      csatPercentage,
      commentsCount,
      starCounts,
      serviceBreakdown,
      locationBreakdown,
      topService: serviceBreakdown.length > 0 ? serviceBreakdown[0] : null,
    };
  }, [allReviewedVisits]);

  // ── Filtered Visits with Search & Sort ────────────────────────────────────
  const filteredVisits = useMemo(() => {
    let list = [...visitsRaw];

    // Client-side Star / Review filter safeguard
    if (starFilter === 'reviewed') {
      list = list.filter((v: any) => v.rating !== null && v.rating !== undefined);
    } else if (starFilter === 'has_comment') {
      list = list.filter((v: any) => Boolean(v.feedbackText && v.feedbackText.trim()));
    } else if (['1', '2', '3', '4', '5'].includes(starFilter)) {
      const starNum = Number(starFilter);
      list = list.filter((v: any) => Math.round(Number(v.rating)) === starNum);
    } else if (viewMode === 'reviews') {
      list = list.filter((v: any) => v.rating !== null && v.rating !== undefined);
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((v: any) =>
        v.displayId?.toLowerCase().includes(q) ||
        v.customer?.name?.toLowerCase().includes(q) ||
        v.customer?.phone?.includes(q) ||
        v.customer?.email?.toLowerCase().includes(q) ||
        v.service?.name?.toLowerCase().includes(q) ||
        v.queue?.name?.toLowerCase().includes(q) ||
        v.location?.name?.toLowerCase().includes(q) ||
        v.feedbackText?.toLowerCase().includes(q),
      );
    }

    if (sortBy === 'duration') {
      list.sort((a, b) => {
        const durA = a.completedAt && a.serviceStart ? new Date(a.completedAt).getTime() - new Date(a.serviceStart).getTime() : 0;
        const durB = b.completedAt && b.serviceStart ? new Date(b.completedAt).getTime() - new Date(b.serviceStart).getTime() : 0;
        return sortOrder === 'desc' ? durB - durA : durA - durB;
      });
    } else if (sortBy === 'name') {
      list.sort((a, b) => {
        const res = (a.customer?.name || '').localeCompare(b.customer?.name || '');
        return sortOrder === 'desc' ? -res : res;
      });
    } else if (sortBy === 'rating' || sortBy === 'rating_desc' || sortBy === 'rating_asc') {
      list.sort((a, b) => {
        const rA = Number(a.rating) || 0;
        const rB = Number(b.rating) || 0;
        return sortOrder === 'desc' ? rB - rA : rA - rB;
      });
    } else {
      // Default: 'date' (Recent vs Oldest)
      list.sort((a, b) => {
        const tA = new Date(a.createdAt).getTime();
        const tB = new Date(b.createdAt).getTime();
        return sortOrder === 'desc' ? tB - tA : tA - tB;
      });
    }

    return list;
  }, [visitsRaw, starFilter, viewMode, search, sortBy, sortOrder]);

  // ── Date-wise Grouping for the Timeline View ──────────────────────────────
  const groupedVisitsByDate = useMemo(() => {
    const map = new Map<string, { dateObj: Date; visits: any[] }>();

    filteredVisits.forEach((v: any) => {
      const dateVal = v.createdAt || v.scheduledTime || v.checkInTime;
      const d = new Date(dateVal);
      const dateKey = d.toDateString();

      if (!map.has(dateKey)) {
        map.set(dateKey, { dateObj: d, visits: [] });
      }
      map.get(dateKey)!.visits.push(v);
    });

    const todayStr = new Date().toDateString();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toDateString();

    const groups: { dateKey: string; label: string; dateObj: Date; visits: any[] }[] = [];

    map.forEach(({ dateObj, visits }, dateKey) => {
      let label = dateObj.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      if (dateKey === todayStr) label = `Today · ${label}`;
      else if (dateKey === yesterdayStr) label = `Yesterday · ${label}`;

      groups.push({ dateKey, label, dateObj, visits });
    });

    // Sort groups chronological according to current sortOrder
    groups.sort((a, b) => {
      if (sortOrder === 'asc') return a.dateObj.getTime() - b.dateObj.getTime();
      return b.dateObj.getTime() - a.dateObj.getTime();
    });

    return groups;
  }, [filteredVisits, sortOrder]);

  // ── Unique Visitors Aggregation (When Unique Visitors is chosen) ──────────
  const uniqueVisitorsList = useMemo(() => {
    const customerMap = new Map<string, { customer: any; visits: any[] }>();

    filteredVisits.forEach((v: any) => {
      const c = v.customer;
      if (!c) return;
      if (!customerMap.has(c.id)) {
        customerMap.set(c.id, { customer: c, visits: [] });
      }
      customerMap.get(c.id)!.visits.push(v);
    });

    // If 'All Time' and no active filters/search, include existing customers with 0 visits
    if (timeRange === 'All' && selectedLocationId === 'all' && selectedServiceId === 'all' && !search.trim()) {
      allCustomers.forEach((c: any) => {
        if (!customerMap.has(c.id)) {
          customerMap.set(c.id, { customer: c, visits: [] });
        }
      });
    }

    const list = Array.from(customerMap.values()).map(({ customer, visits }) => {
      let totalWaitMs = 0;
      let completedCount = 0;
      let maxVisitMs = 0;

      visits.forEach((v: any) => {
        const createdMs = new Date(v.createdAt).getTime();
        if (createdMs > maxVisitMs) maxVisitMs = createdMs;
        if (v.completedAt) {
          const startMs = v.serviceStart ? new Date(v.serviceStart).getTime() : createdMs;
          totalWaitMs += new Date(v.completedAt).getTime() - startMs;
          completedCount++;
        }
      });

      let avgWaitMinutesStr = '—';
      if (completedCount > 0) {
        const mins = Math.round(totalWaitMs / completedCount / 60000);
        avgWaitMinutesStr = mins < 1 ? '<1 min' : `${mins} min`;
      }

      let lastVisitLabelStr = '—';
      if (visits.length > 0 && maxVisitMs > 0) {
        const diffDays = Math.floor((Date.now() - maxVisitMs) / 86400000);
        if (diffDays === 0) lastVisitLabelStr = 'Today';
        else if (diffDays === 1) lastVisitLabelStr = 'Yesterday';
        else if (diffDays < 30) lastVisitLabelStr = `${diffDays}d ago`;
        else
          lastVisitLabelStr = new Date(maxVisitMs).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });
      }

      return {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        isVip: customer.isVip,
        isBlocked: customer.isBlocked,
        notes: customer.notes,
        totalVisits: visits.length,
        avgWaitMinutes: avgWaitMinutesStr,
        lastVisitLabel: lastVisitLabelStr,
        lastVisitMs: maxVisitMs,
      };
    });

    if (sortBy === 'name') {
      list.sort((a, b) => {
        const res = (a.name || '').localeCompare(b.name || '');
        return sortOrder === 'desc' ? -res : res;
      });
    } else if (sortBy === 'date' || sortBy === 'recent') {
      list.sort((a, b) => {
        return sortOrder === 'desc'
          ? (b.lastVisitMs || 0) - (a.lastVisitMs || 0)
          : (a.lastVisitMs || 0) - (b.lastVisitMs || 0);
      });
    } else {
      // Default: 'visits'
      list.sort((a, b) => {
        return sortOrder === 'desc'
          ? (b.totalVisits || 0) - (a.totalVisits || 0)
          : (a.totalVisits || 0) - (b.totalVisits || 0);
      });
    }

    return list;
  }, [filteredVisits, allCustomers, timeRange, selectedLocationId, selectedServiceId, search, sortBy, sortOrder]);

  // ── Sorted Payments for Payments View ─────────────────────────────────────
  const sortedPayments = useMemo(() => {
    const list = [...paymentsData];
    if (sortBy === 'amount') {
      list.sort((a, b) => (sortOrder === 'desc' ? (b.amount || 0) - (a.amount || 0) : (a.amount || 0) - (b.amount || 0)));
    } else if (sortBy === 'name') {
      list.sort((a, b) => {
        const nameA = a.customer?.name || a.visit?.customer?.name || '';
        const nameB = b.customer?.name || b.visit?.customer?.name || '';
        return sortOrder === 'desc' ? nameB.localeCompare(nameA) : nameA.localeCompare(nameB);
      });
    } else {
      // 'date'
      list.sort((a, b) => {
        const tA = new Date(a.createdAt).getTime();
        const tB = new Date(b.createdAt).getTime();
        return sortOrder === 'desc' ? tB - tA : tA - tB;
      });
    }
    return list;
  }, [paymentsData, sortBy, sortOrder]);

  // ── Dynamic Sort Options according to View Mode ───────────────────────────
  const sortOptions = useMemo(() => {
    if (viewMode === 'unique_visitors') {
      return [
        { key: 'visits', label: 'Visits' },
        { key: 'date', label: 'Date' },
        { key: 'name', label: 'Name' },
      ];
    }
    if (viewMode === 'reviews') {
      return [
        { key: 'date', label: 'Date' },
        { key: 'rating', label: 'Rating' },
        { key: 'name', label: 'Name' },
      ];
    }
    if (viewMode === 'payments') {
      return [
        { key: 'date', label: 'Date' },
        { key: 'amount', label: 'Amount' },
        { key: 'name', label: 'Customer' },
      ];
    }
    return [
      { key: 'date', label: 'Date' },
      { key: 'duration', label: 'Duration' },
      { key: 'name', label: 'Name' },
    ];
  }, [viewMode]);

  useEffect(() => {
    const valid = sortOptions.map((o) => o.key);
    if (!valid.includes(sortBy)) {
      setSortBy(valid[0]);
    }
  }, [viewMode, sortOptions, sortBy]);

  // ── Standard Filtered Summary Stats ───────────────────────────────────────
  const stats = useMemo(() => {
    const totalVisitsCount = filteredVisits.length;
    const uniqueCustomerIds = new Set(
      filteredVisits.map((v: any) => v.customerId || v.customer?.id).filter(Boolean),
    );
    const uniqueCount =
      uniqueCustomerIds.size > 0
        ? uniqueCustomerIds.size
        : timeRange === 'All' && selectedLocationId === 'all' && selectedServiceId === 'all'
        ? allCustomers.length
        : 0;

    const avgVisitsPerCustomer = uniqueCount > 0 ? (totalVisitsCount / uniqueCount).toFixed(1) : '0';

    const completedVisits = filteredVisits.filter(
      (v: any) => v.currentState === 'COMPLETED' && v.completedAt && v.serviceStart,
    );
    let avgDurationStr = '—';
    if (completedVisits.length > 0) {
      const totalMs = completedVisits.reduce((acc: number, v: any) => {
        const start = new Date(v.serviceStart).getTime();
        const end = new Date(v.completedAt).getTime();
        return acc + Math.max(0, end - start);
      }, 0);
      const mins = Math.round(totalMs / completedVisits.length / 60000);
      avgDurationStr = mins < 1 ? '<1 min' : `${mins} min`;
    }

    return {
      uniqueCount,
      totalVisitsCount,
      avgVisitsPerCustomer,
      avgDurationStr,
    };
  }, [filteredVisits, allCustomers, timeRange, selectedLocationId, selectedServiceId]);

  const isLoading = isVisitsLoading || isCustomersLoading;

  return (
    <AdminLayout pageTitle="Customers & History">
      <Head>
        <title>Customers & History | Qmova</title>
      </Head>

      <div className="w-full mx-auto space-y-6 p-4 sm:p-6 lg:p-8">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-on-surface dark:text-white tracking-tight">Customers & History</h1>
            <p className="text-sm text-on-surface-variant dark:text-zinc-400 mt-0.5">
              Visit history, customer reviews & ratings breakdown, date-wise timeline tracking, and customer profiles.
            </p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary-container text-white rounded-xl font-semibold transition-all shadow-sm border border-primary/20 hover:-translate-y-0.5 w-fit cursor-pointer"
          >
            <Plus className="w-5 h-5" strokeWidth={1.5} />
            Add Customer
          </button>
        </div>

        {/* ── View Mode Navigation Tabs ───────────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 dark:border-dark-border/60 pb-3">
          <div className="flex items-center bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl p-1 gap-1 shadow-sm">
            <button
              onClick={() => {
                setViewMode('timeline');
              }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'timeline'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface dark:hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Timeline
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  viewMode === 'timeline' ? 'bg-white/20 text-white' : 'bg-surface-container-high dark:bg-zinc-800 text-on-surface-variant'
                }`}
              >
                {stats.totalVisitsCount}
              </span>
            </button>

            <button
              onClick={() => {
                setViewMode('reviews');
              }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'reviews'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface dark:hover:text-white'
              }`}
            >
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              Reviews & Ratings
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  viewMode === 'reviews' ? 'bg-white/20 text-white' : 'bg-surface-container-high dark:bg-zinc-800 text-amber-600 dark:text-amber-400 font-bold'
                }`}
              >
                {totalReviewsCount}
              </span>
            </button>

            <button
              onClick={() => {
                setViewMode('unique_visitors');
              }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'unique_visitors'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Unique Visitors
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  viewMode === 'unique_visitors' ? 'bg-white/20 text-white' : 'bg-surface-container-high dark:bg-zinc-800 text-on-surface-variant'
                }`}
              >
                {stats.uniqueCount}
              </span>
            </button>

            {/* 4th Tab: Payments */}
            {canAccessPayments && (
              <button
                onClick={() => {
                  setViewMode('payments');
                }}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === 'payments'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:bg-emerald-500/10'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                Payments
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    viewMode === 'payments'
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold'
                  }`}
                >
                  {paymentsSummary.successfulCount || paymentsData.length}
                </span>
              </button>
            )}
          </div>

          <DuplicatesBanner enabled={canAccessPayments} />

          {/* Quick Active Filter Pill Notification */}
          {(starFilter !== 'all' || selectedServiceId !== 'all' || selectedLocationId !== 'all') && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-on-surface-variant font-medium">Active Filters:</span>
              {starFilter !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold border border-amber-500/20">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                  {starFilter === 'reviewed' ? 'All Reviewed' : starFilter === 'has_comment' ? 'Has Feedback' : `${starFilter} Stars`}
                  <button onClick={() => setStarFilter('all')} className="hover:text-red-500 cursor-pointer ml-0.5">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {selectedServiceId !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-primary/10 text-primary text-xs font-semibold border border-primary/20">
                  Service Filter
                  <button onClick={() => setSelectedServiceId('all')} className="hover:text-red-500 cursor-pointer ml-0.5">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {selectedLocationId !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-primary/10 text-primary text-xs font-semibold border border-primary/20">
                  Location Filter
                  <button onClick={() => setSelectedLocationId('all')} className="hover:text-red-500 cursor-pointer ml-0.5">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <button
                onClick={() => {
                  setStarFilter('all');
                  setSelectedServiceId('all');
                  setSelectedLocationId('all');
                }}
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>
          )}
        </div>

        {/* ── KPI Summary Cards ───────────────────────────────────────────────── */}
        {viewMode === 'payments' ? (
          /* Payments Mode KPI Cards */
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-xl group-hover:bg-emerald-500/10 transition-colors pointer-events-none" />
              <div className="flex items-center gap-2 mb-1">
                <DollarSign strokeWidth={2} className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Gross Revenue</p>
              </div>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  {formatMoney(paymentsSummary.totalRevenue, paymentsSummary.currency)}
                </p>
              </div>
              <p className="text-[11px] text-on-surface-variant mt-1">
                From {paymentsSummary.successfulCount} successful transactions
              </p>
            </div>

            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <Receipt strokeWidth={1.5} className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Collected Tax</p>
              </div>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold font-mono text-on-surface dark:text-white">
                  {formatMoney(paymentsSummary.totalTaxAmount, paymentsSummary.currency)}
                </p>
              </div>
              <p className="text-[11px] text-on-surface-variant mt-1">
                Net: {formatMoney(paymentsSummary.netRevenue, paymentsSummary.currency)}
              </p>
            </div>

            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <CheckCircle strokeWidth={1.5} className="w-4 h-4 text-blue-500" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Successful</p>
              </div>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold font-mono text-on-surface dark:text-white">
                  {paymentsSummary.successfulCount}
                </p>
                {paymentsSummary.successfulCount > 0 && (
                  <span className="text-xs font-sans text-on-surface-variant">
                    (Avg {formatMoney(Math.round(paymentsSummary.totalRevenue / paymentsSummary.successfulCount), paymentsSummary.currency)})
                  </span>
                )}
              </div>
              <p className="text-[11px] text-on-surface-variant mt-1">
                {paymentsSummary.pendingCount > 0 ? `${paymentsSummary.pendingCount} pending / awaiting confirmation` : 'All cleared'}
              </p>
            </div>

            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <RefreshCw strokeWidth={1.5} className="w-4 h-4 text-amber-500" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Refunds & Pending</p>
              </div>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
                  {formatMoney(paymentsSummary.refundedAmount, paymentsSummary.currency)}
                </p>
                <span className="text-xs font-sans text-on-surface-variant font-medium">
                  ({paymentsSummary.refundedCount} {paymentsSummary.refundedCount === 1 ? 'refund' : 'refunds'})
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant mt-1">
                {paymentsSummary.pendingCount} pending capture
              </p>
            </div>
          </div>
        ) : viewMode === 'reviews' ? (
          /* Reviews Mode KPI Cards */
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Overall Rating</p>
              </div>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold font-mono text-on-surface dark:text-white">
                  {reviewAnalytics.avgRating}
                  {reviewAnalytics.avgRating !== '—' && <span className="text-sm font-sans text-outline font-normal"> / 5.0</span>}
                </p>
                {reviewAnalytics.totalReviews > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold border border-emerald-500/20">
                    {reviewAnalytics.csatPercentage}% CSAT
                  </span>
                )}
              </div>
            </div>

            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <BarChart2 strokeWidth={1.5} className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Total Reviews</p>
              </div>
              <p className="text-2xl font-bold font-mono text-on-surface dark:text-white">{reviewAnalytics.totalReviews}</p>
            </div>

            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <MessageCircle strokeWidth={1.5} className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Written Comments</p>
              </div>
              <p className="text-2xl font-bold font-mono text-on-surface dark:text-white">{reviewAnalytics.commentsCount}</p>
            </div>

            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <Sparkles strokeWidth={1.5} className="w-4 h-4 text-amber-500" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Top Rated Service</p>
              </div>
              <p className="text-base font-bold text-on-surface dark:text-white truncate">
                {reviewAnalytics.topService ? `${reviewAnalytics.topService.name} (${reviewAnalytics.topService.avgRating} ★)` : '—'}
              </p>
            </div>
          </div>
        ) : (
          /* Standard Timeline / Visitors KPI Cards */
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <Users strokeWidth={1.5} className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
                  {viewMode === 'unique_visitors' ? 'Unique Visitors' : 'Total Customers'}
                </p>
              </div>
              <p className="text-2xl font-bold font-mono text-on-surface dark:text-white">{stats.uniqueCount}</p>
            </div>

            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <BarChart2 strokeWidth={1.5} className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Total Visits</p>
              </div>
              <p className="text-2xl font-bold font-mono text-on-surface dark:text-white">{stats.totalVisitsCount}</p>
            </div>

            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <Clock strokeWidth={1.5} className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Avg. Visits / Customer</p>
              </div>
              <p className="text-2xl font-bold font-mono text-on-surface dark:text-white">{stats.avgVisitsPerCustomer}</p>
            </div>

            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <Timer strokeWidth={1.5} className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Avg. Service Time</p>
              </div>
              <p className="text-2xl font-bold font-mono text-on-surface dark:text-white">{stats.avgDurationStr}</p>
            </div>
          </div>
        )}

        {/* ── Reviews Analytics Dashboard Section (Visible in Reviews Mode) ─── */}
        {viewMode === 'reviews' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* 1. Star Distribution Card */}
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-on-surface dark:text-white flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                  Star Distribution
                </h3>
                {starFilter !== 'all' && (
                  <button
                    onClick={() => setStarFilter('all')}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>

              <div className="space-y-2 pt-1">
                {reviewAnalytics.starCounts.map(({ star, count, pct }) => {
                  const isSelected = starFilter === String(star);
                  return (
                    <button
                      key={star}
                      onClick={() => setStarFilter(isSelected ? 'all' : String(star))}
                      className={`w-full flex items-center gap-3 p-1.5 rounded-xl transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/15 ring-2 ring-amber-500/50'
                          : 'hover:bg-surface-container-low dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <span className="text-xs font-bold text-on-surface dark:text-zinc-200 w-9 text-left flex items-center gap-1 shrink-0">
                        {star} <Star className="w-3 h-3 fill-amber-400 text-amber-500 inline" />
                      </span>
                      <div className="flex-1 h-3 rounded-full bg-surface-container-high dark:bg-zinc-800 overflow-hidden relative">
                        <div
                          className="h-full bg-amber-400 dark:bg-amber-500 rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs font-mono font-semibold text-on-surface-variant w-14 text-right shrink-0">
                        {count} ({pct}%)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Overall Service Rating Breakdown Card */}
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-on-surface dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary" />
                  Service Rating Breakdown
                </h3>
                <span className="text-xs text-on-surface-variant">{reviewAnalytics.serviceBreakdown.length} Services</span>
              </div>

              <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                {reviewAnalytics.serviceBreakdown.length > 0 ? (
                  reviewAnalytics.serviceBreakdown.map((svc) => {
                    const isSelected = selectedServiceId === svc.id;
                    return (
                      <div
                        key={svc.id}
                        onClick={() => setSelectedServiceId(isSelected ? 'all' : svc.id)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-primary/10 border-primary/40'
                            : 'bg-surface-container-low dark:bg-zinc-900 border-border dark:border-dark-border hover:border-primary/30'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-on-surface dark:text-white truncate max-w-[170px]">
                            {svc.name}
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {svc.avgRating} / 5
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                          <span>{svc.count} {svc.count === 1 ? 'review' : 'reviews'}</span>
                          {svc.feedbackCount > 0 && (
                            <span className="text-primary font-medium">{svc.feedbackCount} with comments</span>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-on-surface-variant text-center py-8 italic">
                    No service reviews recorded yet.
                  </p>
                )}
              </div>
            </div>

            {/* 3. Overall Location Rating Breakdown Card */}
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-on-surface dark:text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary" />
                  Location Rating Breakdown
                </h3>
                <span className="text-xs text-on-surface-variant">{reviewAnalytics.locationBreakdown.length} Locations</span>
              </div>

              <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                {reviewAnalytics.locationBreakdown.length > 0 ? (
                  reviewAnalytics.locationBreakdown.map((loc) => {
                    const isSelected = selectedLocationId === loc.id;
                    return (
                      <div
                        key={loc.id}
                        onClick={() => setSelectedLocationId(isSelected ? 'all' : loc.id)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-primary/10 border-primary/40'
                            : 'bg-surface-container-low dark:bg-zinc-900 border-border dark:border-dark-border hover:border-primary/30'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-on-surface dark:text-white truncate max-w-[170px]">
                            {loc.name}
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {loc.avgRating} / 5
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                          <span>{loc.count} {loc.count === 1 ? 'review' : 'reviews'}</span>
                          {loc.feedbackCount > 0 && (
                            <span className="text-primary font-medium">{loc.feedbackCount} with comments</span>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-on-surface-variant text-center py-8 italic">
                    No location reviews recorded yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Payments Revenue Breakdown Section (Location-wise, Service-wise, Method-wise) ─── */}
        {viewMode === 'payments' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* 1. Location-wise Revenue Breakdown Card */}
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-on-surface dark:text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Location-wise Revenue
                </h3>
                <span className="text-xs text-on-surface-variant font-medium">
                  {paymentsSummary.locationBreakdown?.length || 0} Locations
                </span>
              </div>

              <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                {paymentsSummary.locationBreakdown && paymentsSummary.locationBreakdown.length > 0 ? (
                  paymentsSummary.locationBreakdown.map((loc) => {
                    const isSelected = selectedLocationId === loc.id;
                    const pct = paymentsSummary.totalRevenue > 0 ? Math.round((loc.revenue / paymentsSummary.totalRevenue) * 100) : 0;
                    return (
                      <div
                        key={loc.id}
                        onClick={() => setSelectedLocationId(isSelected ? 'all' : loc.id)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-500/10 border-emerald-500/40 ring-1 ring-emerald-500/30'
                            : 'bg-surface-container-low dark:bg-zinc-900 border-border dark:border-dark-border hover:border-emerald-500/30'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-on-surface dark:text-white truncate max-w-[170px]">
                            {loc.name}
                          </span>
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {formatMoney(loc.revenue, paymentsSummary.currency)}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-surface-container-high dark:bg-zinc-800 overflow-hidden mb-1">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                          <span>{loc.count} {loc.count === 1 ? 'payment' : 'payments'}</span>
                          <span className="font-mono font-medium">{pct}% of total</span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-on-surface-variant text-center py-8 italic">
                    No location payments recorded yet.
                  </p>
                )}
              </div>
            </div>

            {/* 2. Service-wise Revenue Breakdown Card */}
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-on-surface dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary" />
                  Service-wise Revenue
                </h3>
                <span className="text-xs text-on-surface-variant font-medium">
                  {paymentsSummary.serviceBreakdown?.length || 0} Services
                </span>
              </div>

              <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                {paymentsSummary.serviceBreakdown && paymentsSummary.serviceBreakdown.length > 0 ? (
                  paymentsSummary.serviceBreakdown.map((svc) => {
                    const isSelected = selectedServiceId === svc.id;
                    const pct = paymentsSummary.totalRevenue > 0 ? Math.round((svc.revenue / paymentsSummary.totalRevenue) * 100) : 0;
                    return (
                      <div
                        key={svc.id}
                        onClick={() => setSelectedServiceId(isSelected ? 'all' : svc.id)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-primary/10 border-primary/40 ring-1 ring-primary/30'
                            : 'bg-surface-container-low dark:bg-zinc-900 border-border dark:border-dark-border hover:border-primary/30'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-on-surface dark:text-white truncate max-w-[170px]">
                            {svc.name}
                          </span>
                          <span className="font-mono font-bold text-on-surface dark:text-white">
                            {formatMoney(svc.revenue, paymentsSummary.currency)}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-surface-container-high dark:bg-zinc-800 overflow-hidden mb-1">
                          <div
                            className="h-full bg-primary rounded-full transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                          <span>{svc.count} {svc.count === 1 ? 'sale' : 'sales'}</span>
                          <span className="font-mono font-medium">{pct}% of total</span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-on-surface-variant text-center py-8 italic">
                    No service payments recorded yet.
                  </p>
                )}
              </div>
            </div>

            {/* 3. Payment Method Breakdown Card */}
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-on-surface dark:text-white flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-blue-500" />
                  Payment Methods
                </h3>
                <span className="text-xs text-on-surface-variant font-medium">Breakdown</span>
              </div>

              <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                {paymentsSummary.methodBreakdown && paymentsSummary.methodBreakdown.length > 0 ? (
                  paymentsSummary.methodBreakdown.map((m) => {
                    const isSelected = paymentMethodFilter === m.method;
                    const pct = paymentsSummary.totalRevenue > 0 ? Math.round((m.revenue / paymentsSummary.totalRevenue) * 100) : 0;
                    const label =
                      m.method === 'CASH'
                        ? 'Cash'
                        : m.method === 'CARD_TERMINAL'
                        ? 'Card Terminal (POS)'
                        : m.method === 'STRIPE_ONLINE'
                        ? 'Stripe Online'
                        : m.method === 'EFT'
                        ? 'EFT / Wire'
                        : m.method;

                    return (
                      <div
                        key={m.method}
                        onClick={() => setPaymentMethodFilter(isSelected ? 'all' : m.method)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-500/10 border-blue-500/40 ring-1 ring-blue-500/30'
                            : 'bg-surface-container-low dark:bg-zinc-900 border-border dark:border-dark-border hover:border-blue-500/30'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-on-surface dark:text-white truncate max-w-[170px]">
                            {label}
                          </span>
                          <span className="font-mono font-bold text-on-surface dark:text-white">
                            {formatMoney(m.revenue, paymentsSummary.currency)}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-surface-container-high dark:bg-zinc-800 overflow-hidden mb-1">
                          <div
                            className="h-full bg-blue-500 rounded-full transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                          <span>{m.count} {m.count === 1 ? 'tx' : 'txs'}</span>
                          <span className="font-mono font-medium">{pct}% volume</span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-on-surface-variant text-center py-8 italic">
                    No payment methods recorded yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Unified Filters & Controls Toolbar ──────────────────────────────── */}
        <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-3 sm:p-3.5 shadow-sm space-y-2.5">
          {/* Top Row: Search Input + Timeframe Presets */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" strokeWidth={1.5} />
              <input
                type="text"
                placeholder={
                  viewMode === 'payments'
                    ? 'Search invoice #, customer, service, amount...'
                    : viewMode === 'unique_visitors'
                    ? 'Search customer name, phone, or email...'
                    : viewMode === 'reviews'
                    ? 'Search review comment, customer, service, ticket #...'
                    : 'Search ticket #, customer, service, phone, comments...'
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-4 py-1.5 bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl text-xs focus:ring-2 focus:ring-primary outline-none transition-all text-on-surface dark:text-white placeholder:text-on-surface-variant w-full font-medium"
              />
            </div>

            {/* Timeframe Presets & Custom Date Picker */}
            <div className="flex flex-wrap items-center gap-1.5 self-start md:self-auto">
              <div className="flex items-center bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl p-1 gap-1 shadow-sm shrink-0">
                {(['Today', 'Week', 'Month', 'Year', 'All', 'Custom'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => handleTimeRangeChange(r)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      timeRange === r
                        ? 'bg-primary text-white shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface dark:hover:text-white'
                    }`}
                  >
                    {r === 'All' ? 'All Time' : r}
                  </button>
                ))}
              </div>

              {/* Custom Date Range Picker */}
              {timeRange === 'Custom' && (
                <div className="flex items-center bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl px-2 py-1 gap-1.5 shadow-sm shrink-0">
                  <CalendarIcon className="w-3.5 h-3.5 text-primary shrink-0" />
                  <DatePicker
                    selectsRange={true}
                    startDate={startDate}
                    endDate={endDate}
                    onChange={(update: [Date | null, Date | null]) => setDateRange(update)}
                    placeholderText="Select date range"
                    className="bg-transparent text-xs text-on-surface dark:text-white outline-none w-[170px] font-medium"
                    isClearable={true}
                    maxDate={new Date()}
                    popperPlacement="bottom-end"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Lower Row: All 4 Dropdowns (SAME LINE without wrapping) + Sort & Asc/Desc */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-border/50 dark:border-dark-border/50">
            {/* The 4 Dropdowns in ONE single line */}
            <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto py-0.5 scrollbar-none">
              {/* 1. Location Select */}
              <div className="flex items-center bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl px-2 py-1 gap-1 shadow-sm shrink-0">
                <MapPin className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                <select
                  value={selectedLocationId}
                  onChange={(e) => setSelectedLocationId(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-on-surface dark:text-zinc-200 outline-none cursor-pointer max-w-[110px] sm:max-w-[125px] truncate"
                >
                  <option value="all" className="dark:bg-zinc-900">All Locations</option>
                  {(locations || []).map((loc: any) => (
                    <option key={loc.id} value={loc.id} className="dark:bg-zinc-900">
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Service Select */}
              <div className="flex items-center bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl px-2 py-1 gap-1 shadow-sm shrink-0">
                <Layers className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                <select
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-on-surface dark:text-zinc-200 outline-none cursor-pointer max-w-[110px] sm:max-w-[125px] truncate"
                >
                  <option value="all" className="dark:bg-zinc-900">All Services</option>
                  {(services || []).map((svc: any) => (
                    <option key={svc.id} value={svc.id} className="dark:bg-zinc-900">
                      {svc.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Rating or Payment Status */}
              {viewMode === 'payments' ? (
                <div className="flex items-center bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl px-2 py-1 gap-1 shadow-sm shrink-0">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <select
                    value={paymentStatusFilter}
                    onChange={(e) => setPaymentStatusFilter(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-on-surface dark:text-zinc-200 outline-none cursor-pointer max-w-[105px] sm:max-w-[120px] truncate"
                  >
                    <option value="all" className="dark:bg-zinc-900">All Statuses</option>
                    <option value="SUCCEEDED" className="dark:bg-zinc-900">✓ Succeeded</option>
                    <option value="PENDING" className="dark:bg-zinc-900">⏳ Pending</option>
                    <option value="REFUNDED" className="dark:bg-zinc-900">↩ Refunded</option>
                    <option value="FAILED" className="dark:bg-zinc-900">✕ Failed</option>
                    <option value="CANCELLED" className="dark:bg-zinc-900">⊘ Cancelled</option>
                  </select>
                </div>
              ) : (
                <div className="flex items-center bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl px-2 py-1 gap-1 shadow-sm shrink-0">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
                  <select
                    value={starFilter}
                    onChange={(e) => setStarFilter(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-on-surface dark:text-zinc-200 outline-none cursor-pointer max-w-[105px] sm:max-w-[120px] truncate"
                  >
                    <option value="all" className="dark:bg-zinc-900">All Ratings</option>
                    <option value="reviewed" className="dark:bg-zinc-900">★ Reviewed</option>
                    <option value="5" className="dark:bg-zinc-900">★ 5 Stars</option>
                    <option value="4" className="dark:bg-zinc-900">★ 4 Stars</option>
                    <option value="3" className="dark:bg-zinc-900">★ 3 Stars</option>
                    <option value="2" className="dark:bg-zinc-900">★ 2 Stars</option>
                    <option value="1" className="dark:bg-zinc-900">★ 1 Star</option>
                    <option value="has_comment" className="dark:bg-zinc-900">💬 Feedback</option>
                  </select>
                </div>
              )}

              {/* 4. Payment Method (When in payments mode) */}
              {viewMode === 'payments' && (
                <div className="flex items-center bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl px-2 py-1 gap-1 shadow-sm shrink-0">
                  <CreditCard className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <select
                    value={paymentMethodFilter}
                    onChange={(e) => setPaymentMethodFilter(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-on-surface dark:text-zinc-200 outline-none cursor-pointer max-w-[105px] sm:max-w-[120px] truncate"
                  >
                    <option value="all" className="dark:bg-zinc-900">All Methods</option>
                    <option value="CASH" className="dark:bg-zinc-900">Cash</option>
                    <option value="CARD_TERMINAL" className="dark:bg-zinc-900">Card POS</option>
                    <option value="STRIPE_ONLINE" className="dark:bg-zinc-900">Stripe</option>
                    <option value="EFT" className="dark:bg-zinc-900">EFT</option>
                    <option value="OTHER" className="dark:bg-zinc-900">Other</option>
                  </select>
                </div>
              )}
            </div>

            {/* Right: Sort Criteria and Sort Desc / Asc Toggle */}
            <div className="flex items-center gap-1.5 shrink-0 self-end lg:self-auto">
              <span className="text-xs text-on-surface-variant font-medium mr-0.5">Sort:</span>
              <div className="flex items-center bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border rounded-xl p-0.5 gap-0.5 shadow-sm">
                {sortOptions.map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setSortBy(opt.key)}
                    className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-all capitalize cursor-pointer ${
                      sortBy === opt.key
                        ? 'bg-primary text-white shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Sort Asc / Desc Direction Button */}
              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                className="flex items-center gap-1 px-2.5 py-1 bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border hover:border-primary/50 text-xs font-semibold text-on-surface dark:text-zinc-200 rounded-xl transition-all shadow-sm cursor-pointer"
                title={sortOrder === 'desc' ? 'Descending order (Click for Ascending)' : 'Ascending order (Click for Descending)'}
              >
                {sortOrder === 'desc' ? (
                  <ArrowDownWideNarrow className="w-3.5 h-3.5 text-primary" />
                ) : (
                  <ArrowUpWideNarrow className="w-3.5 h-3.5 text-primary" />
                )}
                <span className="uppercase text-[10px] tracking-wider font-mono font-bold">
                  {sortOrder}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* ── Content View ────────────────────────────────────────────────────── */}
        {isLoading ? (
          <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-8 space-y-4 shadow-sm">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-16 bg-surface-container-low dark:bg-white/5 animate-pulse rounded-xl" />
            ))}
          </div>
        ) : viewMode === 'unique_visitors' ? (
          /* ── 1. UNIQUE VISITORS VIEW ─────────────────────────────────────── */
          <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl shadow-sm overflow-hidden">
            {uniqueVisitorsList.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border dark:border-dark-border bg-surface-container-low dark:bg-white/[0.02] text-xs uppercase tracking-wider text-on-surface-variant font-semibold">
                      <th className="p-4">Customer</th>
                      <th className="p-4">Contact</th>
                      <th className="p-4 text-center">Visits in Period</th>
                      <th className="p-4 text-center">Avg. Time</th>
                      <th className="p-4">Last Visit</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border dark:divide-dark-border">
                    {uniqueVisitorsList.map((person: any) => (
                      <tr
                        key={person.id}
                        onClick={() => setSelectedCustomer(person.id)}
                        className="hover:bg-surface-container-low dark:hover:bg-white/[0.02] transition-colors group cursor-pointer"
                      >
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-primary/10 dark:bg-primary/20 flex items-center justify-center font-bold text-primary text-sm shrink-0">
                              {(person.name || '?').charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p
                                className={`font-semibold text-sm ${
                                  person.isBlocked ? 'text-red-500 line-through' : 'text-on-surface dark:text-white'
                                }`}
                              >
                                {person.name || 'Anonymous Customer'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="space-y-0.5">
                            {person.phone && (
                              <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                                <Phone className="w-3.5 h-3.5" strokeWidth={1.5} />
                                {person.phone}
                              </div>
                            )}
                            {person.email && (
                              <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                                <Mail className="w-3.5 h-3.5" strokeWidth={1.5} />
                                {person.email}
                              </div>
                            )}
                            {!person.phone && !person.email && (
                              <span className="text-xs text-on-surface-variant">—</span>
                            )}
                          </div>
                        </td>
                        <td className="p-4 text-center">
                          <span className="inline-flex items-center justify-center px-2.5 py-1 text-xs font-semibold bg-primary/10 dark:bg-primary/20 text-primary rounded-full">
                            {person.totalVisits || 0}
                          </span>
                        </td>
                        <td className="p-4 text-center">
                          <span className="text-sm text-on-surface-variant font-medium">
                            {person.avgWaitMinutes || '—'}
                          </span>
                        </td>
                        <td className="p-4">
                          <span className="text-sm text-on-surface-variant">{person.lastVisitLabel || '—'}</span>
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {person.phone && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  router.push(`/dashboard/inbox?phone=${encodeURIComponent(person.phone)}`);
                                }}
                                className="p-2 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-lg transition-colors cursor-pointer"
                                title="Open WhatsApp Chat in Inbox"
                              >
                                <MessageSquare className="w-4 h-4 text-emerald-500" />
                              </button>
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                updateMutation.mutate({
                                  id: person.id,
                                  data: { isBlocked: !person.isBlocked },
                                });
                              }}
                              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                                person.isBlocked
                                  ? 'bg-red-500/20 text-red-600'
                                  : 'text-red-500 hover:bg-red-500/10'
                              }`}
                              title={person.isBlocked ? 'Unblock' : 'Block'}
                            >
                              <ShieldAlert className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-16 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 bg-surface-container-low dark:bg-white/5 rounded-full flex items-center justify-center mb-4">
                  <Users className="w-8 h-8 text-on-surface-variant opacity-40" strokeWidth={1.5} />
                </div>
                <p className="text-lg font-semibold text-on-surface dark:text-white mb-1">No customers found</p>
                <p className="text-sm text-on-surface-variant max-w-sm mb-6">
                  {search
                    ? 'No customers match your search criteria.'
                    : 'No visitors recorded for the selected date range and filters.'}
                </p>
                {!search && (
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg font-medium transition-colors hover:bg-primary-container cursor-pointer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.5} /> Add Customer Manually
                  </button>
                )}
              </div>
            )}
          </div>
        ) : viewMode === 'payments' ? (
          /* ── 3. PAYMENTS RECORDS VIEW (10/10 FINTECH-GRADE TABLE) ────────── */
          !canAccessPayments ? (
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-16 flex flex-col items-center justify-center text-center shadow-sm">
              <div className="w-16 h-16 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mb-4">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <p className="text-lg font-semibold text-on-surface dark:text-white mb-1">Access Restricted</p>
              <p className="text-sm text-on-surface-variant max-w-sm">
                You do not have permission to view billing and payment records. Please reach out to an administrator.
              </p>
            </div>
          ) : isPaymentsLoading ? (
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-8 space-y-4 shadow-sm">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-16 bg-surface-container-low dark:bg-white/5 animate-pulse rounded-xl" />
              ))}
            </div>
          ) : sortedPayments.length > 0 ? (
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border dark:border-dark-border bg-surface-container-low dark:bg-white/[0.02] text-xs uppercase tracking-wider text-on-surface-variant font-semibold">
                      <th className="p-4">Date & Time</th>
                      <th className="p-4">Customer</th>
                      <th className="p-4">Service & Location</th>
                      <th className="p-4">Method & Source</th>
                      <th className="p-4">Invoice / Receipt</th>
                      <th className="p-4 text-right">Amount & Tax</th>
                      <th className="p-4 text-center">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border dark:divide-dark-border text-sm">
                    {sortedPayments.map((payment: any) => {
                      const customerName =
                        payment.customer?.name ||
                        payment.visit?.customer?.name ||
                        payment.appointment?.customer?.name ||
                        'Walk-in Customer';
                      const customerPhone =
                        payment.customer?.phone ||
                        payment.visit?.customer?.phone ||
                        payment.appointment?.customer?.phone ||
                        '';
                      const serviceName =
                        payment.service?.name ||
                        payment.visit?.service?.name ||
                        payment.appointment?.service?.name ||
                        'General Service';
                      const locationName =
                        payment.location?.name ||
                        payment.visit?.location?.name ||
                        payment.appointment?.location?.name ||
                        'Main Location';
                      const invoiceNumber =
                        payment.invoice?.invoiceNumber ||
                        payment.visit?.visitInvoice?.invoiceNumber ||
                        payment.appointment?.visit?.visitInvoice?.invoiceNumber ||
                        null;
                      const visitId = payment.visitId || payment.appointment?.visitId || payment.visit?.id || null;

                      const isRefunded = payment.status === 'REFUNDED';
                      const isPending = payment.status === 'PENDING';
                      const isFailed = payment.status === 'FAILED';
                      const isCancelled = payment.status === 'CANCELLED';
                      const isSucceeded = payment.status === 'SUCCEEDED' || payment.status === 'PAID';

                      const methodLabel =
                        payment.method === 'CASH'
                          ? 'Cash'
                          : payment.method === 'CARD_TERMINAL'
                          ? 'Card POS'
                          : payment.method === 'STRIPE_ONLINE'
                          ? 'Stripe Online'
                          : payment.method === 'EFT'
                          ? 'EFT'
                          : payment.method || 'Other';

                      const createdDate = new Date(payment.createdAt);

                      return (
                        <tr
                          key={payment.id}
                          onClick={() => setSelectedPaymentDetail(payment)}
                          className="hover:bg-surface-container-low/70 dark:hover:bg-white/[0.02] transition-colors group cursor-pointer"
                        >
                          {/* Date & Time */}
                          <td className="p-4 whitespace-nowrap">
                            <div className="flex flex-col">
                              <span className="font-semibold text-on-surface dark:text-white">
                                {createdDate.toLocaleDateString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </span>
                              <span className="text-xs text-on-surface-variant flex items-center gap-1 font-mono">
                                <Clock className="w-3 h-3 text-outline" />
                                {createdDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                          </td>

                          {/* Customer */}
                          <td className="p-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center justify-center shrink-0">
                                {customerName.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-on-surface dark:text-white truncate max-w-[140px]">
                                  {customerName}
                                </p>
                                {customerPhone && (
                                  <p className="text-xs text-on-surface-variant font-mono truncate">{customerPhone}</p>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Service & Location */}
                          <td className="p-4">
                            <div className="min-w-0">
                              <p className="font-medium text-on-surface dark:text-white truncate max-w-[160px]">
                                {serviceName}
                              </p>
                              <p className="text-xs text-on-surface-variant flex items-center gap-1 truncate">
                                <MapPin className="w-3 h-3 text-outline shrink-0" />
                                {locationName}
                              </p>
                            </div>
                          </td>

                          {/* Method & Source */}
                          <td className="p-4 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-high dark:bg-zinc-800 text-xs font-semibold text-on-surface dark:text-zinc-200 border border-border/60 dark:border-dark-border/60">
                                <CreditCard className="w-3 h-3 text-primary" />
                                {methodLabel}
                              </span>
                              {payment.source && (
                                <span className="text-[10px] text-on-surface-variant uppercase tracking-wider font-semibold">
                                  {payment.source === 'CHECKIN' ? 'Check-in Pay' : payment.source === 'CHECKOUT' ? 'Counter Checkout' : payment.source}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Invoice / Receipt */}
                          <td className="p-4 whitespace-nowrap">
                            {invoiceNumber ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (visitId) setSelectedInvoiceVisitId(visitId);
                                }}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-mono font-semibold border border-primary/25 transition-colors cursor-pointer"
                                title="View full tax invoice"
                              >
                                <FileText className="w-3 h-3" />
                                {invoiceNumber}
                              </button>
                            ) : payment.proofUrl ? (
                              <a
                                href={payment.proofUrl.startsWith('/') ? `${getBackendUrl()}${payment.proofUrl}` : payment.proofUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
                              >
                                <ExternalLink className="w-3 h-3" /> Proof Slip
                              </a>
                            ) : (
                              <span className="text-xs text-on-surface-variant italic">No invoice</span>
                            )}
                          </td>

                          {/* Amount & Tax */}
                          <td className="p-4 text-right whitespace-nowrap">
                            <div className="flex flex-col items-end">
                              <span
                                className={`font-mono font-bold text-base ${
                                  isRefunded
                                    ? 'text-red-500 line-through'
                                    : isFailed || isCancelled
                                    ? 'text-zinc-400 line-through'
                                    : 'text-on-surface dark:text-white'
                                }`}
                              >
                                {formatMoney(payment.amount, payment.currency)}
                              </span>
                              {payment.invoice?.totalTax > 0 && (
                                <span className="text-[11px] text-on-surface-variant font-mono">
                                  Incl. {formatMoney(payment.invoice.totalTax, payment.currency)} tax
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Status */}
                          <td className="p-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                isSucceeded
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
                                  : isRefunded
                                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25'
                                  : isFailed
                                  ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25'
                                  : isCancelled
                                  ? 'bg-zinc-500/10 text-zinc-500 dark:text-zinc-400 border border-zinc-500/25'
                                  : 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-300 border border-zinc-500/25'
                              }`}
                            >
                              {isSucceeded && <CheckCircle className="w-3 h-3" />}
                              {isRefunded && <RefreshCw className="w-3 h-3" />}
                              {isFailed && <AlertCircle className="w-3 h-3" />}
                              {isCancelled ? 'Abandoned' : payment.status}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="p-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                              {visitId && (
                                <button
                                  onClick={() => setSelectedInvoiceVisitId(visitId)}
                                  className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                  title="View Invoice"
                                >
                                  <Receipt className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => setSelectedPaymentDetail(payment)}
                                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-surface-container-high dark:bg-zinc-800 text-on-surface dark:text-white hover:bg-primary hover:text-white transition-all cursor-pointer flex items-center gap-1"
                              >
                                Details <ChevronRight className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Table Footer Summary */}
              <div className="p-4 border-t border-border dark:border-dark-border bg-surface-container-low/50 dark:bg-white/[0.01] flex flex-wrap items-center justify-between text-xs text-on-surface-variant">
                <span>
                  Showing <strong className="text-on-surface dark:text-white">{paymentsData.length}</strong> payment transactions
                </span>
                <div className="flex items-center gap-4 font-mono">
                  <span>
                    Gross: <strong className="text-emerald-600 dark:text-emerald-400">{formatMoney(paymentsSummary.totalRevenue, paymentsSummary.currency)}</strong>
                  </span>
                  <span>
                    Tax: <strong className="text-on-surface dark:text-white">{formatMoney(paymentsSummary.totalTaxAmount, paymentsSummary.currency)}</strong>
                  </span>
                  <span>
                    Net: <strong className="text-on-surface dark:text-white">{formatMoney(paymentsSummary.netRevenue, paymentsSummary.currency)}</strong>
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-16 flex flex-col items-center justify-center text-center shadow-sm">
              <div className="w-16 h-16 bg-surface-container-low dark:bg-white/5 rounded-full flex items-center justify-center mb-4">
                <CreditCard className="w-8 h-8 text-on-surface-variant opacity-40" strokeWidth={1.5} />
              </div>
              <p className="text-lg font-semibold text-on-surface dark:text-white mb-1">No payment records found</p>
              <p className="text-sm text-on-surface-variant max-w-sm mb-6">
                {search || paymentStatusFilter !== 'all' || paymentMethodFilter !== 'all'
                  ? 'No transactions match your search query and filters.'
                  : 'No customer payments recorded for the selected timeframe and location.'}
              </p>
              {(search || paymentStatusFilter !== 'all' || paymentMethodFilter !== 'all') && (
                <button
                  onClick={() => {
                    setSearch('');
                    setPaymentStatusFilter('all');
                    setPaymentMethodFilter('all');
                  }}
                  className="px-4 py-2 bg-primary text-white rounded-lg font-medium text-xs transition-colors hover:bg-primary-container cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          )
        ) : (
          /* ── 2. DATE-WISE TIMELINE / REVIEWS VIEW ─────────────────────────── */
          <div className="space-y-6">
            {groupedVisitsByDate.length > 0 ? (
              groupedVisitsByDate.map((group) => (
                <div key={group.dateKey} className="space-y-3">
                  {/* Date Header Ribbon */}
                  <div className="flex items-center gap-2.5 px-1 py-1">
                    <CalendarIcon className="w-4 h-4 text-primary shrink-0" />
                    <h2 className="text-sm font-bold text-on-surface dark:text-white uppercase tracking-wider">
                      {group.label}
                    </h2>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-surface-container-low dark:bg-zinc-800 text-on-surface-variant font-semibold border border-border dark:border-dark-border">
                      {group.visits.length} {viewMode === 'reviews' ? (group.visits.length === 1 ? 'review' : 'reviews') : (group.visits.length === 1 ? 'visit' : 'visits')}
                    </span>
                    <div className="flex-1 h-px bg-border/60 dark:bg-dark-border/60 ml-2" />
                  </div>

                  {/* Visit Cards in this Date Group */}
                  <div className="space-y-3">
                    {group.visits.map((visit: any) => {
                      // Determine true service start: prefer earliest activated step in SEF flow, or visit.serviceStart
                      let actualServiceStart = visit.serviceStart;
                      if (Array.isArray(visit.visitSteps) && visit.visitSteps.length > 0) {
                        const activatedSteps = visit.visitSteps
                          .filter((s: any) => s.activatedAt)
                          .sort((a: any, b: any) => new Date(a.activatedAt).getTime() - new Date(b.activatedAt).getTime());
                        if (activatedSteps.length > 0) {
                          actualServiceStart = activatedSteps[0].activatedAt;
                        }
                      }

                      const waitStart = visit.waitingStart || visit.checkInTime || visit.createdAt;
                      let waitMins = 0;
                      if (actualServiceStart && waitStart) {
                        waitMins = Math.max(0, Math.round((new Date(actualServiceStart).getTime() - new Date(waitStart).getTime()) / 60000));
                      } else if (visit.completedAt && waitStart && !actualServiceStart) {
                        waitMins = Math.max(0, Math.round((new Date(visit.completedAt).getTime() - new Date(waitStart).getTime()) / 60000));
                      }

                      const endTime = visit.completedAt;
                      let durationMins = 0;
                      if (endTime && actualServiceStart) {
                        const diffMs = new Date(endTime).getTime() - new Date(actualServiceStart).getTime();
                        durationMins = Math.max(0, Math.round(diffMs / 60000));
                      } else if (endTime && visit.serviceStart) {
                        const diffMs = new Date(endTime).getTime() - new Date(visit.serviceStart).getTime();
                        durationMins = Math.max(0, Math.round(diffMs / 60000));
                      }

                      const opName =
                        visit.operatorUser?.personalSettings?.fullName ||
                        visit.operatorUser?.personalSettings?.name ||
                        visit.operatorUser?.email?.split('@')[0] ||
                        null;

                      const hasRating = visit.rating !== null && visit.rating !== undefined;

                      return (
                        <div
                          key={visit.id}
                          onClick={() => setSelectedVisit(visit)}
                          className={`bg-card dark:bg-dark-card border rounded-xl p-3 sm:px-4 sm:py-2.5 shadow-sm transition-all hover:shadow-md cursor-pointer group relative overflow-hidden ${
                            hasRating
                              ? 'border-border dark:border-dark-border hover:border-amber-500/50 dark:hover:border-amber-500/50'
                              : 'border-border dark:border-dark-border hover:border-primary/50 dark:hover:border-primary/50'
                          }`}
                        >
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                            {/* Left: Ticket ID, Customer Details, Service & Queue */}
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex flex-col items-center justify-center font-mono font-bold shrink-0 border ${
                                  hasRating
                                    ? 'bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/25'
                                    : 'bg-primary/10 dark:bg-primary/20 text-primary border-primary/20'
                                }`}
                              >
                                <span className="text-[11px] font-bold leading-none">
                                  {visit.displayId || '—'}
                                </span>
                              </div>

                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h3
                                    onClick={(e) => {
                                      if (visit.customer?.id) {
                                        e.stopPropagation();
                                        setSelectedCustomer(visit.customer.id);
                                      }
                                    }}
                                    className="font-bold text-xs sm:text-sm text-on-surface dark:text-white hover:text-primary transition-colors hover:underline truncate"
                                  >
                                    {visit.customer?.name || 'Walk-in Guest'}
                                  </h3>

                                  {/* Status Badge */}
                                  <span
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider border leading-none ${
                                      visit.currentState === 'COMPLETED'
                                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                                        : visit.currentState === 'IN_SERVICE' || visit.currentState === 'SERVING'
                                        ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/20 animate-pulse'
                                        : visit.currentState === 'WAITING' || visit.currentState === 'CHECKED_IN'
                                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                                        : visit.currentState === 'CANCELLED'
                                        ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
                                        : 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20'
                                    }`}
                                  >
                                    {visit.currentState.replace(/_/g, ' ')}
                                  </span>

                                  {visit.service?.name && (
                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-surface-container-low dark:bg-zinc-800 text-on-surface-variant border border-border dark:border-dark-border leading-none truncate max-w-[150px]">
                                      {visit.service.name}
                                    </span>
                                  )}

                                  {visit.queue?.name && (
                                    <span className="text-[10px] text-outline truncate max-w-[140px]">
                                      · {visit.queue.name}
                                    </span>
                                  )}

                                  {visit.location?.name && (
                                    <span className="text-[10px] text-outline flex items-center gap-0.5 truncate max-w-[130px]">
                                      <MapPin className="w-2.5 h-2.5 shrink-0" />
                                      {visit.location.name}
                                    </span>
                                  )}
                                </div>

                                {/* Contact snippet */}
                                <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-on-surface-variant">
                                  {visit.customer?.phone && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        router.push(`/dashboard/inbox?phone=${encodeURIComponent(visit.customer.phone)}`);
                                      }}
                                      className="flex items-center gap-1 font-mono text-[10px] sm:text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                      title="Open WhatsApp chat in Inbox"
                                    >
                                      <MessageSquare className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                                      {visit.customer.phone}
                                    </button>
                                  )}
                                  {visit.customer?.email && (
                                    <span className="flex items-center gap-1 text-[10px] sm:text-[11px] truncate max-w-[180px]">
                                      <Mail className="w-2.5 h-2.5 text-outline shrink-0" />
                                      {visit.customer.email}
                                    </span>
                                  )}
                                  {opName && (
                                    <span className="flex items-center gap-1 text-[10px] sm:text-[11px] text-primary font-medium truncate max-w-[160px]">
                                      <User className="w-2.5 h-2.5 shrink-0" />
                                      Served by: {opName}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Right: Compact Milestones, Star Rating Badge, & Quick Action (All on same line) */}
                            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 justify-end self-end lg:self-center">
                              {/* Timeline Milestones - compact stepper */}
                              <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-dark-border text-[10px] font-mono">
                                <div className="text-center px-1">
                                  <p className="text-[8px] text-outline uppercase font-sans font-bold leading-tight">Created</p>
                                  <p className="font-semibold text-on-surface dark:text-zinc-200 leading-tight">
                                    {new Date(visit.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                </div>

                                <ArrowRight className="w-2.5 h-2.5 text-outline shrink-0" />

                                <div className="text-center px-1">
                                  <p className="text-[8px] text-outline uppercase font-sans font-bold leading-tight">Wait</p>
                                  <p className="font-semibold text-amber-600 dark:text-amber-400 leading-tight">
                                    {waitMins > 0 ? `${waitMins}m` : '0m'}
                                  </p>
                                </div>

                                <ArrowRight className="w-2.5 h-2.5 text-outline shrink-0" />

                                <div className="text-center px-1">
                                  <p className="text-[8px] text-outline uppercase font-sans font-bold leading-tight">Service</p>
                                  <p className="font-semibold text-blue-600 dark:text-blue-400 leading-tight">
                                    {actualServiceStart
                                      ? new Date(actualServiceStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                      : '—'}
                                  </p>
                                </div>

                                <ArrowRight className="w-2.5 h-2.5 text-outline shrink-0" />

                                <div className="text-center px-1">
                                  <p className="text-[8px] text-outline uppercase font-sans font-bold leading-tight">
                                    {visit.currentState === 'NO_SHOW' ? 'Status' : visit.currentState === 'CANCELLED' ? 'Status' : 'Done'}
                                  </p>
                                  <p className={`font-semibold leading-tight ${
                                    visit.currentState === 'NO_SHOW' || visit.currentState === 'CANCELLED'
                                      ? 'text-zinc-500 dark:text-zinc-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  }`}>
                                    {visit.currentState === 'NO_SHOW'
                                      ? 'No-Show'
                                      : visit.currentState === 'CANCELLED'
                                      ? 'Cancelled'
                                      : visit.completedAt
                                      ? new Date(visit.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                      : visit.currentState === 'IN_SERVICE'
                                      ? (durationMins > 0 ? `${durationMins}m` : 'Active')
                                      : '—'}
                                  </p>
                                </div>
                              </div>

                              {/* Customer Rating if available */}
                              {hasRating && (
                                <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] font-bold text-amber-700 dark:text-amber-300 shadow-sm shrink-0">
                                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                  <span>{visit.rating}/5</span>
                                </div>
                              )}

                              {/* Quick Action Button */}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedVisit(visit);
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-surface-container-high dark:bg-zinc-800 text-on-surface dark:text-white hover:bg-primary hover:text-white transition-all flex items-center gap-0.5 cursor-pointer shrink-0"
                              >
                                Details <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Customer written review feedback snippet with quote styling */}
                          {visit.feedbackText && (
                            <div className="mt-2 pt-2 border-t border-border/50 dark:border-dark-border/50 flex items-start gap-2 text-xs bg-amber-500/[0.04] dark:bg-amber-500/[0.07] -mx-3 -mb-3 sm:-mx-4 sm:-mb-2.5 px-3 py-1.5 rounded-b-xl">
                              <Quote className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5 opacity-80" />
                              <div className="flex-1">
                                <p className="italic text-zinc-700 dark:text-zinc-200 text-xs">
                                  &ldquo;{visit.feedbackText}&rdquo;
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            ) : (
              <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-16 flex flex-col items-center justify-center text-center shadow-sm">
                <div className="w-16 h-16 bg-surface-container-low dark:bg-white/5 rounded-full flex items-center justify-center mb-4">
                  {viewMode === 'reviews' ? (
                    <Star className="w-8 h-8 text-amber-500/50" />
                  ) : (
                    <CalendarIcon className="w-8 h-8 text-on-surface-variant opacity-40" strokeWidth={1.5} />
                  )}
                </div>
                <p className="text-lg font-semibold text-on-surface dark:text-white mb-1">
                  {viewMode === 'reviews' ? 'No reviews found' : 'No visit records found'}
                </p>
                <p className="text-sm text-on-surface-variant max-w-sm mb-6">
                  {search
                    ? 'No records match your search query.'
                    : viewMode === 'reviews'
                    ? 'No customer reviews recorded for the selected date range and filters.'
                    : 'No visits match the selected date range, location, and service filters.'}
                </p>
                {!search && viewMode !== 'reviews' && (
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg font-medium transition-colors hover:bg-primary-container cursor-pointer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.5} /> Create Visit
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Payment Detail Slide-over / Modal ───────────────────────────────── */}
      {selectedPaymentDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl max-w-lg w-full p-6 shadow-2xl relative space-y-5 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedPaymentDetail(null)}
              className="absolute top-4 right-4 p-2 text-on-surface-variant hover:text-on-surface dark:hover:text-white rounded-xl hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                <CreditCard className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface dark:text-white">Payment Details</h3>
                <p className="text-xs text-on-surface-variant font-mono">
                  ID: {selectedPaymentDetail.id}
                </p>
              </div>
            </div>

            {/* Amount Banner */}
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-emerald-700 dark:text-emerald-300">
                  Total Paid
                </p>
                <p className="text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  {formatMoney(selectedPaymentDetail.amount, selectedPaymentDetail.currency)}
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                  selectedPaymentDetail.status === 'SUCCEEDED'
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : selectedPaymentDetail.status === 'REFUNDED'
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    : 'bg-zinc-500/20 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {selectedPaymentDetail.status}
              </span>
            </div>

            {/* Breakdown Grid */}
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-border/50 dark:border-dark-border/50">
                <span className="text-on-surface-variant">Customer</span>
                <span className="font-semibold text-on-surface dark:text-white">
                  {selectedPaymentDetail.customer?.name || selectedPaymentDetail.visit?.customer?.name || 'Walk-in'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border/50 dark:border-dark-border/50">
                <span className="text-on-surface-variant">Phone / Email</span>
                <span className="font-mono text-on-surface dark:text-white">
                  {selectedPaymentDetail.customer?.phone || selectedPaymentDetail.visit?.customer?.phone || '—'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border/50 dark:border-dark-border/50">
                <span className="text-on-surface-variant">Service</span>
                <span className="font-semibold text-on-surface dark:text-white">
                  {selectedPaymentDetail.service?.name || selectedPaymentDetail.visit?.service?.name || 'General Service'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border/50 dark:border-dark-border/50">
                <span className="text-on-surface-variant">Location</span>
                <span className="font-semibold text-on-surface dark:text-white">
                  {selectedPaymentDetail.location?.name || selectedPaymentDetail.visit?.location?.name || '—'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border/50 dark:border-dark-border/50">
                <span className="text-on-surface-variant">Payment Method</span>
                <span className="font-semibold text-on-surface dark:text-white">
                  {selectedPaymentDetail.method}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border/50 dark:border-dark-border/50">
                <span className="text-on-surface-variant">Date & Time</span>
                <span className="font-mono text-on-surface dark:text-white">
                  {new Date(selectedPaymentDetail.createdAt).toLocaleString()}
                </span>
              </div>
              {selectedPaymentDetail.invoice?.invoiceNumber && (
                <div className="flex justify-between py-1.5 border-b border-border/50 dark:border-dark-border/50">
                  <span className="text-on-surface-variant">Invoice Number</span>
                  <span className="font-mono font-bold text-primary">
                    {selectedPaymentDetail.invoice.invoiceNumber}
                  </span>
                </div>
              )}
              {selectedPaymentDetail.stripePaymentIntentId && (
                <div className="flex justify-between py-1.5 border-b border-border/50 dark:border-dark-border/50">
                  <span className="text-on-surface-variant">Stripe Intent</span>
                  <span className="font-mono text-[11px] text-on-surface-variant truncate max-w-[200px]">
                    {selectedPaymentDetail.stripePaymentIntentId}
                  </span>
                </div>
              )}
            </div>

            {/* Actions: View Invoice, Refund */}
            <div className="flex items-center gap-3 pt-2">
              {(selectedPaymentDetail.visitId || selectedPaymentDetail.visit?.id) && (
                <button
                  onClick={() => {
                    setSelectedInvoiceVisitId(selectedPaymentDetail.visitId || selectedPaymentDetail.visit?.id);
                  }}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-primary text-white font-semibold text-xs hover:bg-primary-container transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4" /> View Full Invoice
                </button>
              )}
              {selectedPaymentDetail.status === 'SUCCEEDED' && (
                <button
                  onClick={() => {
                    if (window.confirm('Are you sure you want to refund this payment?')) {
                      refundMutation.mutate({ paymentId: selectedPaymentDetail.id, reason: 'Customer requested refund' });
                    }
                  }}
                  disabled={refundMutation.isPending}
                  className="px-4 py-2.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-400 font-semibold text-xs hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refundMutation.isPending ? 'animate-spin' : ''}`} />
                  Refund Payment
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Invoice Modal for Instant PDF Preview/Download ──────────────────── */}
      <InvoiceModal
        isOpen={!!selectedInvoiceVisitId}
        visitId={selectedInvoiceVisitId}
        onClose={() => setSelectedInvoiceVisitId(null)}
      />

      <CreateVisitModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      <CustomerDrawer
        isOpen={!!selectedCustomer}
        onClose={() => setSelectedCustomer(null)}
        customerId={selectedCustomer}
        onOpenPayments={(q) => {
          setViewMode('payments');
          if (q) setSearch(q);
        }}
      />
      {selectedVisit && (
        <VisitDrawer
          isOpen={!!selectedVisit}
          onClose={() => setSelectedVisit(null)}
          visit={selectedVisit}
        />
      )}
    </AdminLayout>
  );
}
