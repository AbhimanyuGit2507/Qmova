import { tr } from '@/lib/i18n';
import { getBackendUrl } from '@/lib/api';

export interface StepFormField {
  id?: string;
  name?: string;
  label: string;
  type?:
    | 'text'
    | 'textarea'
    | 'select'
    | 'dropdown'
    | 'radio'
    | 'multiselect'
    | 'checkbox'
    | 'number'
    | 'date';
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

export interface StepOrderItem {
  id?: string;
  itemId?: string;
  name: string;
  description?: string;
  price?: number;
  unitPrice?: number;
  inStock?: boolean;
}

export interface FeedbackQuestion {
  id?: string;
  question?: string;
  label?: string;
}

export interface TemplateStep {
  type: string;
  isOptional?: boolean;
  customerInstruction?: string | null;
  locationDescription?: string | null;
  floorNumber?: number | null;
  roomNumber?: string | null;
  buildingWing?: string | null;
  stepPrice?: number | null;
  stepPriceCurrency?: string | null;
  isPriceVariable?: boolean;
  formConfig?: {
    fields?: StepFormField[];
  } | null;
  customerView?: {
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
    fields?: StepFormField[];
  } | null;
  notifyCustomerOnActivation?: boolean;
  orderItems?: StepOrderItem[];
  orderMultiSelect?: boolean;
  orderShowPrices?: boolean;
  orderCatalogId?: string | null;
}

export interface VisitStepItem {
  id: string;
  stepOrder: number;
  name: string;
  type?: string;
  status:
    | 'LOCKED'
    | 'PENDING'
    | 'QUEUED'
    | 'ACTIVE'
    | 'UNLOCKED'
    | 'DONE'
    | 'SKIPPED'
    | 'EXPIRED'
    | 'DEFERRED';
  formData?: Record<string, unknown>;
  selectedItems?: StepOrderItem[];
  amountCharged?: number | null;
  paymentStatus?: string | null;
  templateStep?: TemplateStep;
  deferredUntil?: string | Date | null;
}

export function getStepFieldKey(field: StepFormField, idx: number): string {
  return String(field?.id || field?.name || `field_${idx}`);
}

export async function fetchVisitStatus(accessToken: string) {
  const baseUrl = getBackendUrl();

  const res = await fetch(`${baseUrl}/public-visit/${accessToken}`, {
    headers: { 'Content-Type': 'application/json' },
  });

  if (!res.ok) {
    if (res.status === 404) throw new Error('Visit not found');
    const errBody = await res.json().catch(() => null);
    throw new Error(errBody?.message || tr('Failed to fetch visit status'));
  }
  return res.json();
}

