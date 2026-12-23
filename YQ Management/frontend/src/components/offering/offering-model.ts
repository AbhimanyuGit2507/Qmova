
/**
 * Data model for the Offering Studio: the draft the form edits, how it is built
 * from a saved service, how it is validated, and the payload sent to
 * POST /service and PATCH /service/:id (unchanged backend contract).
 */

/** A custom question asked on the booking form. */
export interface CustomField {
  id: string;
  type: string;
  label: string;
  required: boolean;
  options?: string[];
  placeholder?: string;
  min?: number;
  max?: number;
  system?: boolean;
}

export type PaymentTiming = 'NONE' | 'BOOKING' | 'CHECKIN' | 'CHECKOUT';
export type CheckinPayMode = 'COUNTER_ONLY' | 'STRIPE_ONLY' | 'BOTH';
export type PayPolicy = 'FREE' | 'COUNTER' | 'ONLINE' | 'BOTH';
export type OfferingTab = 'stages' | 'payments' | 'availability' | 'booking' | 'rules';

export type WeeklyHours = Record<string, { start: string; end: string }[]>;

export const CURRENCIES = ['ZAR', 'USD', 'EUR', 'GBP'] as const;

/** Card processors reject charges below these amounts. */
export const MIN_ONLINE_CHARGE: Record<string, { minTx: number; symbol: string }> = {
  ZAR: { minTx: 8.0, symbol: 'R' },
  USD: { minTx: 0.5, symbol: '$' },
  EUR: { minTx: 0.5, symbol: '€' },
  GBP: { minTx: 0.3, symbol: '£' },
};

export const DEFAULT_WEEK: WeeklyHours = {
  monday: [{ start: '09:00', end: '17:00' }],
  tuesday: [{ start: '09:00', end: '17:00' }],
  wednesday: [{ start: '09:00', end: '17:00' }],
  thursday: [{ start: '09:00', end: '17:00' }],
  friday: [{ start: '09:00', end: '17:00' }],
  saturday: [],
  sunday: [],
};

/** The fields shown at Level 0, and reused by onboarding. */
export interface OfferingBasics {
  name: string;
  durationMins: string;
  /** Major units as typed by the user, e.g. "50.00". Empty means no price. */
  price: string;
  bookableOnline: boolean;
  walkIn: boolean;
}

export interface OfferingDraft extends OfferingBasics {
  slug: string;
  description: string;
  department: string;
  locationId: string;
  currency: string;

  // Payments
  paymentTiming: PaymentTiming;
  checkinPayMode: CheckinPayMode;
  allowOfflinePayment: boolean;
  allowUnpaidCheckout: boolean;
  autoSendInvoice: boolean;

  // Availability
  allowProviderSelection: boolean;
  requireManualCheckIn: boolean;
  granularityMins: string;
  dateSelectionType: string;
  maxDaysInAdvance: string;
  bufferMins: string;
  capacity: string;
  useLocationHours: boolean;
  businessHoursOverride: WeeklyHours | null;
  exceptionDatesOverride: string[];

  // Booking page
  formConfig: CustomField[];
  enableCatalog: boolean;

  // Rules and alerts
  requiredSkills: string;
  maxOverdueMinutes: string;
  slaMode: string;
  warningThresholdMins: string;
  breachThresholdMins: string;
  escalationPhones: string;
  commWebPush: boolean;
  commEmail: boolean;
  commWhatsApp: boolean;
  commSkipWhatsAppIfTabActive: boolean;

  // Who and what delivers it
  staffIds: string[];
  resourceIds: string[];
}

export function emptyBasics(): OfferingBasics {
  return { name: '', durationMins: '15', price: '', bookableOnline: true, walkIn: true };
}

