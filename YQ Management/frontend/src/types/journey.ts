/**
 * Types for the Journeys builder.
 *
 * Two layers:
 *  - API shapes (`JourneyStep`, `JourneyFlow`) as the backend returns them.
 *  - Editor shapes (`StageDraft`): what the inspector edits. Numbers are kept as
 *    strings while typing and only converted when the draft is validated.
 *
 * Settings that only make sense for one stage type live in `StageDraft.config`,
 * a union discriminated by `type`.
 */

export const STAGE_TYPES = [
  'CHECK_IN',
  'CHECK_OUT',
  'CHECKPOINT',
  'SERVICE',
  'COLLECTION',
  'PAYMENT',
  'WAITING_PERIOD',
  'NOTIFICATION',
  'FORM',
  'ORDER',
] as const;
export type StageType = (typeof STAGE_TYPES)[number];

export const STAGE_TRIGGERS = ['MANUAL_STAFF', 'MANUAL_CUSTOMER', 'AUTOMATIC', 'SCHEDULED'] as const;
export type StageTrigger = (typeof STAGE_TRIGGERS)[number];

export const WATERFALL_CONDITIONS = [
  'ONLY_IF_TAB_DISCONNECTED',
  'ALWAYS',
  'ONLY_IF_PUSH_FAILS',
] as const;
export type WaterfallCondition = (typeof WATERFALL_CONDITIONS)[number];

export type NotificationChannel = 'liveSocket' | 'webPush' | 'email' | 'whatsapp';

export interface NotificationRules {
  channelsEnabled: Record<NotificationChannel, boolean>;
  waterfallCondition: WaterfallCondition;
}

export interface StageFormField {
  id: string;
  label: string;
  type:
    | 'text'
    | 'textarea'
    | 'number'
    | 'date'
    | 'dropdown'
    | 'radio'
    | 'multiselect'
    | 'checkbox';
  required: boolean;
  placeholder?: string;
  options?: string[];
}

/** What the customer's phone shows for a stage. Extra keys are kept as-is. */
export interface CustomerView {
  title?: string;
  message?: string;
  showEta?: boolean;
  showQueuePosition?: boolean;
  showLocationHint?: boolean;
  locationHint?: string;
  showStaffName?: boolean;
  ctaLabel?: string;
  ctaUrl?: string;
  icon?: string;
  fields?: StageFormField[];
}

// ── API shapes ───────────────────────────────────────────────────────────────

export interface StepTransition {
  toStepId: string;
  label?: string | null;
  isDefault?: boolean;
  priority?: number;
  condition?: { outcome?: string } | null;
}

/** Item on an ORDER stage menu. `unitPrice` is in cents. */
export interface OrderItem {
  id: string;
  name: string;
  category?: string;
  unitPrice: number;
  currency: string;
  maxQty: number;
  isAvailable: boolean;
}

export interface JourneyStep {
  id: string;
  name: string;
  description?: string | null;
  type: StageType;
  stepOrder: number;
  isSystem?: boolean;
  isOptional?: boolean;
  /** Job titles that do this stage. Empty: anyone. */
  allowedStaffRoles?: string[] | null;
  trigger?: StageTrigger | null;
  outcomeOptions?: string[] | null;
  customerInstruction?: string | null;
  staffInstruction?: string | null;
  floorNumber?: number | null;
  roomNumber?: string | null;
  mapImageUrl?: string | null;
  locationDescription?: string | null;
  /** Cents. */
  stepPrice?: number | null;
  stepPriceCurrency?: string | null;
  isPriceVariable?: boolean | null;
  expiresAfterDays?: number | null;
  expiresAfterHours?: number | null;
  deferredByDays?: number | null;
  deferredByHours?: number | null;
  expectedDuration?: number | null;
  bufferDuration?: number | null;
  concurrentSlots?: number | null;
  entitlementUnit?: string | null;
  entitlementFormula?: string | null;
  entitlementFixed?: number | null;
  allowPartialRedemption?: boolean | null;
  preventDoubleRedemption?: boolean | null;
  requiresQrScan?: boolean | null;
  requiresStaffAction?: boolean | null;
  notifyCustomerOnActivation?: boolean | null;
  notificationTemplate?: string | null;
  notificationRules?: Partial<NotificationRules> | null;
  notifyStaffOnActivation?: boolean | null;
  formConfig?: Record<string, unknown> | null;
  orderItems?: OrderItem[] | null;
  orderMultiSelect?: boolean | null;
  orderShowPrices?: boolean | null;
  orderCatalogId?: string | null;
  customerView?: CustomerView | null;
  transitions?: StepTransition[] | null;
}

