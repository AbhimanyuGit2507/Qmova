import React, { useState, useEffect, useCallback, useRef } from 'react';
import Head from 'next/head';
import { GetServerSideProps } from 'next';
import { useRouter } from 'next/router';
import { motion, AnimatePresence } from 'framer-motion';
import 'react-phone-number-input/style.css';
import { useTheme } from '../../../../components/ThemeProvider';
import { CreditCard, Loader2, AlertCircle } from 'lucide-react';
import { fetchApi, getBackendUrl } from '../../../../lib/api';
import 'react-datepicker/dist/react-datepicker.css';
import { normalizeCustomerExperience } from '@yq/shared';
import { LocationStep } from '../../../../components/booking/LocationStep';
import { ServiceStep } from '../../../../components/booking/ServiceStep';
import {
  SlotAndDetailsStep,
  type ServiceBookingDetails,
} from '../../../../components/booking/SlotAndDetailsStep';
import { ContactStep, CUSTOMER_PROFILE_STORAGE_KEY } from '../../../../components/booking/ContactStep';
import { PaymentStep } from '../../../../components/booking/PaymentStep';
import { BookingErrorBoundary } from '../../../../components/booking/BookingErrorBoundary';
import { OtpVerifyForm } from '../../../../components/customer/OtpVerifyForm';
import {
  CustomerPortalShell,
  PortalStickyFooter,
  StepProgressBar,
} from '../../../../components/customer/CustomerPortalShell';
import { DEFAULT_BRAND_COLOR } from '../../../../lib/brand-theme';
import { formatMinorCurrency, getMinOnlineThreshold } from '../../../../lib/currency';
import { buildTenantPortalPath } from '../../../../lib/portal-routes';
import { trackPortalEvent } from '../../../../lib/portal-telemetry';
import { slugify } from '../../../../lib/utils';
import { detectCountryCode, getInitialCountryIso } from '../../../../lib/country-codes';