export function emptyDraft(locationId = '', currency = 'ZAR'): OfferingDraft {
  return {
    ...emptyBasics(),
    slug: '',
    description: '',
    department: '',
    locationId,
    currency,
    paymentTiming: 'NONE',
    checkinPayMode: 'COUNTER_ONLY',
    allowOfflinePayment: true,
    allowUnpaidCheckout: false,
    autoSendInvoice: false,
    allowProviderSelection: false,
    requireManualCheckIn: false,
    granularityMins: '15',
    dateSelectionType: 'calendar',
    maxDaysInAdvance: '30',
    bufferMins: '0',
    capacity: '1',
    useLocationHours: true,
    businessHoursOverride: null,
    exceptionDatesOverride: [],
    formConfig: [],
    enableCatalog: false,
    requiredSkills: '',
    maxOverdueMinutes: '60',
    slaMode: 'Disabled',
    warningThresholdMins: '15',
    breachThresholdMins: '30',
    escalationPhones: '',
    commWebPush: true,
    commEmail: true,
    commWhatsApp: true,
    commSkipWhatsAppIfTabActive: true,
    staffIds: [],
    resourceIds: [],
  };
}

function extractFields(raw: AnyFixMe): CustomField[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object' && Array.isArray(raw.customFields)) return raw.customFields;
  return [];
}

function normaliseHours(raw: AnyFixMe): WeeklyHours | null {
  if (!raw) return null;
  const week: WeeklyHours = {
    monday: [], tuesday: [], wednesday: [], thursday: [], friday: [], saturday: [], sunday: [],
  };
  Object.keys(raw).forEach((day) => {
    const val = raw[day];
    if (Array.isArray(val)) week[day] = val;
    else if (val) week[day] = val.closed ? [] : [{ start: val.start, end: val.end }];
  });
  return week;
}

/** Builds the form draft from a saved service (or defaults when creating). */
export function draftFromService(
  service: AnyFixMe | null | undefined,
  defaults: { locationId?: string; currency?: string } = {},
): OfferingDraft {
  const base = emptyDraft(defaults.locationId ?? '', defaults.currency ?? 'ZAR');
  if (!service) return base;

  let formConfig = extractFields(service.formConfig);
  if (formConfig.length === 0 && Array.isArray(service.queues)) {
    const withConfig = service.queues.find((q: AnyFixMe) => extractFields(q.formConfig).length > 0);
    if (withConfig) formConfig = extractFields(withConfig.formConfig);
  }

  const flow = service.serviceFlow;
  const comm = service.communicationConfig || {};
  const sla = service.slaPolicy;

  return {
    ...base,
    name: service.name || '',
    slug: service.slug || '',
    durationMins: String(service.expectedDuration ?? 15),
    price: service.basePrice ? String(service.basePrice / 100) : '',
    bookableOnline: Boolean(service.allowAppointments),
    walkIn: comm.walkInEnabled !== false,
    description: service.description || '',
    department: service.department || '',
    locationId: service.locationId || defaults.locationId || '',
    currency: service.priceCurrency || defaults.currency || 'ZAR',
    paymentTiming: (flow?.paymentTiming as PaymentTiming) || 'NONE',
    checkinPayMode: (flow?.checkinPayMode as CheckinPayMode) || 'COUNTER_ONLY',
    allowOfflinePayment: service.allowOfflinePayment !== false,
    allowUnpaidCheckout: Boolean(flow?.allowUnpaidCheckout),
    autoSendInvoice: Boolean(flow?.autoSendInvoice),
    allowProviderSelection: Boolean(service.allowProviderSelection),
    requireManualCheckIn: Boolean(service.requireManualCheckIn),
    granularityMins: String(service.appointmentGranularityMins || 15),
    dateSelectionType: service.dateSelectionType || 'calendar',
    maxDaysInAdvance: String(service.maxDaysInAdvance ?? 30),
    bufferMins: String(service.bufferDuration ?? 0),
    capacity: String(service.concurrentSlots ?? 1),
    useLocationHours: service.useLocationHours ?? true,
    businessHoursOverride: normaliseHours(service.businessHoursOverride),
    exceptionDatesOverride: service.exceptionDatesOverride || [],
    formConfig,
    enableCatalog: Boolean(service.enableCatalog),
    requiredSkills: (service.requiredSkills || []).join(', '),
    maxOverdueMinutes: String(service.maxOverdueMinutes ?? 60),
    slaMode: sla ? 'Custom' : 'Disabled',
    warningThresholdMins: String(sla?.warningThresholdMins ?? 15),
    breachThresholdMins: String(sla?.breachThresholdMins ?? 30),
    escalationPhones: (sla?.escalationPhones || []).join(', '),
    commWebPush: comm.channelsEnabled?.webPush !== false,
    commEmail: comm.channelsEnabled?.email !== false,
    commWhatsApp: comm.channelsEnabled?.whatsapp !== false,
    commSkipWhatsAppIfTabActive: comm.waterfallRules?.skipWhatsAppIfTabActive !== false,
    staffIds: (service.staff || []).map((x: AnyFixMe) => x.id).sort(),
    resourceIds: (service.resources || []).map((x: AnyFixMe) => x.id).sort(),
  };
}