export type PaymentTiming = 'NONE' | 'BOOKING' | 'CHECKIN' | 'CHECKOUT';
export type CheckinPayMode = 'COUNTER_ONLY' | 'STRIPE_ONLY' | 'BOTH';

export interface JourneyFlow {
  id: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  serviceId?: string | null;
  /** Version for safe saves (sent back as expectedUpdatedAt). */
  updatedAt?: string;
  service?: {
    allowAppointments?: boolean;
    enableCatalog?: boolean;
    communicationConfig?: { walkInEnabled?: boolean } | null;
  } | null;
  steps: JourneyStep[];
  paymentTiming?: PaymentTiming | null;
  checkinPayMode?: CheckinPayMode | null;
  allowUnpaidCheckout?: boolean | null;
  autoSendInvoice?: boolean | null;
}

// ── Editor shapes ────────────────────────────────────────────────────────────

/** How a COLLECTION stage works out how many items a customer gets. */
export type EntitlementRuleDraft =
  | { mode: 'fixed'; units: string }
  | { mode: 'party' }
  | { mode: 'formField'; field: string; fallback: string }
  /** `formula` is `custom_quantity`, or a legacy `metadata.*` expression kept as saved. */
  | { mode: 'custom'; formula: string; fallback: string }
  | { mode: 'unlimited' };

export interface OrderItemDraft {
  id: string;
  name: string;
  category: string;
  /** Major currency units (e.g. "35.50"). Converted to cents on save. */
  price: string;
  currency: string;
  maxQty: string;
  isAvailable: boolean;
}

/** Settings that belong to one stage type only. */
export type StageTypeConfig =
  | { type: 'CHECK_IN' | 'CHECK_OUT' | 'CHECKPOINT' | 'SERVICE' | 'WAITING_PERIOD' | 'NOTIFICATION' | 'PAYMENT' }
  | {
      type: 'COLLECTION';
      unit: string;
      rule: EntitlementRuleDraft;
      allowPartialRedemption: boolean;
    }
  | {
      type: 'ORDER';
      items: OrderItemDraft[];
      multiSelect: boolean;
      showPrices: boolean;
      catalogId: string;
    }
  /** The form definition has no editor yet; it is carried through unchanged. */
  | { type: 'FORM'; formConfig: Record<string, unknown> | null };

export interface StageDraft {
  name: string;
  description: string;
  isOptional: boolean;
  allowedStaffRoles: string[];
  trigger: StageTrigger;
  outcomeOptions: string[];
  customerInstruction: string;
  staffInstruction: string;
  floorNumber: string;
  roomNumber: string;
  mapImageUrl: string;
  expectedDuration: string;
  bufferDuration: string;
  concurrentSlots: string;
  expiresAfterDays: string;
  expiresAfterHours: string;
  deferredByDays: string;
  deferredByHours: string;
  /** Major currency units. Only PAYMENT stages edit it; other types carry it through. */
  stepPrice: string;
  stepPriceCurrency: string;
  isPriceVariable: boolean;
  requiresQrScan: boolean;
  requiresStaffAction: boolean;
  notifyCustomerOnActivation: boolean;
  notificationTemplate: string;
  notificationRules: NotificationRules;
  notifyStaffOnActivation: boolean;
  customerView: CustomerView;
  config: StageTypeConfig;
}

/** Field errors keyed by path, e.g. `name`, `config.units`, `config.items.2.name`. */
export type StageErrors = Record<string, string>;

/** Body sent to POST/PATCH /service-flows/:id/steps. */
export type StageDto = Record<string, unknown>;

export type StageValidation =
  | { ok: true; dto: StageDto; errors: Record<string, never> }
  | { ok: false; dto: null; errors: StageErrors };
