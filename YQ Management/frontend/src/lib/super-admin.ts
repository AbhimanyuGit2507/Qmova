import type { StatusTone } from './visit-status';

export const STANDARD_GRANT_MONTHS = [1, 3, 6, 12] as const;
export type GrantMonthDuration = (typeof STANDARD_GRANT_MONTHS)[number];

export function formatMajorMoney(
  amount: number | string | null | undefined,
  currency = 'ZAR',
): string {
  const num = Number(amount) || 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: (currency || 'ZAR').toUpperCase(),
      minimumFractionDigits: num % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }
}

export function formatMinorMoney(
  minorAmount: number | string | null | undefined,
  currency = 'ZAR',
): string {
  return formatMajorMoney((Number(minorAmount) || 0) / 100, currency);
}

export function formatUsdCost(usd: number | string | null | undefined): string {
  const num = Number(usd) || 0;
  if (num > 0 && num < 0.01) {
    return `$${num.toFixed(4)}`;
  }
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getSubscriptionStatusMeta(status?: string | null): {
  label: string;
  tone: StatusTone;
} {
  switch ((status || '').toUpperCase()) {
    case 'ACTIVE':
      return { label: 'Active', tone: 'success' };
    case 'TRIAL':
      return { label: 'Trial', tone: 'info' };
    case 'PAST_DUE':
    case 'PENDING_PAYMENT':
      return { label: 'Past Due', tone: 'warning' };
    case 'EXPIRED':
      return { label: 'Expired', tone: 'danger' };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'danger' };
    default:
      return { label: 'No Plan', tone: 'neutral' };
  }
}

export function computeExpiryPreview(months: GrantMonthDuration, base = new Date()): Date {
  const result = new Date(base.getTime());
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

export function getErrorMessage(err: unknown, fallback = 'Request failed'): string {
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    return (err as { message: string }).message;
  }
  return fallback;
}

export interface SaCountryMeta {
  code: string;
  name: string;
}

export interface SaIndustryMeta {
  industryKey: string;
  industryLabel: string;
  subIndustryKey: string;
  subIndustryLabel: string;
}

export interface SaGrantHistoryEntry {
  grantedAt: string;
  planId: string;
  planName: string;
  planType?: string;
  durationMonths?: number | null;
  isTrial?: boolean;
  isFree?: boolean;
  reason?: string;
}

export interface SaPlanRow {
  id: string;
  name: string;
  description?: string | null;
  type: string;
  price: number;
  annualPrice?: number;
  currency: string;
  trialDays?: number;
  active: boolean;
}

export interface SaUserAccount {
  id: string;
  email: string;
  name?: string | null;
  phone?: string | null;
  role: string;
  isDemo?: boolean;
  demoExpiresAt?: string | null;
  tenantId: string;
  tenant?: { id: string; name: string; subdomain: string } | null;
}

export interface SaStaffMember {
  id: string;
  name: string;
  email?: string | null;
  title?: string | null;
  status: string;
  locationId?: string | null;
}

export interface SaTenantLocation {
  id: string;
  name: string;
  address?: string | null;
  city?: string | null;
  timezone: string;
}

export interface SaServiceItem {
  id: string;
  name: string;
  expectedDuration: number;
  allowAppointments: boolean;
  requiresPayment: boolean;
  basePrice?: number | null;
  priceCurrency?: string;
  isArchived: boolean;
}

export interface SaServiceFlowStep {
  id: string;
  stepOrder: number;
  name: string;
  type: string;
  trigger: string;
  isOptional: boolean;
}

export interface SaServiceFlow {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  serviceId?: string | null;
  serviceName: string;
  paymentTiming: string;
  checkinPayMode: string;
  autoSendInvoice: boolean;
  allowUnpaidCheckout?: boolean;
  allowPartialCompletion?: boolean;
  visitsCount: number;
  steps: SaServiceFlowStep[];
}

export interface SaTransactionRow {
  id: string;
  transactionRef: string;
  amount: number;
  amountMajor?: number;
  currency: string;
  status: string;
  billingInterval?: string | null;
  planId?: string | null;
  planName?: string;
  createdAt: string;
}

