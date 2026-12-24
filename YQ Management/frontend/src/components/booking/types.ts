/** Shared types and helpers for the customer booking funnel. */

/** Masks a phone/email for the OTP sheet ("+27*****1234", "ja**@x.com"). */
export function maskContactForOtp(value: string, channel: 'whatsapp' | 'email'): string {
  const s = value.trim();
  if (!s) return '';
  if (channel === 'email' || s.includes('@')) {
    const [local, domain] = s.split('@');
    if (!domain) return '***';
    const vis = local.slice(0, 2);
    return `${vis}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
  }
  const visibleEnd = s.slice(-4);
  const prefix = s.startsWith('+') ? s.slice(0, 3) : s.slice(0, 2);
  return `${prefix}${'*'.repeat(Math.max(3, s.length - prefix.length - 4))}${visibleEnd}`;
}

export interface BookingService {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  expectedDuration?: number;
  locationId?: string;
  dateSelectionType?: string;
  maxDaysInAdvance?: number;
  formConfig?: AnyFixMe[];
  allowAppointments?: boolean;
  allowProviderSelection?: boolean;
  asksPartySize?: boolean;
  isOpenNow?: boolean;
  communicationConfig?: { walkInEnabled?: boolean; [key: string]: AnyFixMe } | null;
  queues: BookingQueue[];
  basePrice?: number;
  currency?: string;
  priceCurrency?: string;
  enableCatalog?: boolean;
  catalog?: {
    id: string;
    name: string;
    currency: string;
    items: Array<{
      id: string;
      name: string;
      description?: string;
      unitPrice?: number;
      category?: string;
      imageUrl?: string;
      maxQty?: number;
      isAvailable?: boolean;
      sortOrder?: number;
    }>;
  };
}

export interface BookingQueue {
  id: string;
  name: string;
  status: string;
  /** Why nobody can join right now, when the line is not open. */
  closedBecause?: string | null;
  allowAppointments: boolean;
  appointmentGranularityMins: number;
  formConfig?: AnyFixMe[];
}