// ── Payment policy helpers ────────────────────────────────────────────────

export function policyOf(d: Pick<OfferingDraft, 'paymentTiming' | 'checkinPayMode'>): PayPolicy {
  if (d.paymentTiming === 'NONE') return 'FREE';
  if (d.checkinPayMode === 'STRIPE_ONLY') return 'ONLINE';
  if (d.checkinPayMode === 'BOTH') return 'BOTH';
  return 'COUNTER';
}

/** Applies a policy choice, picking a sensible collection time. */
export function applyPolicy(d: OfferingDraft, policy: PayPolicy): Partial<OfferingDraft> {
  switch (policy) {
    case 'FREE':
      return { paymentTiming: 'NONE' };
    case 'COUNTER':
      return {
        checkinPayMode: 'COUNTER_ONLY',
        paymentTiming: d.paymentTiming === 'NONE' || d.paymentTiming === 'BOOKING' ? 'CHECKIN' : d.paymentTiming,
      };
    case 'ONLINE':
      return {
        checkinPayMode: 'STRIPE_ONLY',
        paymentTiming: d.paymentTiming === 'NONE' || d.paymentTiming === 'CHECKIN' ? 'BOOKING' : d.paymentTiming,
      };
    case 'BOTH':
      return {
        checkinPayMode: 'BOTH',
        paymentTiming: d.paymentTiming === 'NONE' ? 'BOOKING' : d.paymentTiming,
      };
  }
}

export const TIMING_OPTIONS: Record<
  CheckinPayMode,
  { value: PaymentTiming; label: string; hint?: string; recommended?: boolean }[]
> = {
  STRIPE_ONLY: [
    { value: 'BOOKING', label: 'When the customer books', hint: 'Paid online before the visit.', recommended: true },
    { value: 'CHECKOUT', label: 'At check-out', hint: 'Customer pays with a link or QR at the counter.' },
  ],
  COUNTER_ONLY: [
    { value: 'CHECKIN', label: 'At check-in', hint: 'Cash or card at the counter when they arrive.' },
    { value: 'CHECKOUT', label: 'At check-out', hint: 'Cash or card at the counter when they leave.' },
  ],
  BOTH: [
    { value: 'BOOKING', label: 'Online at booking, or at the counter at check-in' },
    { value: 'CHECKOUT', label: 'At check-out, by QR or at the counter' },
  ],
};

/** Normalises timing so it is always one of the options for the current mode. */
export function effectiveTiming(d: Pick<OfferingDraft, 'paymentTiming' | 'checkinPayMode'>): PaymentTiming {
  if (d.paymentTiming === 'NONE') return 'NONE';
  const options = TIMING_OPTIONS[d.checkinPayMode];
  if (options.some((o) => o.value === d.paymentTiming)) return d.paymentTiming;
  // BOOKING is stored for counter-only services created earlier, shown as check-in.
  if (d.checkinPayMode === 'COUNTER_ONLY' && d.paymentTiming === 'BOOKING') return 'CHECKIN';
  if (d.checkinPayMode === 'STRIPE_ONLY' && d.paymentTiming === 'CHECKIN') return 'BOOKING';
  return options[0].value;
}

// ── Validation ────────────────────────────────────────────────────────────

export type OfferingErrors = Partial<Record<string, string>>;