export interface SaInvoiceRow {
  id: string;
  amount: number;
  amountMajor?: number;
  currency: string;
  status: string;
  dueDate?: string | null;
  paidAt?: string | null;
  createdAt: string;
}

export interface SaSubscription {
  id: string;
  planId: string;
  status: string;
  billingInterval?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  effectiveRenewalDate?: string | null;
  isComplimentary?: boolean;
  grantHistory?: SaGrantHistoryEntry[];
  plan?: SaPlanRow | null;
}

export interface SaTenantSummary {
  id: string;
  name: string;
  subdomain: string;
  businessType: string;
  createdAt: string;
  subscriptionStatus: string;
  planName?: string | null;
  planType?: string | null;
  currentPeriodEnd?: string | null;
  hasUsedTrial?: boolean;
  isComplimentary?: boolean;
  country?: SaCountryMeta;
  industryMeta?: SaIndustryMeta;
  tenureLabel?: string;
  totalSpendMinor?: number;
  totalSpendMajor?: number;
  users?: Array<{ email: string; name?: string | null }>;
  subscriptions?: SaSubscription | null;
  _count?: {
    users: number;
    staffMembers?: number;
    visits?: number;
    queues?: number;
    services?: number;
  };
}

export interface SaTenantProfile extends SaTenantSummary {
  users: SaUserAccount[];
  staffMembers: SaStaffMember[];
  locations: SaTenantLocation[];
  services: SaServiceItem[];
  serviceFlows: SaServiceFlow[];
  transactions: SaTransactionRow[];
  invoices: SaInvoiceRow[];
  subscription: SaSubscription | null;
  tenure: {
    joinedAt: string;
    daysActive: number;
    monthsActive: number;
    formatted: string;
  };
  platformSpend: {
    totalPaidMinor: number;
    totalPaidMajor: number;
    primaryCurrency: string;
    paidTransactionsCount: number;
    paidInvoicesCount: number;
    byCurrency: Record<string, number>;
  };
  customerStats: {
    uniqueCustomers: number;
    avgCustomersPerMonth: number;
    totalVisits: number;
    totalAppointments: number;
    last30dVisits: number;
    last30dUniqueCustomers: number;
  };
  monthlyCustomersTrend: Array<{
    month: string;
    label: string;
    uniqueCustomers: number;
    visits: number;
    spendMajor: number;
  }>;
  costBreakdown: {
    allTimeUsd: number;
    last30dUsd: number;
    whatsappMetaUsd: number;
    emailUsd: number;
    aiCopilotUsd: number;
    whatsappMetaMessages: number;
    whatsappEvoMessages: number;
    emailMessages: number;
    aiTokens: number;
  };
}

export interface SaMetrics {
  totalTenants: number;
  activeTenants: number;
  trialTenants: number;
  totalUsers: number;
  totalRevenue: number;
  mrrMajor: number;
  totalSpendUsd30d: number;
  whatsappMessages30d: number;
  pendingInquiries: number;
  totalCustomersServed: number;
  activeQueues: number;
}

export interface SaBlueprint {
  id: string;
  name: string;
  steps?: Array<{ id: string }>;
}

export interface SaEffectiveLimits {
  effectiveLimits: {
    maxLocations?: number | null;
    maxServices?: number | null;
    maxQueues?: number | null;
    maxStaff?: number | null;
    maxVisits?: number | null;
  };
  planFeatures?: Record<string, boolean>;
  effectiveFeatures?: Record<string, boolean>;
  customFeatureOverrides?: Record<string, boolean>;
  note?: string | null;
  source?: string;
}

