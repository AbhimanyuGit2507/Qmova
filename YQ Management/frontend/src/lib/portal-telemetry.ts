import { getBackendUrl } from './api';

export type PortalTelemetryEvent =
  | 'PORTAL_VIEW'
  | 'LOCATION_SELECTED'
  | 'SERVICE_SELECTED'
  | 'OTP_REQUESTED'
  | 'BOOKING_COMPLETED'
  | 'CHECKIN_CONFIRMED'
  | 'RESCHEDULE_VISIT'
  | 'CONVERT_TO_BOOKING'
  | 'CANCEL_VISIT';

const SESSION_KEY = 'yq_portal_session_id';

function getSessionId(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

function getDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export function trackPortalEvent(params: {
  tenantId?: string | null;
  locationId?: string | null;
  serviceId?: string | null;
  eventType: PortalTelemetryEvent;
  source?: string;
  hasGeolocation?: boolean;
  metadata?: Record<string, unknown>;
}) {
  if (typeof window === 'undefined' || !params.tenantId) return;

  try {
    // Respect explicit cookie consent decline for analytics telemetry when configured
    const consentRaw = localStorage.getItem('qmova_cookie_consent');
    if (consentRaw) {
      const parsed = JSON.parse(consentRaw);
      if (parsed && parsed.analytics === false) return;
    }

    const url = `${getBackendUrl()}/public-visit/telemetry`;
    const payload = {
      tenantId: params.tenantId,
      ...(params.locationId ? { locationId: params.locationId } : {}),
      ...(params.serviceId ? { serviceId: params.serviceId } : {}),
      sessionId: getSessionId(),
      eventType: params.eventType,
      path: window.location.pathname,
      source: params.source || 'booking_portal',
      deviceType: getDeviceType(),
      hasGeolocation: Boolean(params.hasGeolocation),
      ...(params.metadata ? { metadata: params.metadata } : {}),
    };

    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-blocking telemetry
  }
}