const intIn = (raw: string, min: number, max: number) => {
  if (raw.trim() === '' || !/^-?\d+$/.test(raw.trim())) return null;
  const n = Number(raw);
  return n >= min && n <= max ? n : null;
};

export function validateBasics(b: OfferingBasics, extra?: { currency: string; onlineOnly: boolean }): OfferingErrors {
  const e: OfferingErrors = {};
  if (!b.name.trim()) e.name = 'Give this service a name.';
  else if (b.name.trim().length > 120) e.name = 'Keep the name under 120 characters.';
  if (intIn(b.durationMins, 1, 1440) === null) e.durationMins = 'Enter whole minutes between 1 and 1440.';
  if (b.price.trim() !== '') {
    const n = Number(b.price);
    if (!Number.isFinite(n) || n < 0) e.price = 'Enter a price of 0 or more.';
    else if (extra?.onlineOnly) {
      const limit = MIN_ONLINE_CHARGE[extra.currency] ?? { minTx: 0.5, symbol: '' };
      if (n < limit.minTx) {
        e.price = `Online-only payment needs at least ${extra.currency} ${limit.minTx.toFixed(2)}. Raise the price or let customers pay at the counter.`;
      }
    }
  } else if (extra?.onlineOnly) {
    e.price = 'Online-only payment needs a price.';
  }
  return e;
}

export function tabOfError(key: string): OfferingTab | 'basics' {
  if (['name', 'durationMins', 'price', 'locationId'].includes(key)) return 'basics';
  if (['allowOfflinePayment', 'timing'].includes(key)) return 'payments';
  if (['maxDaysInAdvance', 'bufferMins', 'capacity', 'hours'].includes(key)) return 'availability';
  if (key.startsWith('question')) return 'booking';
  return 'rules';
}

export function validateDraft(d: OfferingDraft, ctx: { onlinePaymentsActive: boolean }): OfferingErrors {
  const onlineOnly = d.paymentTiming !== 'NONE' && d.checkinPayMode === 'STRIPE_ONLY' && ctx.onlinePaymentsActive;
  const e = validateBasics(d, { currency: d.currency, onlineOnly });
  if (!d.locationId) e.locationId = 'Choose the location this is offered at.';
  if (intIn(d.maxDaysInAdvance, 1, 365) === null) e.maxDaysInAdvance = 'Enter days between 1 and 365.';
  if (intIn(d.bufferMins, 0, 480) === null) e.bufferMins = 'Enter minutes between 0 and 480.';
  if (intIn(d.capacity, 1, 500) === null) e.capacity = 'Enter a whole number between 1 and 500.';
  if (intIn(d.maxOverdueMinutes, 0, 1440) === null) e.maxOverdueMinutes = 'Enter minutes between 0 and 1440 (0 turns it off).';
  if (!d.useLocationHours) {
    const hours = d.businessHoursOverride ?? DEFAULT_WEEK;
    const open = Object.values(hours).some((slots) => slots.length > 0);
    if (!open) e.hours = 'Open at least one day, or go back to the location hours.';
  }
  if (d.slaMode !== 'Disabled') {
    const warn = intIn(d.warningThresholdMins, 1, 1440);
    const breach = intIn(d.breachThresholdMins, 1, 1440);
    if (warn === null) e.warningThresholdMins = 'Enter minutes between 1 and 1440.';
    if (breach === null) e.breachThresholdMins = 'Enter minutes between 1 and 1440.';
    if (warn !== null && breach !== null && warn >= breach) {
      e.breachThresholdMins = 'The breach limit must be later than the warning.';
    }
  }
  const blank = d.formConfig.findIndex((f) => !f.label.trim());
  if (blank >= 0) e.question = `Question ${blank + 1} needs a label, or remove it.`;
  return e;
}

// ── Payload ───────────────────────────────────────────────────────────────

export interface PayloadContext {
  onlinePaymentsActive: boolean;
  /** The saved service when editing, used to keep unknown config keys. */
  service?: AnyFixMe | null;
  /** Saved draft, so unchanged SLA settings are not re-sent. */
  initial?: OfferingDraft | null;
}