export interface SaDeepAnalytics {
  range: {
    startDate: string;
    endDate: string;
    granularity: 'day' | 'week' | 'month';
    availableFilters: {
      industries: Array<{ key: string; label: string; count: number }>;
      subIndustries: Array<{ key: string; label: string; industryKey: string; count: number }>;
      countries: Array<{ code: string; name: string; count: number }>;
    };
  };
  overview: {
    matchedTenants: number;
    activeTenants: number;
    prevActiveTenants: number;
    totalStaffProfiles: number;
    activeStaffInPeriod: number;
    totalVisits: number;
    prevTotalVisits: number;
    customerSideVisits: number;
    staffSideVisits: number;
    customerPortalSharePct: number;
    appointments: number;
    completionRatePct: number;
    slaComplianceRatePct: number;
    usageSpikesCount: number;
  };
  timeseries: Array<Record<string, string | number | boolean>>;
  previousPeriodTimeseries: Array<Record<string, string | number | boolean>>;
  traffic: {
    bySource: Array<{ source: string; category: string; count: number; sharePct: number }>;
    topServices: Array<{
      name: string;
      visitsCount: number;
      appointmentsCount: number;
      completedCount: number;
      avgWaitMins: number;
      peakWaitMins: number;
      uniqueTenantsCount: number;
    }>;
    spikes: Array<{
      dateKey: string;
      label: string;
      totalVisits: number;
      customerSideVisits: number;
      baselineMean: number;
      zScore: number;
    }>;
  };
  waitTimes: {
    global: { mean: number; median: number; p95: number; max: number; min: number; count: number };
    perTenant: Array<{
      tenantId: string;
      name: string;
      subdomain: string;
      industry: string;
      country: string;
      visitsCount: number;
      avgWaitMins: number;
      medianWaitMins: number;
      p95WaitMins: number;
      maxWaitMins: number;
    }>;
  };
  messaging: {
    totalMessages: number;
    totalWhatsappMessages: number;
    totalEmailMessages: number;
    totalWebPushMessages: number;
    totalTicketsInRange: number;
    waTicketsCount: number;
    waMessagesPerBooking: number;
    waMessagesPerTicket: { avg: number; mean: number; median: number; p95: number; peak: number };
    waTicketsPerTenant: { avg: number; mean: number; median: number; p95: number; peak: number; activeTenantCount: number };
    channelBreakdown: Array<{
      channel: string;
      total: number;
      delivered: number;
      failed: number;
      deliveryRatePct: number;
      costUsd: number;
    }>;
    perTenantTop: Array<{
      tenantId: string;
      name: string;
      industry: string;
      country: string;
      waTickets: number;
      waMessages: number;
      msgsPerTicket: number;
      emailMessages: number;
      waCostUsd: number;
    }>;
  };
  economics: {
    reportingCurrency: string;
    usdToReportingRate: number;
    revenueTotalMajor: number;
    prevRevenueTotalMajor: number;
    spendTotalUsd: number;
    spendTotalMajor: number;
    netMarginMajor: number;
    marginPct: number;
    perFeatureCost: Array<{ feature: string; usageCount: number; unit: string; costUsd: number; sharePct: number }>;
    perPlanEconomics: Array<{
      planName: string;
      subscribers: number;
      revenueMajor: number;
      spendMajor: number;
      avgCostPerTenantMajor: number;
      netMarginMajor: number;
    }>;
    perTenantEconomics: Array<{
      tenantId: string;
      name: string;
      planName: string;
      country: string;
      visitsCount: number;
      whatsappMessages: number;
      whatsappCostUsd: number;
      aiCostUsd: number;
      emailCostUsd: number;
      totalSpendMajor: number;
      revenueMajor: number;
      netMarginMajor: number;
    }>;
  };
  segments: {
    byIndustry: Array<SaSegmentRow>;
    bySubIndustry: Array<SaSegmentRow>;
    byCountry: Array<SaSegmentRow>;
  };
}

export interface SaSegmentRow {
  key: string;
  label: string;
  tenantsCount: number;
  activeTenantsCount: number;
  staffCount: number;
  visitsCount: number;
  customerSideVisits: number;
  whatsappMessages: number;
  avgWaitMins: number;
  medianWaitMins: number;
  peakWaitMins: number;
  revenueMajor: number;
  spendUsd: number;
  spendMajor: number;
}

export interface SuperAdminCommandItem {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  group: 'Platform' | 'Analytics' | 'Operations';
  keywords: string[];
}

