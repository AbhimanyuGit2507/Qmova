import React, { useState, useMemo } from 'react';
import { useBoardQuery } from '@/hooks/useBoardQuery';
import { LoadProblem } from '@/components/offline/LoadProblem';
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
  Sparkles,
  X,
  MessageCircle,
  CreditCard,
  Download,
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
} from 'lucide-react';
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import { canAccessPath } from '@/lib/navigation';
import { useAuth } from '../../../components/AuthContext';
import { AddCustomerDialog } from '../../../components/customers/AddCustomerDialog';
import { VisitSheet } from '../../../components/visit-sheet';
import { DuplicatesBanner } from '../../../components/customers/MergeDuplicatesDialog';
import {
  Badge,
  Button,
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
import { cn } from '../../../lib/utils';
import { downloadFile } from '@/lib/download';
import { useLocation } from '../../../components/LocationContext';
import { fromBranchWall } from '@/lib/branch-time';
import { useListZone } from '@/hooks/useBranchZone';
import { useRouter } from 'next/router';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { toast } from 'sonner';
import { useNow } from '../../../components/visit-sheet/useNow';

export default function RecordsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { allowedLocations: locations } = useLocation();
  const queryClient = useQueryClient();

  // Role access check for payments sub-page
  const canAccessPayments = user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const canDownload = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const download = useMutation({
    mutationFn: () => downloadFile('/customer/export', 'customers.csv'),
    onSuccess: () => toast.success('The file is downloaded.'),
    onError: (err: Error) => toast.error(err.message),
  });

  // ── View Mode: Timeline vs Reviews & Ratings vs Unique Visitors ──────────
  const [viewMode, setViewMode] = useState<'timeline' | 'reviews' | 'unique_visitors'>('timeline');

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
  const nowMs = useNow(60_000);
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  // Modal & Drawer State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);
  const [selectedVisit, setSelectedVisit] = useState<AnyFixMe | null>(null);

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
      fetchApi<AnyFixMe[]>(
        `/service${selectedLocationId && selectedLocationId !== 'all' ? `?locationId=${selectedLocationId}` : ''}`,
      ),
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

  const tz = useListZone(selectedLocationId);
  const effectiveEndDate = endDate || startDate;
  const customRangeParam =
    timeRange === 'Custom' && startDate && effectiveEndDate
      ? `&startDate=${fromBranchWall(startDate, tz).toISOString()}&endDate=${fromBranchWall(effectiveEndDate, tz).toISOString()}`
      : '';

  const locParam = selectedLocationId && selectedLocationId !== 'all' ? `&locationId=${selectedLocationId}` : '';
  const svcParam = selectedServiceId && selectedServiceId !== 'all' ? `&serviceId=${selectedServiceId}` : '';

  // Pass rating filter to server when in reviews view or when explicit star filter is set
  const ratingQueryParam =
    starFilter !== 'all'
      ? `&rating=${starFilter}`
      : viewMode === 'reviews'
      ? '&rating=reviewed'
      : '';

  const {
    data: visitsResponse,
    isLoading: isVisitsLoading,
    unavailable: visitsUnavailable,
    refetch: refetchVisits,
  } = useBoardQuery({
    what: 'customer visits',
    queryKey: ['visits', 'records', timeParam, customRangeParam, selectedLocationId, selectedServiceId, ratingQueryParam, tz],
    queryFn: () =>
      fetchApi<{ data: AnyFixMe[]; meta: AnyFixMe }>(
        `/visits?scope=records&timeframe=${timeParam}&limit=1000${locParam}${svcParam}${customRangeParam}${ratingQueryParam}&tz=${encodeURIComponent(tz)}`,
      ),
  });
  const visitsRaw: AnyFixMe[] = visitsResponse?.data || [];

  // Also query count of reviews across the tenant/filter for tab badges
  const { data: allReviewsResponse } = useQuery({
    queryKey: ['visits', 'records', 'reviews-count', timeParam, customRangeParam, selectedLocationId, selectedServiceId, tz],
    queryFn: () =>
      fetchApi<{ data: AnyFixMe[]; meta: AnyFixMe }>(
        `/visits?scope=records&timeframe=${timeParam}&limit=1000${locParam}${svcParam}${customRangeParam}&rating=reviewed&tz=${encodeURIComponent(tz)}`,
      ),
  });
  const allReviewedVisits: AnyFixMe[] = allReviewsResponse?.data || [];
  const totalReviewsCount = allReviewedVisits.length;

  // ── Query All Customers (for complete profile details & all-time merge) ───
  const {
    data: customersData,
    isLoading: isCustomersLoading,
    isError: customersFailed,
    refetch: refetchCustomers,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['customers'],
    queryFn: async ({ pageParam }) => {
      const url = pageParam ? `/customer?cursor=${pageParam}&limit=100` : '/customer?limit=100';
      return fetchApi(url);
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage: AnyFixMe) => lastPage?.nextCursor,
  });
  const allCustomers: AnyFixMe[] = customersData?.pages.flatMap((page) => page?.items || []) || [];

  // ── Customer Block / Unblock Mutation ─────────────────────────────────────
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: AnyFixMe }) =>
      fetchApi(`/customer/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      toast.success('Customer profile updated');
    },
    onError: () => toast.error('Failed to update customer'),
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
      list = list.filter((v: AnyFixMe) => v.rating !== null && v.rating !== undefined);
    } else if (starFilter === 'has_comment') {
      list = list.filter((v: AnyFixMe) => Boolean(v.feedbackText && v.feedbackText.trim()));
    } else if (['1', '2', '3', '4', '5'].includes(starFilter)) {
      const starNum = Number(starFilter);
      list = list.filter((v: AnyFixMe) => Math.round(Number(v.rating)) === starNum);
    } else if (viewMode === 'reviews') {
      list = list.filter((v: AnyFixMe) => v.rating !== null && v.rating !== undefined);
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((v: AnyFixMe) =>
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
    const map = new Map<string, { dateObj: Date; visits: AnyFixMe[] }>();

    filteredVisits.forEach((v: AnyFixMe) => {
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

    const groups: { dateKey: string; label: string; dateObj: Date; visits: AnyFixMe[] }[] = [];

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
    const customerMap = new Map<string, { customer: AnyFixMe; visits: AnyFixMe[] }>();

    filteredVisits.forEach((v: AnyFixMe) => {
      const c = v.customer;
      if (!c) return;
      if (!customerMap.has(c.id)) {
        customerMap.set(c.id, { customer: c, visits: [] });
      }
      customerMap.get(c.id)!.visits.push(v);
    });

    // If 'All Time' and no active filters/search, include existing customers with 0 visits
    if (timeRange === 'All' && selectedLocationId === 'all' && selectedServiceId === 'all' && !search.trim()) {
      allCustomers.forEach((c: AnyFixMe) => {
        if (!customerMap.has(c.id)) {
          customerMap.set(c.id, { customer: c, visits: [] });
        }
      });
    }

    const list = Array.from(customerMap.values()).map(({ customer, visits }) => {
      let totalWaitMs = 0;
      let completedCount = 0;
      let maxVisitMs = 0;

      visits.forEach((v: AnyFixMe) => {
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
        const diffDays = Math.floor((nowMs - maxVisitMs) / 86400000);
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
  }, [filteredVisits, allCustomers, timeRange, selectedLocationId, selectedServiceId, search, sortBy, sortOrder, nowMs]);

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
    return [
      { key: 'date', label: 'Date' },
      { key: 'duration', label: 'Duration' },
      { key: 'name', label: 'Name' },
    ];
  }, [viewMode]);

  // Each view has its own sort keys; fall back to the first when switching.
  if (!sortOptions.some((o) => o.key === sortBy)) {
    setSortBy(sortOptions[0].key);
  }

  // ── Standard Filtered Summary Stats ───────────────────────────────────────
  const stats = useMemo(() => {
    const totalVisitsCount = filteredVisits.length;
    const uniqueCustomerIds = new Set(
      filteredVisits.map((v: AnyFixMe) => v.customerId || v.customer?.id).filter(Boolean),
    );
    const uniqueCount =
      uniqueCustomerIds.size > 0
        ? uniqueCustomerIds.size
        : timeRange === 'All' && selectedLocationId === 'all' && selectedServiceId === 'all'
        ? allCustomers.length
        : 0;

    const avgVisitsPerCustomer = uniqueCount > 0 ? (totalVisitsCount / uniqueCount).toFixed(1) : '0';

    const completedVisits = filteredVisits.filter(
      (v: AnyFixMe) => v.currentState === 'COMPLETED' && v.completedAt && v.serviceStart,
    );
    let avgDurationStr = '—';
    if (completedVisits.length > 0) {
      const totalMs = completedVisits.reduce((acc: number, v: AnyFixMe) => {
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
    <AdminLayout pageTitle="Customers">
      <Head>
        <title>Customers | Qmova</title>
      </Head>

      <div className="w-full space-y-3.5">
        <h1 className="sr-only">Customers</h1>

        {/* ── View Mode, Timeframe & Actions Bar ───────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tabs<'timeline' | 'reviews' | 'unique_visitors'>
              variant="pills"
              value={viewMode}
              onChange={setViewMode}
              items={[
                {
                  id: 'timeline',
                  label: 'Visits',
                  icon: <Clock className="size-3.5" />,
                  badge: stats.totalVisitsCount,
                },
                {
                  id: 'reviews',
                  label: 'Reviews & Ratings',
                  icon: <Star className="size-3.5 fill-amber-400 text-amber-500" />,
                  badge: totalReviewsCount,
                },
                {
                  id: 'unique_visitors',
                  label: 'People',
                  icon: <Users className="size-3.5" />,
                  badge: stats.uniqueCount,
                },
              ]}
            />

            <div className="flex flex-wrap items-center gap-2">
              <Tabs<'Today' | 'Week' | 'Month' | 'Year' | 'All' | 'Custom'>
                variant="pills"
                value={timeRange}
                onChange={handleTimeRangeChange}
                items={[
                  { id: 'Today', label: 'Today' },
                  { id: 'Week', label: 'Week' },
                  { id: 'Month', label: 'Month' },
                  { id: 'Year', label: 'Year' },
                  { id: 'All', label: 'All time' },
                  { id: 'Custom', label: 'Custom' },
                ]}
              />

              {timeRange === 'Custom' && (
                <div className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-input bg-card px-2.5">
                  <CalendarIcon className="size-3.5 shrink-0 text-primary" />
                  <DatePicker
                    selectsRange={true}
                    startDate={startDate}
                    endDate={endDate}
                    onChange={(update: [Date | null, Date | null]) => setDateRange(update)}
                    placeholderText="Select date range"
                    className="w-[165px] bg-transparent text-xs font-medium text-on-surface outline-none"
                    isClearable={true}
                    maxDate={new Date()}
                    popperPlacement="bottom-end"
                  />
                </div>
              )}

              {canAccessPayments && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.push('/dashboard/payments')}
                >
                  <CreditCard className="size-4" />
                  Payments
                </Button>
              )}
              {canAccessPath(user, '/dashboard/marketing') && (
                <Button type="button" variant="outline" size="sm" onClick={() => router.push('/dashboard/marketing')}>
                  <Mail className="size-4" />
                  Email news
                </Button>
              )}
              {canDownload && (
                <Button type="button" variant="outline" size="sm" loading={download.isPending} onClick={() => download.mutate()}>
                  <Download className="size-4" />
                  Download list
                </Button>
              )}
              <Button type="button" size="sm" onClick={() => setIsModalOpen(true)}>
                <Plus className="size-4" />
                Add customer
              </Button>
            </div>
          </div>

          <DuplicatesBanner enabled={canAccessPayments} />

          {/* Quick Active Filter Pill Notification */}
          {(starFilter !== 'all' || selectedServiceId !== 'all' || selectedLocationId !== 'all') && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-on-surface-variant">Showing only:</span>
              {starFilter !== 'all' && (
                <Badge tone="warning" size="sm" className="gap-1.5">
                  <Star className="size-3 fill-amber-400 text-amber-500" />
                  {starFilter === 'reviewed'
                    ? 'With a rating'
                    : starFilter === 'has_comment'
                    ? 'With a comment'
                    : `${starFilter} Stars`}
                  <button
                    type="button"
                    onClick={() => setStarFilter('all')}
                    className="ml-0.5 cursor-pointer hover:text-danger"
                    aria-label="Clear rating filter"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              )}
              {selectedServiceId !== 'all' && (
                <Badge tone="info" size="sm" className="gap-1.5">
                  Service Filter
                  <button
                    type="button"
                    onClick={() => setSelectedServiceId('all')}
                    className="ml-0.5 cursor-pointer hover:text-danger"
                    aria-label="Clear service filter"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              )}
              {selectedLocationId !== 'all' && (
                <Badge tone="info" size="sm" className="gap-1.5">
                  Location Filter
                  <button
                    type="button"
                    onClick={() => setSelectedLocationId('all')}
                    className="ml-0.5 cursor-pointer hover:text-danger"
                    aria-label="Clear location filter"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              )}
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={() => {
                  setStarFilter('all');
                  setSelectedServiceId('all');
                  setSelectedLocationId('all');
                }}
              >
                Clear all
              </Button>
            </div>
          )}
        </div>

        {/* ── Compact KPI Strip ───────────────────────────────────────────────── */}
        {viewMode === 'reviews' ? (
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <MetricTile
              density="compact"
              tone="warning"
              label="Average rating"
              icon={<Star className="size-3.5 fill-amber-400 text-amber-500" />}
              value={
                <span className="inline-flex items-baseline gap-1 font-mono tabular-nums">
                  {reviewAnalytics.avgRating}
                  {reviewAnalytics.avgRating !== '—' && (
                    <span className="font-sans text-xs font-normal text-on-surface-variant">/ 5.0</span>
                  )}
                </span>
              }
              sublabel={
                reviewAnalytics.totalReviews > 0 ? `${reviewAnalytics.csatPercentage}% CSAT` : 'No reviews yet'
              }
            />
            <MetricTile
              density="compact"
              tone="primary"
              label="Ratings"
              icon={<BarChart2 className="size-3.5" />}
              value={<span className="font-mono tabular-nums">{reviewAnalytics.totalReviews}</span>}
            />
            <MetricTile
              density="compact"
              label="With a comment"
              icon={<MessageCircle className="size-3.5" />}
              value={<span className="font-mono tabular-nums">{reviewAnalytics.commentsCount}</span>}
            />
            <MetricTile
              density="compact"
              label="Best rated service"
              icon={<Sparkles className="size-3.5 text-amber-500" />}
              value={
                <span className="block truncate text-sm font-semibold">
                  {reviewAnalytics.topService
                    ? `${reviewAnalytics.topService.name} (${reviewAnalytics.topService.avgRating} ★)`
                    : '—'}
                </span>
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <MetricTile
              density="compact"
              tone="primary"
              label={viewMode === 'unique_visitors' ? 'People' : 'Customers'}
              icon={<Users className="size-3.5" />}
              value={<span className="font-mono tabular-nums">{stats.uniqueCount}</span>}
            />
            <MetricTile
              density="compact"
              label="Total Visits"
              icon={<BarChart2 className="size-3.5" />}
              value={<span className="font-mono tabular-nums">{stats.totalVisitsCount}</span>}
            />
            <MetricTile
              density="compact"
              label="Visits per person"
              icon={<Clock className="size-3.5" />}
              value={<span className="font-mono tabular-nums">{stats.avgVisitsPerCustomer}</span>}
            />
            <MetricTile
              density="compact"
              label="Average visit"
              icon={<Timer className="size-3.5" />}
              value={<span className="font-mono tabular-nums">{stats.avgDurationStr}</span>}
            />
          </div>
        )}

        {/* ── Reviews Analytics Dashboard Section (Visible in Reviews Mode) ─── */}
        {viewMode === 'reviews' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* 1. Star Distribution Card */}
            <SectionCard>
              <SectionCardHeader
                icon={<Star className="size-4 fill-amber-400 text-amber-500" />}
                title="Stars"
                actions={
                  starFilter !== 'all' ? (
                    <Button type="button" variant="link" size="xs" onClick={() => setStarFilter('all')}>
                      Clear Filter
                    </Button>
                  ) : undefined
                }
              />
              <SectionCardBody className="space-y-2">
                {reviewAnalytics.starCounts.map(({ star, count, pct }) => {
                  const isSelected = starFilter === String(star);
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setStarFilter(isSelected ? 'all' : String(star))}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-3 rounded-lg p-1.5 transition-colors',
                        isSelected ? 'bg-amber-500/15 ring-1 ring-amber-500/50' : 'hover:bg-muted/50',
                      )}
                    >
                      <span className="flex w-9 shrink-0 items-center gap-1 text-left text-xs font-semibold tabular-nums text-on-surface">
                        {star} <Star className="inline size-3 fill-amber-400 text-amber-500" />
                      </span>
                      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-amber-400 transition-all duration-500 dark:bg-amber-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-14 shrink-0 text-right font-mono text-xs font-medium tabular-nums text-on-surface-variant">
                        {count} ({pct}%)
                      </span>
                    </button>
                  );
                })}
              </SectionCardBody>
            </SectionCard>

            {/* 2. Overall Service Rating Breakdown Card */}
            <SectionCard>
              <SectionCardHeader
                icon={<Layers className="size-4 text-primary" />}
                title="Rating per service"
                actions={
                  <Badge tone="neutral" size="sm" className="tabular-nums">
                    {reviewAnalytics.serviceBreakdown.length} Services
                  </Badge>
                }
              />
              <SectionCardBody>
                <div className="max-h-[220px] space-y-2 overflow-y-auto pr-1">
                  {reviewAnalytics.serviceBreakdown.length > 0 ? (
                    reviewAnalytics.serviceBreakdown.map((svc) => {
                      const isSelected = selectedServiceId === svc.id;
                      return (
                        <div
                          key={svc.id}
                          onClick={() => setSelectedServiceId(isSelected ? 'all' : svc.id)}
                          className={cn(
                            'cursor-pointer rounded-lg border p-2.5 transition-colors',
                            isSelected
                              ? 'border-primary/40 bg-primary/10'
                              : 'border-border bg-muted/30 hover:border-primary/30',
                          )}
                        >
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="max-w-[170px] truncate font-semibold text-on-surface">
                              {svc.name}
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-warning">
                              <Star className="size-3 fill-amber-400 text-amber-500" />
                              {svc.avgRating} / 5
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs text-on-surface-variant">
                            <span>
                              {svc.count} {svc.count === 1 ? 'review' : 'reviews'}
                            </span>
                            {svc.feedbackCount > 0 && (
                              <span className="font-medium text-primary">{svc.feedbackCount} with comments</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="py-8 text-center text-xs italic text-on-surface-variant">
                      No service reviews recorded yet.
                    </p>
                  )}
                </div>
              </SectionCardBody>
            </SectionCard>

            {/* 3. Overall Location Rating Breakdown Card */}
            <SectionCard>
              <SectionCardHeader
                icon={<MapPin className="size-4 text-primary" />}
                title="Rating per branch"
                actions={
                  <Badge tone="neutral" size="sm" className="tabular-nums">
                    {reviewAnalytics.locationBreakdown.length} Locations
                  </Badge>
                }
              />
              <SectionCardBody>
                <div className="max-h-[220px] space-y-2 overflow-y-auto pr-1">
                  {reviewAnalytics.locationBreakdown.length > 0 ? (
                    reviewAnalytics.locationBreakdown.map((loc) => {
                      const isSelected = selectedLocationId === loc.id;
                      return (
                        <div
                          key={loc.id}
                          onClick={() => setSelectedLocationId(isSelected ? 'all' : loc.id)}
                          className={cn(
                            'cursor-pointer rounded-lg border p-2.5 transition-colors',
                            isSelected
                              ? 'border-primary/40 bg-primary/10'
                              : 'border-border bg-muted/30 hover:border-primary/30',
                          )}
                        >
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="max-w-[170px] truncate font-semibold text-on-surface">
                              {loc.name}
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-warning">
                              <Star className="size-3 fill-amber-400 text-amber-500" />
                              {loc.avgRating} / 5
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs text-on-surface-variant">
                            <span>
                              {loc.count} {loc.count === 1 ? 'review' : 'reviews'}
                            </span>
                            {loc.feedbackCount > 0 && (
                              <span className="font-medium text-primary">{loc.feedbackCount} with comments</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="py-8 text-center text-xs italic text-on-surface-variant">
                      No location reviews recorded yet.
                    </p>
                  )}
                </div>
              </SectionCardBody>
            </SectionCard>
          </div>
        )}

        {/* ── Single-Line Compact Filters & Sort Toolbar ──────────────────────── */}
        <SectionCard>
          <SectionCardBody className="flex flex-wrap items-center justify-between gap-2 p-2.5">
            <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[190px] max-w-xs flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-on-surface-variant" strokeWidth={1.75} />
                <Input
                  type="text"
                  placeholder={
                    viewMode === 'unique_visitors'
                      ? 'Search customer name, phone, email...'
                      : viewMode === 'reviews'
                      ? 'Search review, customer, ticket #...'
                      : 'Search ticket #, customer, phone...'
                  }
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <select
                value={selectedLocationId}
                onChange={(e) => setSelectedLocationId(e.target.value)}
                aria-label="Location filter"
                className={cn(fieldBase, 'h-8 w-auto max-w-[155px] text-xs')}
              >
                <option value="all">All Locations</option>
                {(locations || []).map((loc: AnyFixMe) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedServiceId}
                onChange={(e) => setSelectedServiceId(e.target.value)}
                aria-label="Service filter"
                className={cn(fieldBase, 'h-8 w-auto max-w-[155px] text-xs')}
              >
                <option value="all">All Services</option>
                {(services || []).map((svc: AnyFixMe) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name}
                  </option>
                ))}
              </select>

              {viewMode !== 'unique_visitors' && (
                <select
                  value={starFilter}
                  onChange={(e) => setStarFilter(e.target.value)}
                  aria-label="Rating filter"
                  className={cn(fieldBase, 'h-8 w-auto max-w-[135px] text-xs')}
                >
                  <option value="all">All Ratings</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="5">5 Stars</option>
                  <option value="4">4 Stars</option>
                  <option value="3">3 Stars</option>
                  <option value="2">2 Stars</option>
                  <option value="1">1 Star</option>
                  <option value="has_comment">Feedback</option>
                </select>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <span className="hidden text-xs font-medium text-on-surface-variant sm:inline">Sort:</span>
              <Tabs<string>
                variant="pills"
                value={sortBy}
                onChange={setSortBy}
                items={sortOptions.map((opt) => ({ id: opt.key, label: opt.label }))}
              />

              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                title={
                  sortOrder === 'desc'
                    ? 'Descending order (Click for Ascending)'
                    : 'Ascending order (Click for Descending)'
                }
              >
                {sortOrder === 'desc' ? (
                  <ArrowDownWideNarrow className="size-3.5 text-primary" />
                ) : (
                  <ArrowUpWideNarrow className="size-3.5 text-primary" />
                )}
                <span className="font-mono text-xs font-semibold uppercase tracking-wider">
                  {sortOrder}
                </span>
              </Button>
            </div>
          </SectionCardBody>
        </SectionCard>

        {/* ── Content View ────────────────────────────────────────────────────── */}
        {visitsUnavailable || (customersFailed && !customersData) ? (
          <LoadProblem
            what="customers"
            onRetry={() => {
              void refetchVisits();
              void refetchCustomers();
            }}
          />
        ) : isLoading ? (
          <SectionCard>
            <SectionCardBody className="space-y-3 p-6">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </SectionCardBody>
          </SectionCard>
        ) : viewMode === 'unique_visitors' ? (
          /* ── 1. UNIQUE VISITORS VIEW ─────────────────────────────────────── */
          <SectionCard className="overflow-hidden">
            {uniqueVisitorsList.length > 0 ? (
              <div className="max-h-[calc(100dvh-20rem)] min-h-[300px] overflow-auto">
                <table className="w-full text-left text-[0.8125rem]">
                  <thead className="sticky top-0 z-10 border-b border-border bg-muted/80 backdrop-blur-sm">
                    <tr className="text-[0.6875rem] font-semibold uppercase tracking-wider text-on-surface-variant">
                      <th className="px-3.5 py-2.5">Customer</th>
                      <th className="px-3.5 py-2.5">Contact</th>
                      <th className="px-3.5 py-2.5 text-center">Visits</th>
                      <th className="px-3.5 py-2.5 text-center">Average visit</th>
                      <th className="px-3.5 py-2.5">Last Visit</th>
                      <th className="px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {uniqueVisitorsList.map((person: AnyFixMe) => (
                      <tr
                        key={person.id}
                        onClick={() => setSelectedCustomer(person.id)}
                        className="group cursor-pointer transition-colors hover:bg-muted/40"
                      >
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-info">
                              {(person.name || '?').charAt(0).toUpperCase()}
                            </div>
                            <p
                              className={cn(
                                'text-[0.8125rem] font-semibold',
                                person.isBlocked ? 'text-danger line-through' : 'text-on-surface',
                              )}
                            >
                              {person.name || 'Anonymous Customer'}
                            </p>
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="space-y-0.5 text-xs text-on-surface-variant">
                            {person.phone && (
                              <div className="flex items-center gap-1.5 font-mono tabular-nums">
                                <Phone className="size-3.5" strokeWidth={1.5} />
                                {person.phone}
                              </div>
                            )}
                            {person.email && (
                              <div className="flex items-center gap-1.5">
                                <Mail className="size-3.5" strokeWidth={1.5} />
                                {person.email}
                              </div>
                            )}
                            {!person.phone && !person.email && <span>—</span>}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-center">
                          <Badge tone="info" size="sm" className="tabular-nums">
                            {person.totalVisits || 0}
                          </Badge>
                        </td>
                        <td className="px-3.5 py-2.5 text-center text-xs font-medium tabular-nums text-on-surface-variant">
                          {person.avgWaitMinutes || '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-xs text-on-surface-variant">
                          {person.lastVisitLabel || '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="flex justify-end gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                            {person.phone && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  router.push(`/dashboard/inbox?phone=${encodeURIComponent(person.phone)}`);
                                }}
                                title="Open WhatsApp Chat in Inbox"
                                aria-label="Open WhatsApp Chat in Inbox"
                                className="text-success hover:bg-emerald-500/10"
                              >
                                <MessageSquare className="size-4" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant={person.isBlocked ? 'destructive-soft' : 'ghost'}
                              size="icon-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateMutation.mutate({
                                  id: person.id,
                                  data: { isBlocked: !person.isBlocked },
                                });
                              }}
                              className="text-danger hover:bg-danger-soft"
                              title={person.isBlocked ? 'Unblock' : 'Block'}
                              aria-label={person.isBlocked ? 'Unblock' : 'Block'}
                            >
                              <ShieldAlert className="size-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {hasNextPage && (
                  <div className="flex justify-center border-t border-border bg-muted/30 p-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={isFetchingNextPage}
                      onClick={() => fetchNextPage()}
                    >
                      Load more customers
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                className="rounded-none border-0"
                icon={<Users className="size-6" />}
                title="No customers found"
                description={
                  search
                    ? 'No customers match your search criteria.'
                    : 'No visitors recorded for the selected date range and filters.'
                }
                action={
                  !search ? (
                    <Button type="button" size="sm" onClick={() => setIsModalOpen(true)}>
                      <Plus className="size-4" />
                      Add customer
                    </Button>
                  ) : undefined
                }
              />
            )}
          </SectionCard>
        ) : (
          /* ── 2. DATE-WISE TIMELINE / REVIEWS VIEW ─────────────────────────── */
          <div className="space-y-6">
            {groupedVisitsByDate.length > 0 ? (
              groupedVisitsByDate.map((group) => (
                <div key={group.dateKey} className="space-y-3">
                  <div className="flex items-center gap-2.5 px-1 py-1">
                    <CalendarIcon className="size-4 shrink-0 text-primary" />
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface">
                      {group.label}
                    </h2>
                    <Badge tone="neutral" size="sm" className="tabular-nums">
                      {group.visits.length}{' '}
                      {viewMode === 'reviews'
                        ? group.visits.length === 1
                          ? 'review'
                          : 'reviews'
                        : group.visits.length === 1
                        ? 'visit'
                        : 'visits'}
                    </Badge>
                    <div className="ml-2 h-px flex-1 bg-border" />
                  </div>

                  <div className="space-y-3">
                    {group.visits.map((visit: AnyFixMe) => {
                      let actualServiceStart = visit.serviceStart;
                      if (Array.isArray(visit.visitSteps) && visit.visitSteps.length > 0) {
                        const activatedSteps = visit.visitSteps
                          .filter((s: AnyFixMe) => s.activatedAt)
                          .sort(
                            (a: AnyFixMe, b: AnyFixMe) =>
                              new Date(a.activatedAt).getTime() - new Date(b.activatedAt).getTime(),
                          );
                        if (activatedSteps.length > 0) {
                          actualServiceStart = activatedSteps[0].activatedAt;
                        }
                      }

                      const waitStart = visit.waitingStart || visit.checkInTime || visit.createdAt;
                      let waitMins = 0;
                      if (actualServiceStart && waitStart) {
                        waitMins = Math.max(
                          0,
                          Math.round((new Date(actualServiceStart).getTime() - new Date(waitStart).getTime()) / 60000),
                        );
                      } else if (visit.completedAt && waitStart && !actualServiceStart) {
                        waitMins = Math.max(
                          0,
                          Math.round((new Date(visit.completedAt).getTime() - new Date(waitStart).getTime()) / 60000),
                        );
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
                      const statusTone =
                        visit.currentState === 'COMPLETED'
                          ? 'success'
                          : visit.currentState === 'IN_SERVICE' || visit.currentState === 'SERVING'
                          ? 'info'
                          : visit.currentState === 'WAITING' || visit.currentState === 'CHECKED_IN'
                          ? 'warning'
                          : visit.currentState === 'CANCELLED'
                          ? 'danger'
                          : 'neutral';

                      return (
                        <SectionCard
                          key={visit.id}
                          onClick={() => setSelectedVisit(visit)}
                          className={cn(
                            'group cursor-pointer overflow-hidden transition-colors',
                            hasRating ? 'hover:border-amber-500/50' : 'hover:border-primary/50',
                          )}
                        >
                          <div className="p-3 sm:px-4 sm:py-3">
                            <div className="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
                              <div className="flex min-w-0 items-center gap-3">
                                <div
                                  className={cn(
                                    'flex size-9 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-semibold tabular-nums',
                                    hasRating
                                      ? 'border-amber-500/25 bg-amber-500/10 text-warning'
                                      : 'border-primary/20 bg-primary/10 text-info',
                                  )}
                                >
                                  {visit.displayId || '—'}
                                </div>

                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <h3
                                      onClick={(e) => {
                                        if (visit.customer?.id) {
                                          e.stopPropagation();
                                          setSelectedCustomer(visit.customer.id);
                                        }
                                      }}
                                      className="truncate text-xs font-semibold text-on-surface transition-colors hover:text-primary hover:underline sm:text-sm"
                                    >
                                      {visit.customer?.name || 'Walk-in Guest'}
                                    </h3>

                                    <Badge tone={statusTone} size="sm">
                                      {visit.currentState.replace(/_/g, ' ')}
                                    </Badge>

                                    {visit.service?.name && (
                                      <Badge tone="neutral" size="sm" className="max-w-[150px] truncate">
                                        {visit.service.name}
                                      </Badge>
                                    )}

                                    {visit.queue?.name && (
                                      <span className="max-w-[140px] truncate text-xs text-on-surface-variant">
                                        · {visit.queue.name}
                                      </span>
                                    )}

                                    {visit.location?.name && (
                                      <span className="flex max-w-[130px] items-center gap-0.5 truncate text-xs text-on-surface-variant">
                                        <MapPin className="size-3 shrink-0" />
                                        {visit.location.name}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-on-surface-variant">
                                    {visit.customer?.phone && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          router.push(`/dashboard/inbox?phone=${encodeURIComponent(visit.customer.phone)}`);
                                        }}
                                        className="flex cursor-pointer items-center gap-1 font-mono tabular-nums text-success hover:underline dark:text-emerald-400"
                                        title="Open WhatsApp chat in Inbox"
                                      >
                                        <MessageSquare className="size-3 shrink-0 text-emerald-500" />
                                        {visit.customer.phone}
                                      </button>
                                    )}
                                    {visit.customer?.email && (
                                      <span className="flex max-w-[180px] items-center gap-1 truncate">
                                        <Mail className="size-3 shrink-0" />
                                        {visit.customer.email}
                                      </span>
                                    )}
                                    {opName && (
                                      <span className="flex max-w-[160px] items-center gap-1 truncate font-medium text-primary">
                                        <User className="size-3 shrink-0" />
                                        Served by: {opName}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center justify-end gap-2 self-end sm:gap-2.5 lg:self-center">
                                <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 px-2 py-1 font-mono text-[0.6875rem] tabular-nums">
                                  <div className="px-1 text-center">
                                    <p className="font-sans text-[0.6875rem] font-medium uppercase leading-tight text-on-surface-variant">
                                      Created
                                    </p>
                                    <p className="font-semibold leading-tight text-on-surface">
                                      {new Date(visit.createdAt).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </p>
                                  </div>

                                  <ArrowRight className="size-2.5 shrink-0 text-on-surface-variant" />

                                  <div className="px-1 text-center">
                                    <p className="font-sans text-[0.6875rem] font-medium uppercase leading-tight text-on-surface-variant">
                                      Wait
                                    </p>
                                    <p className="font-semibold leading-tight text-warning">
                                      {waitMins > 0 ? `${waitMins}m` : '0m'}
                                    </p>
                                  </div>

                                  <ArrowRight className="size-2.5 shrink-0 text-on-surface-variant" />

                                  <div className="px-1 text-center">
                                    <p className="font-sans text-[0.6875rem] font-medium uppercase leading-tight text-on-surface-variant">
                                      Service
                                    </p>
                                    <p className="font-semibold leading-tight text-primary">
                                      {actualServiceStart
                                        ? new Date(actualServiceStart).toLocaleTimeString([], {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })
                                        : '—'}
                                    </p>
                                  </div>

                                  <ArrowRight className="size-2.5 shrink-0 text-on-surface-variant" />

                                  <div className="px-1 text-center">
                                    <p className="font-sans text-[0.6875rem] font-medium uppercase leading-tight text-on-surface-variant">
                                      {visit.currentState === 'NO_SHOW' || visit.currentState === 'CANCELLED'
                                        ? 'Status'
                                        : 'Done'}
                                    </p>
                                    <p
                                      className={cn(
                                        'font-semibold leading-tight',
                                        visit.currentState === 'NO_SHOW' || visit.currentState === 'CANCELLED'
                                          ? 'text-on-surface-variant'
                                          : 'text-success',
                                      )}
                                    >
                                      {visit.currentState === 'NO_SHOW'
                                        ? 'No-Show'
                                        : visit.currentState === 'CANCELLED'
                                        ? 'Cancelled'
                                        : visit.completedAt
                                        ? new Date(visit.completedAt).toLocaleTimeString([], {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })
                                        : visit.currentState === 'IN_SERVICE'
                                        ? durationMins > 0
                                          ? `${durationMins}m`
                                          : 'Active'
                                        : '—'}
                                    </p>
                                  </div>
                                </div>

                                {hasRating && (
                                  <Badge tone="warning" size="sm" className="shrink-0 tabular-nums">
                                    <Star className="size-3 fill-amber-400 text-amber-500" />
                                    {visit.rating}/5
                                  </Badge>
                                )}

                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedVisit(visit);
                                  }}
                                >
                                  Details <ChevronRight className="size-3.5" />
                                </Button>
                              </div>
                            </div>
                          </div>

                          {visit.feedbackText && (
                            <div className="flex items-start gap-2 border-t border-border bg-amber-500/[0.04] px-4 py-2 text-xs">
                              <Quote className="mt-0.5 size-3.5 shrink-0 text-amber-500 opacity-80" />
                              <p className="flex-1 text-xs italic text-on-surface">&ldquo;{visit.feedbackText}&rdquo;</p>
                            </div>
                          )}
                        </SectionCard>
                      );
                    })}
                  </div>
                </div>
              ))
            ) : (
              <EmptyState
                icon={
                  viewMode === 'reviews' ? (
                    <Star className="size-6 text-amber-500" />
                  ) : (
                    <CalendarIcon className="size-6" />
                  )
                }
                title={viewMode === 'reviews' ? 'No reviews found' : 'No visit records found'}
                description={
                  search
                    ? 'No records match your search query.'
                    : viewMode === 'reviews'
                    ? 'No customer reviews recorded for the selected date range and filters.'
                    : 'No visits match the selected date range, location, and service filters.'
                }
                action={
                  !search && viewMode !== 'reviews' ? (
                    <Button type="button" size="sm" onClick={() => setIsModalOpen(true)}>
                      <Plus className="size-4" />
                      Add a visit
                    </Button>
                  ) : undefined
                }
              />
            )}
          </div>
        )}
      </div>

      <AddCustomerDialog isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      {selectedCustomer && (
        <VisitSheet
          key={selectedCustomer}
          customerId={selectedCustomer}
          initialTab="history"
          onClose={() => setSelectedCustomer(null)}
        />
      )}
      {selectedVisit && (
        <VisitSheet key={selectedVisit.id} visit={selectedVisit} onClose={() => setSelectedVisit(null)} />
      )}
    </AdminLayout>
  );
}