const splitList = (raw: string) => raw.split(',').map((s) => s.trim()).filter(Boolean);

/** Body for POST /service and PATCH /service/:id. */
export function draftToPayload(d: OfferingDraft, ctx: PayloadContext): Record<string, unknown> {
  const existingComm = ctx.service?.communicationConfig || {};
  const slaChanged =
    !ctx.initial ||
    ctx.initial.slaMode !== d.slaMode ||
    ctx.initial.warningThresholdMins !== d.warningThresholdMins ||
    ctx.initial.breachThresholdMins !== d.breachThresholdMins ||
    ctx.initial.escalationPhones !== d.escalationPhones;

  const payload: Record<string, unknown> = {
    name: d.name.trim(),
    ...(d.slug.trim() ? { slug: d.slug.trim() } : { slug: '' }),
    description: d.description,
    department: d.department.trim(),
    expectedDuration: Number(d.durationMins),
    maxOverdueMinutes: Number(d.maxOverdueMinutes),
    locationId: d.locationId,
    allowAppointments: d.bookableOnline,
    allowProviderSelection: d.allowProviderSelection,
    requireManualCheckIn: d.requireManualCheckIn,
    appointmentGranularityMins: Number(d.granularityMins),
    requiredSkills: splitList(d.requiredSkills),
    dateSelectionType: d.dateSelectionType,
    maxDaysInAdvance: Number(d.maxDaysInAdvance),
    basePrice: d.price.trim() ? Math.round(Number(d.price) * 100) : null,
    priceCurrency: d.currency,
    paymentTiming: d.paymentTiming === 'NONE' ? 'NONE' : effectiveTiming(d),
    checkinPayMode: !ctx.onlinePaymentsActive || !d.checkinPayMode ? 'COUNTER_ONLY' : d.checkinPayMode,
    allowOfflinePayment: d.allowOfflinePayment,
    allowUnpaidCheckout: d.allowUnpaidCheckout,
    autoSendInvoice: d.autoSendInvoice,
    enableCatalog: d.enableCatalog,
    formConfig: d.formConfig,
    useLocationHours: d.useLocationHours,
    businessHoursOverride: d.useLocationHours ? null : d.businessHoursOverride ?? DEFAULT_WEEK,
    exceptionDatesOverride: d.useLocationHours ? null : d.exceptionDatesOverride,
    communicationConfig: {
      ...existingComm,
      channelsEnabled: {
        ...(existingComm.channelsEnabled || {}),
        liveSocket: true,
        webPush: d.commWebPush,
        email: d.commEmail,
        whatsapp: d.commWhatsApp,
        sms: false,
      },
      waterfallRules: {
        ...(existingComm.waterfallRules || {}),
        skipWhatsAppIfTabActive: d.commSkipWhatsAppIfTabActive,
      },
      walkInEnabled: d.walkIn,
    },
  };

  // Only sent when changed, so callers holding a service without its
  // staff list never clear the assignments.
  const sameIds = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();
  if (ctx.initial ? !sameIds(ctx.initial.staffIds, d.staffIds) : d.staffIds.length > 0) payload.staffIds = d.staffIds;
  if (ctx.initial ? !sameIds(ctx.initial.resourceIds, d.resourceIds) : d.resourceIds.length > 0) {
    payload.resourceIds = d.resourceIds;
  }

  if (slaChanged) {
    payload.slaMode = d.slaMode;
    payload.warningThresholdMins = Number(d.warningThresholdMins) || 15;
    payload.breachThresholdMins = Number(d.breachThresholdMins) || 30;
    payload.escalationPhones = splitList(d.escalationPhones);
  }
  return payload;
}

/** Fields the create endpoint ignores; sent in a follow-up PATCH when not default. */
export function draftToCapacityPatch(d: OfferingDraft): Record<string, number> {
  return { bufferDuration: Number(d.bufferMins), concurrentSlots: Number(d.capacity) };
}

export function isDirty(a: OfferingDraft, b: OfferingDraft): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