export const SUPER_ADMIN_COMMANDS: SuperAdminCommandItem[] = [
  {
    id: 'overview',
    title: 'Platform Overview',
    subtitle: 'Executive KPIs, recent businesses, and service health',
    href: '/super-admin',
    group: 'Platform',
    keywords: ['home', 'dashboard', 'summary', 'metrics'],
  },
  {
    id: 'businesses',
    title: 'Businesses Directory',
    subtitle: 'All tenants, plans, usage, complimentary plan grants',
    href: '/super-admin/tenants',
    group: 'Platform',
    keywords: ['tenants', 'crm', 'grant', 'complimentary', 'subscriptions'],
  },
  {
    id: 'users',
    title: 'Users & Demo Access',
    subtitle: 'Platform users, roles, demo OTP bypass accounts',
    href: '/super-admin/tenants?view=users',
    group: 'Platform',
    keywords: ['users', 'accounts', 'demo', 'passwords', 'staff'],
  },
  {
    id: 'plans',
    title: 'Plans & Pricing',
    subtitle: 'Subscription catalog, multi-currency price book, limits',
    href: '/super-admin/pricing',
    group: 'Platform',
    keywords: ['pricing', 'plans', 'tiers', 'quotas', 'price book'],
  },
  {
    id: 'analytics-usage',
    title: 'Analytics: Usage & Wait Times',
    subtitle: 'Traffic sources, spikes, top services, mean/median/peak waits',
    href: '/super-admin/analytics',
    group: 'Analytics',
    keywords: ['traffic', 'spikes', 'wait times', 'services', 'customer portal'],
  },
  {
    id: 'analytics-messaging',
    title: 'Analytics: WhatsApp & Channels',
    subtitle: 'WhatsApp messages per booking, tickets per tenant, delivery',
    href: '/super-admin/analytics/messaging',
    group: 'Analytics',
    keywords: ['whatsapp', 'email', 'messages', 'tickets', 'channels'],
  },
  {
    id: 'analytics-economics',
    title: 'Analytics: Revenue & Unit Costs',
    subtitle: 'Subscription revenue vs Meta/Evolution/SES/AI spend & margins',
    href: '/super-admin/analytics/economics',
    group: 'Analytics',
    keywords: ['cost', 'spend', 'expenditure', 'revenue', 'margin', 'profit'],
  },
  {
    id: 'analytics-segments',
    title: 'Analytics: Industries & Geography',
    subtitle: 'Breakdown by industry vertical, sub-industry, and country',
    href: '/super-admin/analytics/segments',
    group: 'Analytics',
    keywords: ['country', 'geo', 'industry', 'sub-industry', 'segments'],
  },
  {
    id: 'growth-inquiries',
    title: 'Enterprise Inquiries',
    subtitle: 'Inbound enterprise sales leads and status pipeline',
    href: '/super-admin/growth?tab=inquiries',
    group: 'Operations',
    keywords: ['inquiries', 'leads', 'sales', 'enterprise'],
  },
  {
    id: 'growth-marketing',
    title: 'Email',
    subtitle: 'Amazon SES, businesses that send news, blocked addresses and news from Qmova',
    href: '/super-admin/email',
    group: 'Operations',
    keywords: ['marketing', 'campaigns', 'subscribers', 'email', 'ses', 'newsletter', 'bounces', 'suppression'],
  },
  {
    id: 'growth-blogs',
    title: 'Editorial Blogs',
    subtitle: 'Publish and edit public blog articles',
    href: '/super-admin/growth?tab=blogs',
    group: 'Operations',
    keywords: ['blogs', 'content', 'articles', 'seo'],
  },
  {
    id: 'system-controls',
    title: 'System Toggles & Diagnostics',
    subtitle: 'Service kill switches, AWS SES, Evolution API & payment checks',
    href: '/super-admin/system?tab=controls',
    group: 'Operations',
    keywords: ['toggles', 'email', 'whatsapp', 'ozow', 'diagnostics', 'health'],
  },
  {
    id: 'system-copilot',
    title: 'Copilot AI Quotas & Spend',
    subtitle: 'AI credit limits, model tiers, token usage per tenant',
    href: '/super-admin/system?tab=copilot',
    group: 'Operations',
    keywords: ['ai', 'copilot', 'gemini', 'tokens', 'quotas'],
  },
  {
    id: 'system-logs',
    title: 'Delivery & Error Logs',
    subtitle: 'Failed messaging logs and system exception traces',
    href: '/super-admin/system?tab=logs',
    group: 'Operations',
    keywords: ['logs', 'errors', 'exceptions', 'failed messages'],
  },
];