function maskContactForOtp(value: string, channel: 'whatsapp' | 'email'): string {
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

interface Service {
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
  isOpenNow?: boolean;
  communicationConfig?: { walkInEnabled?: boolean; [key: string]: AnyFixMe } | null;
  queues: Queue[];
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

interface Queue {
  id: string;
  name: string;
  status: string;
  allowAppointments: boolean;
  appointmentGranularityMins: number;
  formConfig?: AnyFixMe[];
}

interface TenantPortalProps {
  tenant: AnyFixMe;
  services: Service[];
  queues: Queue[];
  error?: string;
  ipCountry?: string;
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  const { subdomain } = context.params as { subdomain: string };
  const baseUrl = getBackendUrl();

  try {
    const tenantRes = await fetch(`${baseUrl}/tenant/public/${subdomain}`);
    if (!tenantRes.ok) return tenantRes.status === 404 ? { notFound: true } : { props: { tenant: null, services: [], queues: [], error: 'Unable to load.' } };
    const tenant = await tenantRes.json();

    const [servicesRes, queuesRes] = await Promise.all([
      fetch(`${baseUrl}/service/public/tenant/${tenant.id}`),
      fetch(`${baseUrl}/queue/public/tenant/${tenant.id}`),
    ]);

    const servicesRaw: Service[] = servicesRes.ok ? await servicesRes.json() : [];
    const services: Service[] = servicesRaw.filter(
      (s: AnyFixMe) => !s.isArchived && s.name !== 'Archived Services' && !s.name?.toLowerCase()?.includes('archived services')
    );
    const queues: Queue[] = queuesRes.ok ? await queuesRes.json() : [];

    const ipCountry = context.req.headers['x-vercel-ip-country'] as string || null;

    return { props: { tenant, services, queues, ipCountry } };
  } catch {
    return { props: { tenant: null, services: [], queues: [], error: 'Unable to load tenant information.', ipCountry: null } };
  }
};

export default function TenantBooking({ tenant, services, queues: _queues, error, ipCountry }: TenantPortalProps) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const customerExp = React.useMemo(
    () => normalizeCustomerExperience(tenant?.customerExperience),
    [tenant?.customerExperience],
  );
  const [step, setStep] = useState(1);
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [globalResponses, setGlobalResponses] = useState<Record<string, AnyFixMe>>({});
  const [accompanyingGuests, setAccompanyingGuests] = useState(0);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [defaultCountry, setDefaultCountry] = useState<AnyFixMe>(() => ipCountry || getInitialCountryIso());
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [regionBlocked, setRegionBlocked] = useState(false);
  const generateIdempotencyKey = useCallback(() => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return Math.random().toString(36).substring(2) + Date.now().toString(36);
  }, []);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return Math.random().toString(36).substring(2) + Date.now().toString(36);
  });
  const resetIdempotencyKey = useCallback(() => {
    setIdempotencyKey(generateIdempotencyKey());
  }, [generateIdempotencyKey]);
  const isNavigatingToStatusRef = useRef(false);
  const isRedirectingToGatewayRef = useRef(false);

  const [createdVisits, setCreatedVisits] = useState<AnyFixMe[]>([]);
  const [isPayAtCounter, setIsPayAtCounter] = useState(false);

  const redirectToStatus = useCallback((visitsData: AnyFixMe[]) => {
    const accessTokens = Array.isArray(visitsData) ? visitsData.map((d: AnyFixMe) => d.accessToken).filter(Boolean) : [];

    if (accessTokens.length > 0) {
      try {
        const stored = JSON.parse(localStorage.getItem('qmova_active_tokens') || '[]');
        const updatedTokens = Array.from(new Set([...stored, ...accessTokens]));
        localStorage.setItem('qmova_active_tokens', JSON.stringify(updatedTokens));
        const sub = router.query.subdomain as string;
        if (sub) {
          localStorage.setItem(`qmova_active_tokens_${sub}`, JSON.stringify(updatedTokens));
        }
        if (name || phone || email) {
          localStorage.setItem(
            CUSTOMER_PROFILE_STORAGE_KEY,
            JSON.stringify({
              name: name.trim() || undefined,
              phone: phone.trim() || undefined,
              email: email.trim() || undefined,
            }),
          );
        }
        if (tenant?.id) {
          sessionStorage.removeItem(`booking_state_${tenant.id}`);
        }
        sessionStorage.removeItem('bookingState');
        if (typeof document !== 'undefined') {
          document.cookie = `qmova_session=${updatedTokens.join(',')}; path=/; max-age=604800; SameSite=Lax`;
        }
      } catch (e) {
        console.error('Failed to save tokens to local storage', e);
        // Status page also reads the cookie, so the tokens are never lost.
        document.cookie = `qmova_session=${accessTokens.join(',')}; path=/; max-age=604800; SameSite=Lax`;
      }
    }

    trackPortalEvent({
      tenantId: tenant?.id,
      locationId: selectedLocationId,
      serviceId: selectedServiceIds[0],
      eventType: 'BOOKING_COMPLETED',
      metadata: { visitCount: visitsData?.length || 0 },
    });

    // Tokens were persisted above (localStorage + qmova_session cookie); keep
    // them out of the URL so they never reach history or Referer headers.
    const targetUrl = buildTenantPortalPath('/booking/status', window.location.pathname, router.query.subdomain as string);
    router.push(
      {
        pathname: '/_tenant/[subdomain]/booking/status',
        query: { subdomain: router.query.subdomain as string },
      },
      targetUrl,
    );
  }, [email, name, phone, router, selectedLocationId, selectedServiceIds, tenant]);

  const [isRestored, setIsRestored] = useState(false);
  const [hasAutoSelected, setHasAutoSelected] = useState(false);

  // Safely extract URL branch slug and optional service slug (/booking/[locSlug]/[serviceSlug])
  const { urlSlug, urlServiceSlug } = React.useMemo(() => {
    const { slug } = router.query;
    if (Array.isArray(slug) && slug.length > 0) {
      return {
        urlSlug: typeof slug[0] === 'string' ? slug[0] : null,
        urlServiceSlug: typeof slug[1] === 'string' ? slug[1] : null,
      };
    }
    if (typeof slug === 'string' && slug.length > 0) {
      return { urlSlug: slug, urlServiceSlug: null };
    }
    if (typeof window !== 'undefined') {
      const pathParts = window.location.pathname.split('?')[0].split('/').filter(Boolean);
      const bookingIdx = pathParts.indexOf('booking');
      if (bookingIdx !== -1 && pathParts[bookingIdx + 1]) {
        return {
          urlSlug: decodeURIComponent(pathParts[bookingIdx + 1]),
          urlServiceSlug: pathParts[bookingIdx + 2]
            ? decodeURIComponent(pathParts[bookingIdx + 2])
            : null,
        };
      }
    }
    return { urlSlug: null, urlServiceSlug: null };
  }, [router.query]);

  const isDirectLocation = Boolean(urlSlug) || Boolean(tenant?.locations && tenant.locations.length <= 1);
  const isFirstStep = (step === 1) || (step === 2 && isDirectLocation);

  // State for the per-service dynamic flow
  const [currentServiceIndex, setCurrentServiceIndex] = useState(0);
  const [availableProviders, setAvailableProviders] = useState<Record<string, AnyFixMe[]>>({});
  const [serviceDetails, setServiceDetails] = useState<Record<string, ServiceBookingDetails>>({});

  const [availableSlots, setAvailableSlots] = useState<Record<string, AnyFixMe[]>>({});
  const [loadingSlots, setLoadingSlots] = useState<Record<string, boolean>>({});
  const [slotsError, setSlotsError] = useState<Record<string, boolean>>({});
  const [availableDatesMap, setAvailableDatesMap] = useState<Record<string, string[]>>({});
  const [loadingDates, setLoadingDates] = useState(false);
  const [datesError, setDatesError] = useState(false);
  const [slotCollisionOptions, setSlotCollisionOptions] = useState<
    Array<{ time: string; displayTime: string }>
  >([]);

  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpChannel, setOtpChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Unified session persistence - Save (preserving Step 4.5 pending checkout across reload)
  useEffect(() => {
    if (isRestored && typeof window !== 'undefined' && step < 5 && tenant?.id) {
      try {
        sessionStorage.setItem(
          `booking_state_${tenant.id}`,
          JSON.stringify({
            step,
            selectedLocationId,
            name,
            phone,
            email,
            globalResponses,
            accompanyingGuests,
            selectedServiceIds,
            currentServiceIndex,
            serviceDetails,
            idempotencyKey,
            createdVisits: step === 4.5 ? createdVisits : [],
          }),
        );
      } catch (e) {
        console.error('Failed to save booking state', e);
      }
    }
  }, [
    isRestored,
    step,
    selectedLocationId,
    name,
    phone,
    email,
    globalResponses,
    accompanyingGuests,
    selectedServiceIds,
    currentServiceIndex,
    serviceDetails,
    idempotencyKey,
    createdVisits,
    tenant?.id,
  ]);

  useEffect(() => {
    detectCountryCode().then((country) => {
      if (country) {
        const detected = ipCountry || country.country;
        setDefaultCountry(detected);
        
        // Check operating countries
        if (tenant?.operatingCountries && tenant.operatingCountries.length > 0) {
          if (!tenant.operatingCountries.includes(detected)) {
            setRegionBlocked(true);
          }
        }
      }
    });
  }, [ipCountry, tenant]);

  // Handle Stripe 3D Secure / wallet redirect return
  useEffect(() => {
    if (!router.isReady) return;
    const { redirect_status } = router.query;
    if (redirect_status === 'succeeded' && typeof window !== 'undefined') {
      const savedVisitsStr = sessionStorage.getItem('qmova_pending_visits');
      if (savedVisitsStr) {
        try {
          const savedVisits = JSON.parse(savedVisitsStr);
          sessionStorage.removeItem('qmova_pending_visits');
          redirectToStatus(savedVisits);
        } catch (e) {
          console.error('Error handling redirect status:', e);
        }
      }
    }
  }, [router.isReady, router.query, redirectToStatus]);

  // Handle Paystack redirect return if returned to booking page
  useEffect(() => {
    if (!router.isReady) return;
    const { paystack_ref, reference, trxref } = router.query;
    const pRef = (paystack_ref || reference || trxref) as string | undefined;
    if (pRef && typeof window !== 'undefined') {
      const savedVisitsStr = sessionStorage.getItem('qmova_pending_visits');
      if (savedVisitsStr) {
        try {
          const savedVisits = JSON.parse(savedVisitsStr);
          sessionStorage.removeItem('qmova_pending_visits');
          fetchApi('/tenant-payments/public/paystack/verify', {
            method: 'POST',
            body: JSON.stringify({ reference: pRef }),
          }).catch((err) => console.warn('Paystack return verify err:', err));
          redirectToStatus(savedVisits);
        } catch (e) {
          console.error('Error handling Paystack redirect return:', e);
        }
      }
    }
  }, [router.isReady, router.query, redirectToStatus]);

  // Auto-select location/service/queue based on URL query params & Session Restore
  useEffect(() => {
    if (!tenant || !router.isReady || hasAutoSelected) return;
    let active = true;

    queueMicrotask(() => {
      if (!active) return;
      setHasAutoSelected(true);

      let restored = false;
      let savedStep = 1;
      try {
        const saved = sessionStorage.getItem(`booking_state_${tenant.id}`) || sessionStorage.getItem('bookingState');
        if (saved) {
          const s = JSON.parse(saved);
          if (s.step && [1, 2, 3, 3.5, 4, 4.5].includes(s.step)) {
            savedStep = s.step;
            setStep(s.step);
          }
          if (s.selectedLocationId) setSelectedLocationId(s.selectedLocationId);
          if (s.name) setName(s.name);
          if (s.phone) setPhone(s.phone);
          if (s.email) setEmail(s.email);
          if (s.globalResponses) setGlobalResponses(s.globalResponses);
          if (s.accompanyingGuests !== undefined) setAccompanyingGuests(s.accompanyingGuests);
          if (s.selectedServiceIds) setSelectedServiceIds(s.selectedServiceIds);
          if (s.currentServiceIndex !== undefined) setCurrentServiceIndex(s.currentServiceIndex);
          if (s.serviceDetails) setServiceDetails(s.serviceDetails);
          if (s.idempotencyKey) setIdempotencyKey(s.idempotencyKey);
          if (Array.isArray(s.createdVisits) && s.createdVisits.length > 0) {
            setCreatedVisits(s.createdVisits);
          }
          restored = true;
        }
      } catch (e) {
        console.error('Failed to restore booking state', e);
      }
      setIsRestored(true);

      const { locationId, location, serviceId, service, queueId, mode } = router.query;
      const locQuery = typeof locationId === 'string' ? locationId : typeof location === 'string' ? location : undefined;
      const svcQuery = typeof serviceId === 'string' ? serviceId : typeof service === 'string' ? service : undefined;
      const queueQuery = typeof queueId === 'string' ? queueId : undefined;
      const preferWalkIn = mode === 'walkin';

      trackPortalEvent({
        tenantId: tenant.id,
        eventType: 'PORTAL_VIEW',
        source: urlServiceSlug ? 'service_link' : urlSlug ? 'branch_link' : queueQuery ? 'queue_link' : preferWalkIn ? 'qr_walkin' : 'booking_portal',
      });

      const walkInCapable = (s: Service) =>
        (s.queues || []).some((q) => q.status === 'ACTIVE') &&
        s.communicationConfig?.walkInEnabled !== false &&
        (s as AnyFixMe).isOpenNow !== false;

      const selectServiceFromEntry = (matchedService: Service, preferredQueueId?: string) => {
        if (matchedService.locationId) setSelectedLocationId(matchedService.locationId);
        setSelectedServiceIds([matchedService.id]);
        const canWalkIn = walkInCapable(matchedService);
        const defaultJoinMode: 'immediate' | 'appointment' =
          preferWalkIn && canWalkIn
            ? 'immediate'
            : !matchedService.allowAppointments || canWalkIn
              ? 'immediate'
              : 'appointment';
        setServiceDetails((prev) => ({
          ...prev,
          [matchedService.id]: {
            ...(prev[matchedService.id] || {}),
            joinMode: defaultJoinMode,
            selectedDate: '',
            selectedSlot: '',
            responses: prev[matchedService.id]?.responses || {},
            ...(preferredQueueId ? { queueId: preferredQueueId } : {}),
          },
        }));
        setStep(3);
      };

      if (locQuery || svcQuery || queueQuery || urlSlug || urlServiceSlug) {
        let resolvedLocId: string | null = null;
        if (urlSlug) {
          const matchedLocation = tenant?.locations?.find(
            (l: AnyFixMe) => l.slug === urlSlug || slugify(l.name) === urlSlug,
          );
          if (matchedLocation) {
            resolvedLocId = matchedLocation.id;
            setSelectedLocationId(matchedLocation.id);
            if (!restored || savedStep < 2) setStep(2);
          } else if (!restored) {
            setStep(1);
          }
        } else if (locQuery) {
          const matchedLoc = tenant?.locations?.find(
            (l: AnyFixMe) => l.id === locQuery || l.slug === locQuery || slugify(l.name) === slugify(locQuery),
          );
          if (matchedLoc) {
            resolvedLocId = matchedLoc.id;
            setSelectedLocationId(matchedLoc.id);
            if (!restored || savedStep < 2) setStep(2);
          }
        }

        const directSvc = urlServiceSlug
          ? services.find(
              (x) =>
                (!resolvedLocId || !x.locationId || x.locationId === resolvedLocId) &&
                (x.slug === urlServiceSlug || slugify(x.name) === urlServiceSlug),
            )
          : svcQuery
            ? services.find(
                (x) =>
                  x.id === svcQuery ||
                  x.slug === svcQuery ||
                  slugify(x.name) === slugify(svcQuery),
              )
            : queueQuery
              ? services.find((x) => (x.queues || []).some((q) => q.id === queueQuery))
              : undefined;

        if (directSvc) {
          selectServiceFromEntry(directSvc, queueQuery);
        }
      } else if (!restored) {
        if (tenant?.locations && tenant.locations.length === 1) {
          const singleLoc = tenant.locations[0];
          setSelectedLocationId(singleLoc.id);
          setStep(2);

          const targetSlug = singleLoc.slug || slugify(singleLoc.name);
          if (typeof window !== 'undefined' && !window.location.pathname.includes(targetSlug)) {
            const isPathBased = window.location.pathname.startsWith('/t/');
            const slugPath = `/booking/${targetSlug}`;
            const fullPath = isPathBased ? `/t/${router.query.subdomain || tenant.subdomain}${slugPath}` : slugPath;
            window.history.replaceState(window.history.state, '', fullPath);
          }
        } else if (!tenant?.locations || tenant.locations.length === 0) {
          setStep(2);
        }
      }
    });

    return () => {
      active = false;
    };
  }, [tenant, router.query, router.isReady, hasAutoSelected, urlSlug, urlServiceSlug, services]);

  // Find the queue for a given service (always use the first ACTIVE one linked)
  const getQueueForService = (serviceId: string) => {
    const s = services.find(x => x.id === serviceId);
    return s?.queues.find(q => q.status === 'ACTIVE') || null;
  };

  const currentServiceId = selectedServiceIds[currentServiceIndex];
  const currentService = services.find(s => s.id === currentServiceId);
  const currentQueue = currentService ? getQueueForService(currentService.id) : null;
  
  const hasQueues = currentService && currentService.queues && currentService.queues.filter(q => q.status === 'ACTIVE').length > 0;
  const walkInAllowed = Boolean(
    currentService &&
    hasQueues &&
    currentService.communicationConfig?.walkInEnabled !== false &&
    (currentService as AnyFixMe).isOpenNow !== false,
  );
  const currentDetails = serviceDetails[currentServiceId] || {
    joinMode: (!currentService?.allowAppointments || walkInAllowed) ? 'immediate' : 'appointment', selectedDate: '', selectedSlot: '', responses: {}
  };

  const updateCurrentDetails = (updates: Partial<typeof currentDetails>) => {
    setServiceDetails(prev => ({
      ...prev,
      [currentServiceId]: { ...currentDetails, ...updates }
    }));
  };

  const goToStep = (newStep: number, serviceIdx?: number) => {
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({ step: newStep, serviceIdx: serviceIdx ?? currentServiceIndex }, '');
      } catch {}
    }
    if (serviceIdx !== undefined) {
      setCurrentServiceIndex(serviceIdx);
    }
    setStep(newStep);
  };

  const handleBack = () => {
    if (step >= 5 || isFirstStep) return;

    if (step === 4.5) {
      setStep(4);
    } else if (step === 4) {
      setStep(3.5);
    } else if (step === 3.5) {
      if (selectedServiceIds.length > 0) {
        setCurrentServiceIndex(Math.max(0, selectedServiceIds.length - 1));
        setStep(3);
      } else {
        setStep(2);
      }
    } else if (step === 3) {
      if (currentServiceIndex > 0) {
        setCurrentServiceIndex(i => i - 1);
      } else {
        setStep(2);
      }
    } else if (step === 2) {
      if (!isDirectLocation) {
        setStep(1);
      }
    } else {
      setStep(isDirectLocation ? 2 : 1);
    }
  };

  // Sync with browser history popstate so hardware/browser back button works smoothly
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (e.state && typeof e.state.step === 'number') {
        const validSteps = [1, 2, 3, 3.5, 4, 4.5, 5];
        if (validSteps.includes(e.state.step)) {
          setStep(e.state.step);
          if (typeof e.state.serviceIdx === 'number') {
            setCurrentServiceIndex(e.state.serviceIdx);
          }
          return;
        }
      }
      setStep(isDirectLocation ? 2 : 1);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isDirectLocation]);

  // Safety guard against missing service in Step 3
  useEffect(() => {
    if (step === 3 && (selectedServiceIds.length === 0 || !currentService)) {
      queueMicrotask(() => setStep(2));
    }
  }, [step, selectedServiceIds.length, currentService]);

  // Safety guard against any invalid/corrupted step value
  useEffect(() => {
    const validSteps = [1, 2, 3, 3.5, 4, 4.5, 5];
    if (!validSteps.includes(step)) {
      queueMicrotask(() => setStep(isDirectLocation ? 2 : 1));
    }
  }, [step, isDirectLocation]);



  const isBrandingEnabled = tenant?.planFeatures?.customBranding !== false && tenant?.branding?.enabled !== false;
  const primaryColor = isBrandingEnabled ? (tenant?.branding?.primaryColor || DEFAULT_BRAND_COLOR) : DEFAULT_BRAND_COLOR;
  const baseUrl = getBackendUrl();

  // Instantly signal abandoned checkout on tab close or back navigation (never during Stripe/Paystack redirect)
  useEffect(() => {
    if (step !== 4.5) {
      isRedirectingToGatewayRef.current = false;
      return;
    }
    isRedirectingToGatewayRef.current = false;
    const pendingVisits = createdVisits.filter(
      (v: AnyFixMe) => v.currentState === 'PENDING_PAYMENT',
    );
    const pendingIds = pendingVisits.map((v: AnyFixMe) => v.id);
    const pendingTokens = pendingVisits.map((v: AnyFixMe) => v.accessToken).filter(Boolean);

    if (pendingIds.length === 0) return;

    const handleUnload = () => {
      if (isNavigatingToStatusRef.current || isRedirectingToGatewayRef.current) return;
      const payload = JSON.stringify({
        visitIds: pendingIds,
        tokens: pendingTokens,
        idempotencyKey,
      });
      const blob = new Blob([payload], { type: 'application/json' });
      const apiEndpoint = `${baseUrl}/public-visit/abandon-pending-payment`;
      if (navigator.sendBeacon) {
        navigator.sendBeacon(apiEndpoint, blob);
      } else {
        fetch(apiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    };

    window.addEventListener('pagehide', handleUnload);
    return () => {
      window.removeEventListener('pagehide', handleUnload);
    };
  }, [step, createdVisits, baseUrl, idempotencyKey]);

  const toggleService = (id: string) => {
    setSelectedServiceIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleNextStepLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLocationId) return setErrorMsg('Please select a location.');
    setErrorMsg('');
    // Drop previously picked services that don't belong to the newly chosen branch
    setSelectedServiceIds((prev) =>
      prev.filter((sid) => {
        const svc = services.find((x) => x.id === sid);
        return svc && (!svc.locationId || svc.locationId === selectedLocationId);
      }),
    );
    setCurrentServiceIndex(0);
    const loc = tenant?.locations?.find((l: AnyFixMe) => l.id === selectedLocationId);
    trackPortalEvent({
      tenantId: tenant?.id,
      locationId: selectedLocationId,
      eventType: 'LOCATION_SELECTED',
    });
    if (loc) {
      const slugPath = `/booking/${loc.slug || slugify(loc.name)}`;
      const fullPath = router.asPath.startsWith('/t/')
        ? `/t/${router.query.subdomain}${slugPath}`
        : slugPath;
      router.push(fullPath, undefined, { shallow: true });
      goToStep(2);
    } else {
      goToStep(2);
    }
  };

  const handleNextStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedServiceIds.length === 0) return setErrorMsg('Please select at least one service.');
    
    setErrorMsg('');
    trackPortalEvent({
      tenantId: tenant?.id,
      locationId: selectedLocationId,
      serviceId: selectedServiceIds[0],
      eventType: 'SERVICE_SELECTED',
      metadata: { count: selectedServiceIds.length },
    });
    setCurrentServiceIndex(0);
    goToStep(3, 0); // Proceed to dynamic flow
  };

  // Fetch providers for current service (and selected date when in appointment mode)
  useEffect(() => {
    if (!currentService?.allowProviderSelection || !currentServiceId || !tenant?.id) return;
    const dateParam =
      currentDetails.joinMode === 'appointment' && currentDetails.selectedDate
        ? `&date=${encodeURIComponent(currentDetails.selectedDate)}`
        : '';
    fetch(`${baseUrl}/staff/available?tenantId=${tenant.id}&serviceId=${currentServiceId}${dateParam}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setAvailableProviders((prev) => ({ ...prev, [currentServiceId]: data })))
      .catch(console.error);
  }, [currentService, currentServiceId, tenant?.id, currentDetails.joinMode, currentDetails.selectedDate, baseUrl]);

  const fetchSlotsForSelection = useCallback(
    async (serviceId: string, dateStr: string, providerId?: string) => {
      if (!serviceId || !dateStr) return [];
      setLoadingSlots((p) => ({ ...p, [serviceId]: true }));
      setSlotsError((p) => ({ ...p, [serviceId]: false }));
      try {
        const providerParam = providerId ? `&providerId=${encodeURIComponent(providerId)}` : '';
        const res = await fetch(
          `${baseUrl}/service/${serviceId}/slots?date=${encodeURIComponent(dateStr)}${providerParam}`,
        );
        if (!res.ok) throw new Error('Slots fetch failed');
        const slots = await res.json();
        const safe = Array.isArray(slots) ? slots : [];
        setAvailableSlots((p) => ({ ...p, [serviceId]: safe }));
        return safe;
      } catch {
        setSlotsError((p) => ({ ...p, [serviceId]: true }));
        setAvailableSlots((p) => ({ ...p, [serviceId]: [] }));
        return [];
      } finally {
        setLoadingSlots((p) => ({ ...p, [serviceId]: false }));
      }
    },
    [baseUrl],
  );

  // Fetch slots when date or provider changes for current service
  useEffect(() => {
    if (!currentService || !currentDetails.selectedDate || currentDetails.joinMode !== 'appointment') return;
    queueMicrotask(() => {
      void fetchSlotsForSelection(currentService.id, currentDetails.selectedDate, currentDetails.providerId);
    });
  }, [
    currentDetails.selectedDate,
    currentDetails.providerId,
    currentService,
    currentDetails.joinMode,
    fetchSlotsForSelection,
  ]);

  // Fetch available dates for a specific month
  const fetchAvailableDates = useCallback(
    async (serviceId: string, date: Date, forceRefresh = false) => {
      const month = date.getMonth() + 1;
      const year = date.getFullYear();
      const cacheKey = `${serviceId}-${month}-${year}`;

      if (!forceRefresh && availableDatesMap[cacheKey]) return;

      setLoadingDates(true);
      setDatesError(false);
      try {
        const res = await fetch(`${baseUrl}/service/${serviceId}/available-dates?month=${month}&year=${year}`);
        if (!res.ok) throw new Error('Failed to fetch available dates');
        const dates = await res.json();
        setAvailableDatesMap((prev) => ({ ...prev, [cacheKey]: Array.isArray(dates) ? dates : [] }));
      } catch (e) {
        console.error('Failed to fetch available dates', e);
        setDatesError(true);
      } finally {
        setLoadingDates(false);
      }
    },
    [availableDatesMap, baseUrl],
  );

  // Initially fetch for current month (+ next month so 14-day strip crosses month boundaries cleanly)
  useEffect(() => {
    if (currentServiceId && currentDetails.joinMode === 'appointment') {
      const today = new Date();
      const initDate = currentDetails.selectedDate
        ? new Date(`${currentDetails.selectedDate}T12:00:00`)
        : today;
      const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      queueMicrotask(() => {
        void fetchAvailableDates(currentServiceId, initDate);
        void fetchAvailableDates(currentServiceId, nextMonth);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentServiceId, currentDetails.joinMode, currentService?.dateSelectionType]);

  // Extract safe array of custom form questions regardless of whether formConfig is array or object
  const extractFormFields = (raw: AnyFixMe): AnyFixMe[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'object' && Array.isArray(raw.customFields)) return raw.customFields;
    return [];
  };

  const formConfig = React.useMemo(() => {
    if (!currentService) return [];
    // 2. Add service-specific or queue-specific custom questions
    const sFields = extractFormFields(currentService.formConfig);
    if (sFields.length > 0) return sFields;
    if (currentQueue) {
      return extractFormFields(currentQueue.formConfig);
    }
    return [];
  }, [currentService, currentQueue]);

  const handleNextStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!currentService?.allowAppointments && !walkInAllowed) {
      return setErrorMsg('This service is currently unavailable for online booking or walk-in queue join.');
    }
    
    if (currentDetails.joinMode === 'appointment' && !currentDetails.selectedSlot) {
      return setErrorMsg('Please select a time slot.');
    }
    
    const activeQueues = currentService?.queues?.filter(q => q.status === 'ACTIVE') || [];
    if (activeQueues.length > 1 && !currentDetails.queueId) {
      return setErrorMsg('Please select a queue.');
    }

    for (const field of formConfig) {
      if (field.required && !currentDetails.responses[field.id]) {
        return setErrorMsg(`Please fill in: ${field.label}`);
      }
    }
    
    // Proceed to next service or Contact Details
    if (currentServiceIndex < selectedServiceIds.length - 1) {
      if (typeof window !== 'undefined') {
        try {
          window.history.pushState({ step: 3, serviceIdx: currentServiceIndex + 1 }, '');
        } catch {}
      }
      setCurrentServiceIndex(idx => idx + 1);
    } else {
      goToStep(3.5); // Show Contact Details
    }
  };

  const handleConfirm = (forceCounterPay?: boolean) => {
    const effectiveCounter = forceCounterPay !== undefined ? forceCounterPay : isPayAtCounter;
    if (forceCounterPay !== undefined) {
      setIsPayAtCounter(forceCounterPay);
    }
    goToStep(5);
    triggerJoinSequence(effectiveCounter);
  };

  const isTriggeringRef = useRef(false);

  const triggerJoinSequence = async (forceCounterPay?: boolean) => {
    if (isTriggeringRef.current) return;
    isTriggeringRef.current = true;
    setLoading(true);
    setErrorMsg('');
    const effectiveCounter = forceCounterPay !== undefined ? forceCounterPay : isPayAtCounter;
    try {
      if ((phone || email.trim()) && customerExp.otp?.requiredOnBooking !== false) {
        // Pass serviceId for the first selected service
        const firstServiceId = selectedServiceIds[0];
        try {
          const res = await fetchApi(`/token/request-otp`, {
            method: 'POST',
            body: JSON.stringify({
              phone: phone || undefined,
              email: email.trim() || undefined,
              serviceId: firstServiceId,
              payAtCounter: effectiveCounter,
              menuTotal: serviceDetails[firstServiceId]?.menuTotal || 0,
              accompanyingGuests,
            }),
          });

          if (res?.bypassOtp) {
            await submitJoin(undefined, effectiveCounter);
            isTriggeringRef.current = false;
            return;
          }

          setOtpChannel(res?.channel === 'email' ? 'email' : 'whatsapp');
          setOtpSent(true);
          setOtpCooldown(30);
          trackPortalEvent({
            tenantId: tenant?.id,
            locationId: selectedLocationId,
            serviceId: selectedServiceIds[0],
            eventType: 'OTP_REQUESTED',
          });
          setLoading(false);
          isTriggeringRef.current = false;
          return;
        } catch (e: AnyFixMe) {
          if (e.status === 404) {
            // Number not registered or service not found, silently bypass OTP
            await submitJoin(undefined, effectiveCounter);
            isTriggeringRef.current = false;
            return;
          }
          throw e;
        }
      }
      await submitJoin(undefined, effectiveCounter);
      isTriggeringRef.current = false;
    } catch (err: AnyFixMe) {
      isTriggeringRef.current = false;
      if (err.message === 'QUEUE_FULL') {
        setErrorMsg(
          'This queue is currently full and at maximum capacity. Please try again later or book an appointment.',
        );
      } else if (err.message && err.message.startsWith('QUEUE_BLOCKED:')) {
        setErrorMsg(
          err.message.split('QUEUE_BLOCKED:')[1] ||
            'This queue is currently blocked.',
        );
      } else {
        setErrorMsg(err.message || 'Something went wrong.');
      }
      setLoading(false);
    }
  };

  useEffect(() => {
    if (step === 5 && !otpSent && !loading) {
      queueMicrotask(() => {
        void triggerJoinSequence();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, otpSent, loading]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  const submitJoin = async (otpCode?: string, counterPay?: boolean) => {
    setLoading(true);
    setErrorMsg('');
    setSlotCollisionOptions([]);
    const effectiveCounterPay = counterPay ?? isPayAtCounter;
    try {
      const bookings = selectedServiceIds.map((sid, idx) => {
        const d = serviceDetails[sid] || {};
        const s = services.find((x) => x.id === sid);
        const svcQueue = d.queueId
          ? s?.queues?.find((q) => q.id === d.queueId) || getQueueForService(sid)
          : getQueueForService(sid);
        const sFields = extractFormFields(s?.formConfig);
        const qFields = extractFormFields(svcQueue?.formConfig);
        const cfg = sFields.length > 0 ? sFields : qFields;
        const rawResponses = d.responses || {};
        const enrichedResponses: Record<string, AnyFixMe> = { ...rawResponses };

        if (Array.isArray(cfg)) {
          cfg.forEach((f: AnyFixMe) => {
            if (f && f.id && rawResponses[f.id] !== undefined) {
              const val = rawResponses[f.id];
              if (f.label) {
                enrichedResponses[f.label] = val;
                const normalized = f.label
                  .toLowerCase()
                  .replace(/[^a-z0-9]/g, '_');
                enrichedResponses[normalized] = val;
                if (
                  normalized.includes('date_of_birth') ||
                  normalized === 'dob' ||
                  normalized.includes('birthday') ||
                  normalized.includes('birth_date')
                ) {
                  enrichedResponses['dob'] = val;
                  enrichedResponses['dateOfBirth'] = val;
                  enrichedResponses['date_of_birth'] = val;
                }
                if (normalized === 'age' || normalized.includes('age')) {
                  enrichedResponses['age'] = val;
                }
              }
            }
          });
        }

        const resolvedResponses =
          idx === 0 && Object.keys(globalResponses).length > 0
            ? { ...globalResponses, ...enrichedResponses }
            : enrichedResponses;

        return {
          serviceId: sid,
          queueId: d.queueId || getQueueForService(sid)?.id || undefined,
          providerId: d.providerId || undefined,
          scheduledFor:
            d.joinMode === 'appointment' && d.selectedSlot
              ? d.selectedSlot
              : undefined,
          formResponses: resolvedResponses,
          accompanyingGuests,
          selectedItems: d.selectedItems || [],
          orderSelections: d.orderSelections || {},
          menuTotal: d.menuTotal || 0,
        };
      });

      const data = await fetchApi(`/public-visit/join-multiple`, {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: name,
          phone: phone || undefined,
          email: email.trim() || undefined,
          otp: otpCode || undefined,
          language: 'en',
          payAtCounter: effectiveCounterPay,
          bookings,
        }),
      });
      if (!data) throw new Error('Failed to complete booking.');

      const requiresPayment =
        Array.isArray(data) &&
        data.some((v: AnyFixMe) => v.currentState === 'PENDING_PAYMENT');

      if (requiresPayment) {
        setCreatedVisits(data);
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('qmova_pending_visits', JSON.stringify(data));
        }
        setStep(4.5);
        setLoading(false);
        return;
      }

      redirectToStatus(data);
    } catch (err: AnyFixMe) {
      const msg = String(err?.message || '');
      const isSlotTaken =
        err?.status === 409 ||
        /slot.*no longer available|slot.*taken|provider is no longer available/i.test(msg);

      if (isSlotTaken) {
        resetIdempotencyKey();
        const apptIdx = selectedServiceIds.findIndex(
          (sid) => serviceDetails[sid]?.joinMode === 'appointment' && serviceDetails[sid]?.selectedDate,
        );
        const targetIdx = apptIdx >= 0 ? apptIdx : 0;
        const targetSid = selectedServiceIds[targetIdx];
        const targetDetails = targetSid ? serviceDetails[targetSid] : undefined;
        if (targetSid && targetDetails?.selectedDate) {
          const refreshed = await fetchSlotsForSelection(
            targetSid,
            targetDetails.selectedDate,
            targetDetails.providerId,
          );
          const openAlts = refreshed
            .filter((slot: AnyFixMe) => (typeof slot === 'string' ? true : slot.available))
            .slice(0, 3)
            .map((slot: AnyFixMe) => ({
              time: typeof slot === 'string' ? slot : slot.time,
              displayTime:
                typeof slot === 'object' && slot.displayTime
                  ? slot.displayTime
                  : new Date(typeof slot === 'string' ? slot : slot.time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
            }));
          setSlotCollisionOptions(openAlts);
        }
        setCurrentServiceIndex(targetIdx);
        setOtpSent(false);
        setOtp('');
        setStep(3);
        setErrorMsg(
          msg || 'That time slot was just booked by someone else. Please pick an open time below.',
        );
        setLoading(false);
        return;
      }

      if (msg === 'QUEUE_FULL') {
        setErrorMsg('This queue is currently full and at maximum capacity. Please try again later or book an appointment.');
      } else if (msg && msg.startsWith('QUEUE_BLOCKED:')) {
        setErrorMsg(msg.split('QUEUE_BLOCKED:')[1] || 'This queue is currently blocked.');
      } else {
        setErrorMsg(msg || 'Failed to complete booking.');
      }
      setLoading(false);
    }
    // Loading stays true on success to wait for router.push
    if (typeof window !== 'undefined') {
      if (tenant?.id) sessionStorage.removeItem(`booking_state_${tenant.id}`);
      sessionStorage.removeItem('bookingState');
    }
  };

  const selectedLocationObj = tenant?.locations?.find((l: AnyFixMe) => l.id === selectedLocationId);
  const bookingProgressSteps = React.useMemo(() => {
    const items = [];
    if (!isDirectLocation && (tenant?.locations?.length || 0) > 1) {
      items.push({ id: 'location', label: 'Branch' });
    }
    items.push({ id: 'service', label: 'Service' });
    items.push({ id: 'details', label: 'Time & Info' });
    items.push({ id: 'contact', label: 'Contact' });
    items.push({ id: 'review', label: 'Confirm' });
    return items;
  }, [isDirectLocation, tenant?.locations?.length]);

  const currentProgressIndex = React.useMemo(() => {
    const mapStep = step === 1 ? 'location' : step === 2 ? 'service' : step === 3 ? 'details' : step === 3.5 ? 'contact' : 'review';
    const idx = bookingProgressSteps.findIndex((s) => s.id === mapStep);
    return idx >= 0 ? idx : bookingProgressSteps.length - 1;
  }, [step, bookingProgressSteps]);

  const lookupStatusUrl = React.useMemo(
    () =>
      buildTenantPortalPath(
        '/booking/status',
        typeof window !== 'undefined' ? window.location.pathname : undefined,
        router.query.subdomain as string,
      ),
    [router.query.subdomain],
  );

  // Shared tax, currency, and gateway viability calculation used identically by Step 4 Review & Step 4.5 Checkout
  const checkoutSummary = React.useMemo(() => {
    const firstSvc = services.find((x) => selectedServiceIds.includes(x.id));
    const bookingCurrency =
      (firstSvc as AnyFixMe)?.priceCurrency || (firstSvc as AnyFixMe)?.currency || tenant?.currency || 'ZAR';
    const totalGuests = 1 + (accompanyingGuests || 0);

    let grossServicesCents = 0;
    let prepaySubtotalCents = 0;
    let menuSubtotalCents = 0;

    selectedServiceIds.forEach((sid) => {
      const s = services.find((x) => x.id === sid);
      const base = s && (s as AnyFixMe).basePrice ? parseFloat(String((s as AnyFixMe).basePrice)) : 0;
      const menuSum = serviceDetails[sid]?.menuTotal || 0;
      const lineTotal = base * totalGuests + menuSum;
      grossServicesCents += lineTotal;
      menuSubtotalCents += menuSum;

      const flow = (s as AnyFixMe)?.serviceFlow;
      const isBookingPay = flow?.isActive
        ? flow.paymentTiming === 'BOOKING'
        : (s as AnyFixMe)?.paymentMode === 'PREPAY';
      if (isBookingPay || menuSum > 0) {
        prepaySubtotalCents += (isBookingPay ? base * totalGuests : 0) + menuSum;
      }
    });

    const upperCurr = bookingCurrency.toUpperCase();
    const defaultTaxRate =
      upperCurr === 'ZAR'
        ? 15
        : upperCurr === 'GB' || upperCurr === 'GBP'
          ? 20
          : upperCurr === 'EUR'
            ? 20
            : upperCurr === 'INR'
              ? 18
              : 0;
    const taxRate =
      tenant?.taxConfig?.defaultTaxRatePercent !== undefined
        ? Number(tenant.taxConfig.defaultTaxRatePercent)
        : defaultTaxRate;
    const isTaxInclusive =
      tenant?.taxConfig?.taxInclusive !== undefined
        ? Boolean(tenant.taxConfig.taxInclusive)
        : upperCurr === 'ZAR';

    const calcBreakdown = (rawCents: number) => {
      if (rawCents <= 0) return { net: 0, tax: 0, total: 0 };
      if (taxRate <= 0) return { net: rawCents, tax: 0, total: rawCents };
      if (isTaxInclusive) {
        const net = Math.round(rawCents / (1 + taxRate / 100));
        return { net, tax: rawCents - net, total: rawCents };
      }
      const tax = Math.round(rawCents * (taxRate / 100));
      return { net: rawCents, tax, total: rawCents + tax };
    };

    const gross = calcBreakdown(grossServicesCents);
    const dueNow = calcBreakdown(prepaySubtotalCents);

    const isTenantGatewayConfigured = Boolean(
      tenant?.paymentAccount?.accountStatus === 'ENABLED' &&
        (tenant?.paymentAccount?.chargesEnabled ||
          tenant?.paymentAccount?.paystackSubaccountCode ||
          tenant?.paymentAccount?.connectedAccountId),
    );
    const minOnlineThreshold = getMinOnlineThreshold(
      bookingCurrency,
      tenant?.paymentAccount?.provider,
    );
    const isOnlineBooking =
      isTenantGatewayConfigured &&
      selectedServiceIds.some((sid) => {
        const s = services.find((x) => x.id === sid);
        const flow = (s as AnyFixMe)?.serviceFlow;
        return flow?.isActive
          ? flow.paymentTiming === 'BOOKING' &&
              (flow.checkinPayMode === 'STRIPE_ONLY' || flow.checkinPayMode === 'BOTH')
          : (s as AnyFixMe)?.paymentMode === 'PREPAY';
      });
    const isOnlineViable = isOnlineBooking && dueNow.total >= minOnlineThreshold;

    const allowsPayAtCounter =
      !isOnlineViable ||
      selectedServiceIds.every((sid) => {
        const s = services.find((x) => x.id === sid);
        const flow = (s as AnyFixMe)?.serviceFlow;
        return flow?.isActive
          ? flow.checkinPayMode !== 'STRIPE_ONLY'
          : (s as AnyFixMe)?.paymentMode !== 'PREPAY';
      }) ||
      selectedServiceIds.some((sid) => {
        const s = services.find((x) => x.id === sid);
        return (s as AnyFixMe)?.allowOfflinePayment !== false;
      });

    const taxLabel =
      upperCurr === 'ZAR'
        ? `VAT (${taxRate}%${isTaxInclusive ? ' Incl.' : ''})`
        : upperCurr === 'INR'
          ? `GST (${taxRate}%${isTaxInclusive ? ' Incl.' : ''})`
          : `Tax / VAT (${taxRate}%${isTaxInclusive ? ' Incl.' : ''})`;

    return {
      currency: bookingCurrency,
      totalGuests,
      menuSubtotalCents,
      taxRate,
      isTaxInclusive,
      taxLabel,
      gross,
      dueNow,
      minOnlineThreshold,
      isOnlineBooking,
      isOnlineViable,
      allowsPayAtCounter,
    };
  }, [services, selectedServiceIds, tenant, accompanyingGuests, serviceDetails]);

  if (tenant?.isPaused) {
    return (
      <CustomerPortalShell tenant={tenant} title={`${tenant?.name || 'Portal'} | Services Paused`} mode="minimal" maxWidth="sm">
        <div className="bg-card border border-border rounded-xl p-8 max-w-sm w-full text-center shadow-sm">
          <div className="w-16 h-16 bg-danger-soft text-danger rounded-full flex items-center justify-center mx-auto mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <h1 className="text-xl font-bold mb-2 text-on-surface">Services Paused</h1>
          <p className="text-on-surface-variant mb-6">The services for {tenant?.name} are currently paused. Please check back later.</p>
          <div className="text-sm text-on-surface-variant">If you are the owner, please renew your subscription in the dashboard.</div>
        </div>
      </CustomerPortalShell>
    );
  }

  if (error || !tenant || regionBlocked) {
    return (
      <CustomerPortalShell tenant={tenant} title="Booking Unavailable" mode="minimal" maxWidth="sm">
        <div className="bg-card border border-border rounded-xl p-8 max-w-sm w-full text-center shadow-sm">
          <h1 className="text-xl font-bold mb-2 text-on-surface">Unavailable</h1>
          <p className="text-on-surface-variant">{regionBlocked ? 'Bookings are not currently available in your region.' : (error || 'This portal is unavailable.')}</p>
        </div>
      </CustomerPortalShell>
    );
  }

  return (
    <CustomerPortalShell
      title={`${tenant.name} | Book an Appointment`}
      description={`Book an appointment or join the queue at ${tenant.name}.`}
      tenant={tenant}
      subtitle={selectedLocationObj?.name}
      onBack={!isFirstStep && step < 5 ? handleBack : undefined}
      lookupHref={lookupStatusUrl}
      maxWidth="md"
      hasStickyFooter={step === 1 || step === 2 || step === 3 || step === 3.5 || step === 4}
    >
      <Head>
        <meta property="og:title" content={`${tenant.name} | Book an Appointment`} />
        <meta property="og:description" content={`Book an appointment or join the waitlist at ${tenant.name}.`} />
        <script 
          type="application/ld+json" 
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "LocalBusiness",
              "name": tenant.name,
              "url": `${
                tenant.customPortalDomainVerified && tenant.customPortalDomain
                  ? `https://${tenant.customPortalDomain}`
                  : process.env.NEXT_PUBLIC_APP_URL
                    ? process.env.NEXT_PUBLIC_APP_URL.replace('://', `://${tenant.subdomain || tenant.id}.`)
                    : `https://${tenant.subdomain || tenant.id}.${process.env.NEXT_PUBLIC_DOMAIN_BASE || 'qmova.com'}`
              }/booking`,
              "telephone": tenant.phone || tenant.customerCareNumber || undefined,
              "description": `Book an appointment or join the waitlist at ${tenant.name}. Services include ${services.map(s => s.name).join(', ')}.`
            })
          }} 
        />
        <style>{`
          .PhoneInputInput { background: transparent; border: none; outline: none; width: 100%; color: inherit; }
          .PhoneInput { padding: 0.75rem 1rem; border-radius: 0.75rem; border: 1px solid var(--border); background: var(--card); min-height: 48px; transition: border-color 0.2s, box-shadow 0.2s; }
          .PhoneInput:focus-within { border-color: var(--brand, ${primaryColor}); box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand, ${primaryColor}) 22%, transparent); }
          .PhoneInputCountrySelect { background: transparent; color: inherit; }
          .PhoneInputCountrySelect option { color: #000; background: #fff; }
          .dark .PhoneInputCountrySelect option { color: #fff; background: #18181b; }

          /* ── Calendar Full-Width Fix ── */
          .custom-calendar-container { width: 100% !important; }
          .custom-calendar-container .react-datepicker { width: 100% !important; border: none !important; background: transparent !important; font-family: inherit !important; }
          .custom-calendar-container .react-datepicker__month-container { width: 100% !important; float: none !important; }
          .custom-calendar-container .react-datepicker__header { background: transparent !important; border-bottom: 1px solid var(--border) !important; padding: 12px 0 8px !important; text-align: center; }
          .custom-calendar-container .react-datepicker__current-month { font-size: 0.95rem !important; font-weight: 700 !important; color: inherit !important; margin-bottom: 6px; }
          .custom-calendar-container .react-datepicker__day-names { display: flex !important; justify-content: space-around !important; width: 100% !important; margin: 0 !important; padding: 0 4px !important; }
          .custom-calendar-container .react-datepicker__day-name { flex: 1 !important; text-align: center !important; font-size: 0.7rem !important; font-weight: 600 !important; text-transform: uppercase !important; color: var(--on-surface-variant) !important; }
          .custom-calendar-container .react-datepicker__month { display: flex !important; flex-direction: column !important; gap: 2px !important; padding: 4px !important; }
          .custom-calendar-container .react-datepicker__week { display: flex !important; justify-content: space-around !important; width: 100% !important; }
          .custom-calendar-container .react-datepicker__day { flex: 1 !important; display: flex !important; align-items: center !important; justify-content: center !important; height: 36px !important; margin: 1px !important; border-radius: 8px !important; font-size: 0.85rem !important; font-weight: 500 !important; color: inherit !important; transition: background-color 0.15s !important; }
          .custom-calendar-container .react-datepicker__day:hover { background-color: var(--surface-container) !important; }
          .custom-calendar-container .react-datepicker__day--selected { background-color: var(--brand, ${primaryColor}) !important; color: var(--brand-fg, #ffffff) !important; font-weight: 700 !important; }
          .custom-calendar-container .react-datepicker__day--keyboard-selected { background-color: color-mix(in srgb, var(--brand, ${primaryColor}) 20%, transparent) !important; }
          .custom-calendar-container .react-datepicker__day--disabled { color: #9ca3af !important; opacity: 0.45 !important; cursor: not-allowed !important; }
          .custom-calendar-container .react-datepicker__day--outside-month { opacity: 0.3 !important; pointer-events: none !important; }
          .custom-calendar-container .react-datepicker__navigation { top: 12px !important; }
          .custom-calendar-container .react-datepicker__navigation-icon::before { border-color: var(--on-surface-variant) !important; }
          .custom-calendar-container .react-datepicker__navigation--previous { left: 8px !important; }
          .custom-calendar-container .react-datepicker__navigation--next { right: 8px !important; }
        `}</style>
      </Head>

      <div className="w-full flex-1 flex flex-col">
        {step < 4.5 && (
          <StepProgressBar
            steps={bookingProgressSteps}
            currentStepIndex={currentProgressIndex}
            onStepClick={(idx) => {
              const target = bookingProgressSteps[idx]?.id;
              if (target === 'location') goToStep(1);
              else if (target === 'service') goToStep(2);
              else if (target === 'details') goToStep(3);
              else if (target === 'contact') goToStep(3.5);
            }}
          />
        )}

        <BookingErrorBoundary
          tenant={tenant}
          selectedLocationId={selectedLocationId}
          primaryColor={primaryColor}
          onRetry={() => {
            setErrorMsg('');
            setLoading(false);
          }}
          onPayAtCounter={() => {
            setIsPayAtCounter(true);
            setErrorMsg('');
            setLoading(false);
            if (step < 3.5) {
              goToStep(3.5);
            } else if (step === 3.5 || step === 4 || step === 4.5) {
              goToStep(5);
            }
          }}
          onReset={() => {
            setErrorMsg('');
            setLoading(false);
            goToStep(selectedLocationId ? 2 : 1);
          }}
        >
        <AnimatePresence mode="wait" initial={false}>
          
          {/* STEP 1: Location Selection */}
          {step === 1 && (
            <LocationStep 
              tenant={tenant}
              selectedLocationId={selectedLocationId}
              setSelectedLocationId={setSelectedLocationId}
              onNext={handleNextStepLocation}
              errorMsg={errorMsg}
              primaryColor={primaryColor}
              customerExperience={customerExp}
            />
          )}

          {/* STEP 2: Service Selection */}
          {step === 2 && (
            <ServiceStep 
              services={services}
              tenant={tenant}
              selectedLocationId={selectedLocationId}
              selectedLocationName={selectedLocationObj?.name}
              selectedServiceIds={selectedServiceIds}
              toggleService={toggleService}
              onNext={handleNextStep1}
              errorMsg={errorMsg}
              primaryColor={primaryColor}
              onViewTickets={() => {
                router.push(
                  {
                    pathname: '/_tenant/[subdomain]/booking/status',
                    query: { subdomain: router.query.subdomain as string },
                  },
                  lookupStatusUrl
                );
              }}
            />
          )}

          {/* STEP 3: Service-specific Details Loop */}
          {step === 3 && currentService ? (
            <SlotAndDetailsStep
              service={currentService}
              serviceIndex={currentServiceIndex}
              totalServices={selectedServiceIds.length}
              tenantCurrency={tenant?.currency}
              branchTimezone={selectedLocationObj?.timezone}
              details={currentDetails}
              onUpdateDetails={updateCurrentDetails}
              providers={availableProviders[currentServiceId] || []}
              availableDatesMap={availableDatesMap}
              loadingDates={loadingDates}
              datesError={datesError}
              onFetchDatesForMonth={(sid, d) => fetchAvailableDates(sid, d)}
              onRetryDates={() => fetchAvailableDates(currentServiceId, new Date(), true)}
              slots={availableSlots[currentServiceId] || []}
              loadingSlots={Boolean(loadingSlots[currentServiceId])}
              slotsError={Boolean(slotsError[currentServiceId])}
              onRetrySlots={() =>
                fetchSlotsForSelection(
                  currentService.id,
                  currentDetails.selectedDate,
                  currentDetails.providerId,
                )
              }
              slotCollisionOptions={slotCollisionOptions}
              onSelectCollisionSlot={(iso) => {
                updateCurrentDetails({ selectedSlot: iso });
                setSlotCollisionOptions([]);
                setErrorMsg('');
              }}
              walkInAllowed={walkInAllowed}
              formConfig={formConfig}
              errorMsg={errorMsg}
              onSubmit={handleNextStep2}
              onBack={handleBack}
            />
          ) : step === 3 ? (
            <div className="flex-1 flex items-center justify-center py-12">
              <div
                className="w-8 h-8 border-4 border-border border-t-current rounded-full motion-safe:animate-spin"
                style={{ color: 'var(--brand, var(--primary))' }}
              />
            </div>
          ) : null}

          {/* STEP 3.5: Contact Details */}
          {step === 3.5 && (
            <ContactStep
              name={name}
              setName={setName}
              phone={phone}
              setPhone={setPhone}
              email={email}
              setEmail={setEmail}
              accompanyingGuests={accompanyingGuests}
              setAccompanyingGuests={setAccompanyingGuests}
              showGuestCount={tenant?.industry === 'school_event_catering' || (tenant?.uiFlags?.showGuestCount)}
              defaultCountry={defaultCountry}
              errorMsg={errorMsg}
              primaryColor={primaryColor}
              globalFields={customerExp.globalIntakeForm || []}
              globalResponses={globalResponses}
              onGlobalResponseChange={(fid, val) =>
                setGlobalResponses((prev) => ({ ...prev, [fid]: val }))
              }
              onNext={(e) => {
                e.preventDefault();
                if (!name.trim()) {
                  setErrorMsg('Please enter your full name.');
                  return;
                }
                if (!phone?.trim() && !email?.trim()) {
                  setErrorMsg('Please provide a WhatsApp number or email address so we can send your ticket.');
                  return;
                }
                if (email.trim() && (!email.includes('@') || !email.includes('.'))) {
                  setErrorMsg('Please enter a valid email address.');
                  return;
                }
                for (const gf of customerExp.globalIntakeForm || []) {
                  const k = (gf.id || gf.label || '').toLowerCase();
                  if (k === 'name' || k === 'full_name' || k === 'phone' || k === 'mobile' || k === 'email') continue;
                  if (gf.required && !globalResponses[gf.id]) {
                    setErrorMsg(`Please fill in: ${gf.label}`);
                    return;
                  }
                }
                setErrorMsg('');
                goToStep(4);
              }}
              onBack={handleBack}
            />
          )}

          {/* STEP 4: Confirmation & Review */}
          {step === 4 && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
              className="space-y-5 flex-1 w-full max-w-lg mx-auto"
            >
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
                  Review your booking
                </h1>
                <p className="text-sm sm:text-base text-on-surface-variant">
                  Double-check your details before confirming your spot.
                </p>
              </div>

              <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-border/70">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Name</p>
                    <p className="font-bold text-base text-on-surface mt-0.5">{name}</p>
                  </div>
                  {phone && (
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Phone / WhatsApp</p>
                      <p className="font-bold text-base font-mono text-on-surface mt-0.5">{phone}</p>
                    </div>
                  )}
                  {email && (
                    <div className="sm:col-span-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Email</p>
                      <p className="font-semibold text-sm text-on-surface mt-0.5 truncate">{email}</p>
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-2.5">
                    Selected Services
                  </p>
                  <div className="space-y-2.5">
                    {selectedServiceIds.map((sid) => {
                      const s = services.find((x) => x.id === sid);
                      const details = serviceDetails[sid];
                      const sCurrency = (s as AnyFixMe)?.priceCurrency || (s as AnyFixMe)?.currency || checkoutSummary.currency;
                      const baseCents = Number((s as AnyFixMe)?.basePrice || 0);

                      return (
                        <div key={sid} className="bg-surface-container-low rounded-xl p-3 border border-border">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-on-surface truncate">{s?.name}</p>
                            <span className="shrink-0 font-mono font-bold text-sm text-on-surface tabular-nums">
                              {baseCents > 0 ? formatMinorCurrency(baseCents, sCurrency) : 'Free'}
                            </span>
                          </div>
                          {details?.joinMode === 'appointment' && details.selectedSlot ? (
                            <p
                              className="text-xs sm:text-sm font-semibold mt-1"
                              style={{ color: 'var(--brand-ink)' }}
                            >
                              Appointment:{' '}
                              {new Date(details.selectedSlot).toLocaleString([], {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                                timeZone: selectedLocationObj?.timezone || undefined,
                              })}
                            </p>
                          ) : (
                            <p className="text-xs sm:text-sm font-semibold text-warning mt-1">
                              Walk-In (Join Live Queue Now)
                            </p>
                          )}
                          {details?.selectedItems && details.selectedItems.length > 0 && (
                            <div className="mt-2.5 pt-2 border-t border-border/60 space-y-1">
                              <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                                Add-ons &amp; Items
                              </p>
                              {details.selectedItems.map((item: AnyFixMe) => (
                                <div
                                  key={item.id || item.itemId || item.name}
                                  className="flex items-center justify-between text-xs text-on-surface-variant"
                                >
                                  <span className="truncate pr-2">
                                    <span className="font-semibold text-on-surface">{item.qty}x</span> {item.name}
                                  </span>
                                  <span className="font-mono font-semibold text-on-surface shrink-0 tabular-nums">
                                    {formatMinorCurrency(
                                      item.lineTotal || (item.unitPrice || 0) * (item.qty || 1),
                                      sCurrency,
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {checkoutSummary.gross.total > 0 && (
                  <div className="bg-surface-container-low rounded-xl p-4 border border-border space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-border/70">
                      <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                        Payment Summary
                      </span>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-success-soft text-success">
                        {checkoutSummary.isOnlineViable ? 'Pay Online (Card / EFT)' : 'Pay at Counter'}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between text-on-surface-variant">
                        <span>Base Subtotal {checkoutSummary.isTaxInclusive ? '(Excl. Tax)' : ''}</span>
                        <span className="font-medium text-on-surface font-mono tabular-nums">
                          {formatMinorCurrency(checkoutSummary.gross.net, checkoutSummary.currency)}
                        </span>
                      </div>

                      {checkoutSummary.menuSubtotalCents > 0 && (
                        <div className="flex justify-between text-on-surface-variant">
                          <span>Items Subtotal</span>
                          <span className="font-medium text-on-surface font-mono tabular-nums">
                            {formatMinorCurrency(checkoutSummary.menuSubtotalCents, checkoutSummary.currency)}
                          </span>
                        </div>
                      )}

                      {accompanyingGuests > 0 && (
                        <div className="flex justify-between text-on-surface-variant text-[11px]">
                          <span>Party Size</span>
                          <span>
                            1 customer + {accompanyingGuests} guest{accompanyingGuests > 1 ? 's' : ''}
                          </span>
                        </div>
                      )}

                      {checkoutSummary.taxRate > 0 && (
                        <div className="flex justify-between text-on-surface-variant">
                          <span>{checkoutSummary.taxLabel}</span>
                          <span className="font-medium text-on-surface font-mono tabular-nums">
                            {formatMinorCurrency(checkoutSummary.gross.tax, checkoutSummary.currency)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-border flex justify-between items-baseline">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-on-surface">
                          Total Amount
                        </p>
                        <p className="text-[11px] text-on-surface-variant">
                          {checkoutSummary.isTaxInclusive ? 'Taxes included' : 'Total payable'}
                        </p>
                      </div>
                      <p className="text-2xl font-black text-on-surface font-mono tabular-nums">
                        {formatMinorCurrency(checkoutSummary.gross.total, checkoutSummary.currency)}
                      </p>
                    </div>

                    {checkoutSummary.isOnlineBooking && !checkoutSummary.isOnlineViable && (
                      <p className="text-xs text-warning bg-warning-soft p-2.5 rounded-xl border border-warning/25">
                        Amount is below the online card minimum (
                        {formatMinorCurrency(checkoutSummary.minOnlineThreshold, checkoutSummary.currency)}). You
                        can confirm now and pay at the counter upon arrival.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 bg-danger-soft border border-danger/25 rounded-xl text-danger text-xs font-medium flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <PortalStickyFooter>
                <div className="flex w-full gap-3">
                  <button
                    type="button"
                    onClick={handleBack}
                    disabled={loading}
                    className="min-h-12 px-5 rounded-xl font-bold text-on-surface bg-surface-container hover:bg-surface-container-high transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Back
                  </button>

                  {checkoutSummary.isOnlineViable && checkoutSummary.dueNow.total > 0 ? (
                    <div className="flex-1 flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => {
                          setIsPayAtCounter(false);
                          handleConfirm(false);
                        }}
                        className="w-full min-h-12 rounded-xl font-bold shadow-xs transition-opacity hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                        style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                      >
                        {loading ? (
                          <>
                            <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
                            <span>Processing...</span>
                          </>
                        ) : (
                          <>
                            <CreditCard className="w-4 h-4" aria-hidden="true" />
                            <span>
                              Pay Online &bull;{' '}
                              {formatMinorCurrency(checkoutSummary.dueNow.total, checkoutSummary.currency)}
                            </span>
                          </>
                        )}
                      </button>
                      {checkoutSummary.allowsPayAtCounter && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setIsPayAtCounter(true);
                            resetIdempotencyKey();
                            handleConfirm(true);
                          }}
                          className="w-full min-h-11 rounded-xl font-semibold text-xs sm:text-sm text-on-surface-variant hover:text-on-surface bg-card hover:bg-surface-container transition-colors flex items-center justify-center gap-1.5 border border-dashed border-border disabled:opacity-50 cursor-pointer"
                        >
                          Pay in Person at Counter Instead
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setIsPayAtCounter(true);
                        resetIdempotencyKey();
                        handleConfirm(true);
                      }}
                      className="flex-1 min-h-12 rounded-xl font-bold shadow-xs transition-opacity hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                      style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
                          <span>Confirming...</span>
                        </>
                      ) : (
                        'Confirm Booking'
                      )}
                    </button>
                  )}
                </div>
              </PortalStickyFooter>
            </motion.div>
          )}

          {/* STEP 4.5: Payment */}
          {step === 4.5 && (
            <motion.div
              key="step4_5"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
              className="flex-1 w-full space-y-6"
            >
              <PaymentStep
                tenantId={tenant?.id}
                primaryColor={primaryColor}
                amount={checkoutSummary.dueNow.total}
                currency={checkoutSummary.currency}
                stripeAccountId={tenant?.paymentAccount?.connectedAccountId}
                visitId={createdVisits.find((v) => v.currentState === 'PENDING_PAYMENT')?.id}
                visitAccessToken={
                  createdVisits.find((v) => v.currentState === 'PENDING_PAYMENT')?.accessToken
                }
                isDark={resolvedTheme === 'dark'}
                customerName={name || undefined}
                customerPhone={phone || undefined}
                customerEmail={(() => {
                  if (email && email.includes('@') && email.includes('.')) {
                    return email.trim();
                  }
                  for (const sid of selectedServiceIds) {
                    const responses = serviceDetails[sid]?.responses || {};
                    for (const key of Object.keys(responses)) {
                      const val = responses[key];
                      if (typeof val === 'string' && val.includes('@') && val.includes('.')) {
                        return val.trim();
                      }
                    }
                  }
                  return undefined;
                })()}
                onRedirectStart={() => {
                  isRedirectingToGatewayRef.current = true;
                }}
                onSuccess={() => {
                  isNavigatingToStatusRef.current = true;
                  redirectToStatus(createdVisits);
                }}
                onBack={async () => {
                  try {
                    const pendingVisits = createdVisits.filter(
                      (v: AnyFixMe) => v.currentState === 'PENDING_PAYMENT',
                    );
                    const pendingIds = pendingVisits.map((v: AnyFixMe) => v.id);
                    const pendingTokens = pendingVisits
                      .map((v: AnyFixMe) => v.accessToken)
                      .filter(Boolean);
                    if (pendingIds.length > 0 && pendingTokens.length > 0) {
                      await fetchApi('/public-visit/abandon-pending-payment', {
                        method: 'POST',
                        body: JSON.stringify({
                          visitIds: pendingIds,
                          tokens: pendingTokens,
                          idempotencyKey,
                        }),
                      });
                    }
                  } catch (err) {
                    console.warn('Failed to abandon provisional visit on back:', err);
                  }
                  resetIdempotencyKey();
                  setCreatedVisits([]);
                  setStep(4);
                }}
                onSkip={async () => {
                  isNavigatingToStatusRef.current = true;
                  let visitsForStatus = createdVisits;
                  try {
                    const pendingIds = createdVisits.map((v: AnyFixMe) => v.id).filter(Boolean);
                    const pendingTokens = createdVisits
                      .map((v: AnyFixMe) => v.accessToken)
                      .filter(Boolean);
                    if (pendingIds.length > 0 && pendingTokens.length > 0) {
                      const res = await fetchApi('/public-visit/confirm-counter-payment', {
                        method: 'POST',
                        body: JSON.stringify({
                          visitIds: pendingIds,
                          tokens: pendingTokens,
                          idempotencyKey,
                        }),
                      });
                      if (res?.visits && Array.isArray(res.visits) && res.visits.length > 0) {
                        visitsForStatus = res.visits;
                      }
                    }
                  } catch (err) {
                    console.warn('Failed to confirm counter payment on skip', err);
                  }
                  setCreatedVisits(visitsForStatus);
                  redirectToStatus(visitsForStatus);
                }}
              />
            </motion.div>
          )}

          {/* STEP 5: OTP / Processing */}
          {step === 5 && (
            loading && !otpSent ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 gap-3">
                <div
                  className="size-11 border-4 border-border border-t-current rounded-full motion-safe:animate-spin"
                  style={{ color: 'var(--brand)' }}
                />
                <p className="text-on-surface-variant font-medium text-sm">
                  Confirming your booking...
                </p>
              </div>
            ) : otpSent ? (
              <OtpVerifyForm
                otp={otp}
                setOtp={setOtp}
                channel={otpChannel}
                maskedTarget={maskContactForOtp(
                  otpChannel === 'email' ? email : phone,
                  otpChannel,
                )}
                loading={loading}
                cooldownSeconds={otpCooldown}
                errorMsg={errorMsg}
                title={otpChannel === 'email' ? 'Check your email' : 'Check your WhatsApp'}
                submitLabel="Verify & Complete Booking"
                active={step === 5 && otpSent}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (otp.length === 6 && !loading) submitJoin(otp);
                }}
                onResend={() => {
                  setOtp('');
                  setOtpSent(false);
                  triggerJoinSequence();
                }}
                onBack={() => {
                  setStep(4);
                  setErrorMsg('');
                  setLoading(false);
                  setOtpSent(false);
                  setOtp('');
                }}
              />
            ) : (
              <div className="w-full max-w-md mx-auto space-y-4 rounded-2xl border border-border bg-card p-6 shadow-xs text-center">
                <h1 className="text-xl font-bold text-on-surface">Unable to complete request</h1>
                {errorMsg && (
                  <div
                    role="alert"
                    className="bg-danger-soft p-3.5 rounded-xl border border-danger/25 text-xs font-medium text-danger"
                  >
                    {errorMsg}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setStep(4);
                    setErrorMsg('');
                    setLoading(false);
                    setOtpSent(false);
                  }}
                  className="w-full min-h-11 rounded-xl font-semibold text-sm bg-surface-container hover:bg-surface-container-high text-on-surface transition-colors cursor-pointer"
                >
                  Back to Review
                </button>
              </div>
            )
          )}
        </AnimatePresence>
        </BookingErrorBoundary>
      </div>
    </CustomerPortalShell>
  );
}