// ── Cancellation & deposit policy ─────────────────────────────────────────

export type FeeType = 'PERCENT' | 'FIXED';

export interface PolicyRecord {
  serviceId: string | null;
  freeCancelWindowHours: number;
  lateCancelFeeType: FeeType;
  lateCancelFeeValue: number;
  noShowFeeType: FeeType;
  noShowFeeValue: number;
  depositPercent: number;
  isActive: boolean;
}

/** GET /cancellation-policies */
export interface PolicyList {
  default: PolicyRecord | null;
  overrides: PolicyRecord[];
}

/** Fixed fees are typed in major units ("50.00"); percentages as whole numbers. */
export interface PolicyDraft {
  /** True when this offering has its own policy instead of the workspace default. */
  custom: boolean;
  isActive: boolean;
  freeCancelWindowHours: string;
  depositPercent: string;
  lateCancelFeeType: FeeType;
  lateCancelFee: string;
  noShowFeeType: FeeType;
  noShowFee: string;
}

const feeIn = (type: FeeType, value: number) => (type === 'FIXED' ? (value / 100).toFixed(2) : String(value));
const feeOut = (type: FeeType, raw: string) =>
  type === 'FIXED' ? Math.round(Number(raw) * 100) : Math.round(Number(raw));

function policyDraftOf(p: PolicyRecord | null, custom: boolean): PolicyDraft {
  const late = p?.lateCancelFeeType ?? 'PERCENT';
  const noShow = p?.noShowFeeType ?? 'PERCENT';
  return {
    custom,
    isActive: p?.isActive ?? true,
    freeCancelWindowHours: String(p?.freeCancelWindowHours ?? 24),
    depositPercent: String(p?.depositPercent ?? 0),
    lateCancelFeeType: late,
    lateCancelFee: feeIn(late, p?.lateCancelFeeValue ?? 0),
    noShowFeeType: noShow,
    noShowFee: feeIn(noShow, p?.noShowFeeValue ?? 0),
  };
}

/** The offering's own policy, or the workspace default it inherits. */
export function policyDraftFrom(list: PolicyList | null | undefined, serviceId?: string): PolicyDraft {
  const own = serviceId ? list?.overrides?.find((p) => p.serviceId === serviceId) : undefined;
  return policyDraftOf(own ?? list?.default ?? null, Boolean(own));
}

/** Back to the workspace default (the values shown become the default's). */
export function inheritPolicy(list: PolicyList | null | undefined): PolicyDraft {
  return policyDraftOf(list?.default ?? null, false);
}

export function validatePolicy(p: PolicyDraft): OfferingErrors {
  if (!p.custom) return {};
  const e: OfferingErrors = {};
  if (intIn(p.freeCancelWindowHours, 0, 720) === null) e.policyWindow = 'Enter hours between 0 and 720.';
  if (intIn(p.depositPercent, 0, 100) === null) e.policyDeposit = 'Enter a percentage between 0 and 100.';
  const fee = (type: FeeType, raw: string) => {
    const n = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(n) || n < 0) return 'Enter 0 or more.';
    if (type === 'PERCENT' && (n > 100 || !Number.isInteger(n))) return 'Enter a whole percentage up to 100.';
    return null;
  };
  const late = fee(p.lateCancelFeeType, p.lateCancelFee);
  if (late) e.policyLateFee = late;
  const noShow = fee(p.noShowFeeType, p.noShowFee);
  if (noShow) e.policyNoShowFee = noShow;
  return e;
}

/** Body for PUT /cancellation-policies/services/:serviceId. */
export function policyToPayload(p: PolicyDraft) {
  return {
    isActive: p.isActive,
    freeCancelWindowHours: Number(p.freeCancelWindowHours),
    depositPercent: Number(p.depositPercent),
    lateCancelFeeType: p.lateCancelFeeType,
    lateCancelFeeValue: feeOut(p.lateCancelFeeType, p.lateCancelFee),
    noShowFeeType: p.noShowFeeType,
    noShowFeeValue: feeOut(p.noShowFeeType, p.noShowFee),
  };
}
