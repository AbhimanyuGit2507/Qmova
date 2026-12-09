import React, { useState, useEffect, useCallback, useRef } from 'react';
import Head from 'next/head';
import { GetServerSideProps } from 'next';
import { useRouter } from 'next/router';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import 'react-phone-number-input/style.css';
import { useTheme } from '../../../../components/ThemeProvider';
import { Calendar, CreditCard, Utensils, Plus, Minus, Loader2, AlertCircle, X } from 'lucide-react';
import dynamic from 'next/dynamic';
const QRCode = dynamic(() => import('react-qr-code'), { ssr: false });
import { fetchApi, getBackendUrl } from '../../../../lib/api';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { normalizeCustomerExperience } from '@yq/shared';
import { LocationStep } from '../../../../components/booking/LocationStep';
import { ServiceStep } from '../../../../components/booking/ServiceStep';
import { ContactStep, CUSTOMER_PROFILE_STORAGE_KEY } from '../../../../components/booking/ContactStep';
import { PaymentStep } from '../../../../components/booking/PaymentStep';
import { BookingErrorBoundary } from '../../../../components/booking/BookingErrorBoundary';
import {
  CustomerPortalShell,
  PortalStickyFooter,
  StepProgressBar,
} from '../../../../components/customer/CustomerPortalShell';
import { trackPortalEvent } from '../../../../lib/portal-telemetry';
import { slugify } from '../../../../lib/utils';
import { detectCountryCode, getInitialCountryIso } from '../../../../lib/country-codes';

const getMinStripeCents = (curr: string): number => {
  const c = (curr || 'USD').toUpperCase();
  if (c === 'ZAR') return 800; // R 8.00 minimum for Stripe card processing
  if (['USD', 'EUR', 'CAD', 'AUD', 'SGD', 'NZD'].includes(c)) return 50; // 0.50
  if (c === 'GBP') return 30; // £0.30
  if (c === 'JPY') return 50; // ¥50
  return 50;
};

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
      (s: any) => !s.isArchived && s.name !== 'Archived Services' && !s.name?.toLowerCase()?.includes('archived services')
    );
    const queues: Queue[] = queuesRes.ok ? await queuesRes.json() : [];

    const ipCountry = context.req.headers['x-vercel-ip-country'] as string || null;

    return { props: { tenant, services, queues, ipCountry } };
  } catch (e) {
    return { props: { tenant: null, services: [], queues: [], error: 'Unable to load tenant information.', ipCountry: null } };
  }
};

export default function TenantBooking({ tenant, services, queues, error, ipCountry }: TenantPortalProps) {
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
  const [completedPaymentId, setCompletedPaymentId] = useState<string | null>(null);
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

  const [createdVisits, setCreatedVisits] = useState<any[]>([]);
  const [isPayAtCounter, setIsPayAtCounter] = useState(false);
  
  const redirectToStatus = (visitsData: any[]) => {
    const accessTokens = Array.isArray(visitsData) ? visitsData.map((d: AnyFixMe) => d.accessToken).filter(Boolean) : [];
    
    let tokenStr = accessTokens.join(',');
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
        tokenStr = updatedTokens.join(',');
      } catch (e) {
        console.error('Failed to save tokens to local storage', e);
      }
    }

    trackPortalEvent({
      tenantId: tenant?.id,
      locationId: selectedLocationId,
      serviceId: selectedServiceIds[0],
      eventType: 'BOOKING_COMPLETED',
      metadata: { visitCount: visitsData?.length || 0 },
    });

    const queryStr = `?tokens=${tokenStr}`;

    let targetUrl = `/booking/status${queryStr}`;
    if (window.location.pathname.startsWith('/t/')) {
      const parts = window.location.pathname.split('/');
      if (parts.length >= 3) {
        targetUrl = `/t/${parts[2]}/booking/status${queryStr}`;
      }
    }
    router.push(
      {
        pathname: '/_tenant/[subdomain]/booking/status',
        query: { subdomain: router.query.subdomain as string, tokens: tokenStr },
      },
      targetUrl
    );
  };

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
  const [enlargedQrTokenId, setEnlargedQrTokenId] = useState<string | null>(null);
  const [availableProviders, setAvailableProviders] = useState<Record<string, AnyFixMe[]>>({});
  const [selectedMenuCategory, setSelectedMenuCategory] = useState<string>('ALL');
  const [serviceDetails, setServiceDetails] = useState<Record<string, {
    joinMode: 'immediate' | 'appointment',
    selectedDate: string,
    selectedSlot: string,
    providerId?: string,
    queueId?: string,
    responses: Record<string, AnyFixMe>,
    orderSelections?: Record<string, number>,
    selectedItems?: Array<any>,
    menuTotal?: number,
  }>>({});
  
  const [availableSlots, setAvailableSlots] = useState<Record<string, string[]>>({});
  const [loadingSlots, setLoadingSlots] = useState<Record<string, boolean>>({});
  const [availableDatesMap, setAvailableDatesMap] = useState<Record<string, string[]>>({});
  const [loadingDates, setLoadingDates] = useState(false);

  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpChannel, setOtpChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  
  const [tokens, setTokens] = useState<AnyFixMe[]>([]);
  const [statusDataMap, setStatusDataMap] = useState<Record<string, AnyFixMe>>({});

  // Unified session persistence - Save
  useEffect(() => {
    if (isRestored && typeof window !== 'undefined' && step < 5 && tenant?.id) {
      try {
        sessionStorage.setItem(`booking_state_${tenant.id}`, JSON.stringify({
          step,
          selectedLocationId,
          name,
          phone,
          accompanyingGuests,
          selectedServiceIds,
          currentServiceIndex,
          serviceDetails,
        }));
      } catch (e) {
        console.error('Failed to save booking state', e);
      }
    }
  }, [isRestored, step, selectedLocationId, name, phone, accompanyingGuests, selectedServiceIds, currentServiceIndex, serviceDetails, tenant?.id]);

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
  }, [router.isReady, router.query]);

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
  }, [router.isReady, router.query]);

  // Auto-select location/service/queue based on URL query params & Session Restore
  useEffect(() => {
    if (!tenant || !router.isReady || hasAutoSelected) return;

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
        if (s.accompanyingGuests !== undefined) setAccompanyingGuests(s.accompanyingGuests);
        if (s.selectedServiceIds) setSelectedServiceIds(s.selectedServiceIds);
        if (s.currentServiceIndex !== undefined) setCurrentServiceIndex(s.currentServiceIndex);
        if (s.serviceDetails) setServiceDetails(s.serviceDetails);
        restored = true;
      }
    } catch (e) {
      console.error('Failed to restore booking state', e);
    }
    setIsRestored(true);

    const { locationId, location, serviceId, service, queueId } = router.query;
    const locQuery = typeof locationId === 'string' ? locationId : typeof location === 'string' ? location : undefined;
    const svcQuery = typeof serviceId === 'string' ? serviceId : typeof service === 'string' ? service : undefined;
    const queueQuery = typeof queueId === 'string' ? queueId : undefined;

    trackPortalEvent({
      tenantId: tenant.id,
      eventType: 'PORTAL_VIEW',
      source: urlServiceSlug ? 'service_link' : urlSlug ? 'branch_link' : queueQuery ? 'queue_link' : 'booking_portal',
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
        !matchedService.allowAppointments || canWalkIn ? 'immediate' : 'appointment';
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
  }, [tenant, router.query, router.isReady, hasAutoSelected, urlSlug, urlServiceSlug]);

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
      setStep(2);
    }
  }, [step, selectedServiceIds.length, currentService]);

  // Safety guard against any invalid/corrupted step value
  useEffect(() => {
    const validSteps = [1, 2, 3, 3.5, 4, 4.5, 5];
    if (!validSteps.includes(step)) {
      setStep(isDirectLocation ? 2 : 1);
    }
  }, [step, isDirectLocation]);



  const isBrandingEnabled = tenant?.planFeatures?.customBranding !== false && tenant?.branding?.enabled !== false;
  const primaryColor = isBrandingEnabled ? (tenant?.branding?.primaryColor || '#4f46e5') : '#4f46e5';
  const logoUrl = isBrandingEnabled ? tenant?.branding?.logoUrl : null;
  const baseUrl = getBackendUrl();

  // Instantly signal abandoned checkout on tab close or page navigation
  useEffect(() => {
    if (step !== 4.5) return;
    const pendingIds = createdVisits
      .filter((v: any) => v.currentState === 'PENDING_PAYMENT')
      .map((v: any) => v.id);

    if (pendingIds.length === 0) return;

    const handleUnload = () => {
      // If customer confirmed counter payment or completed online payment, DO NOT cancel visit!
      if (isNavigatingToStatusRef.current) return;
      const payload = JSON.stringify({ visitIds: pendingIds, idempotencyKey });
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

  // Helper for contact details
  const [isRefreshingLocation, setIsRefreshingLocation] = useState(false);

  // Realtime updates for multiple tokens
  useEffect(() => {
    if (tokens.length === 0) return;
    const socket = io(baseUrl);
    
    const refreshStatus = () => {
      tokens.forEach(t => {
        if (!t.accessToken) return;
        fetchApi(`/public-visit/${t.accessToken}`)
          .then(d => {
            if (d) {
              setStatusDataMap(prev => ({ ...prev, [t.id]: d }));
            }
          })
          .catch(() => {});
      });
    };
    
    refreshStatus();
    socket.on('queue_status_changed', refreshStatus);
    socket.on('token_serving', refreshStatus);
    socket.on('token_completed', refreshStatus);
    socket.on('token_missed', refreshStatus);
    return () => { socket.disconnect(); };
  }, [tokens.length, baseUrl]);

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

  // Fetch slots when date changes for current service
  useEffect(() => {
    if (!currentService || !currentDetails.selectedDate || currentDetails.joinMode !== 'appointment') return;
    setLoadingSlots(p => ({ ...p, [currentServiceId]: true }));
    fetch(`${baseUrl}/service/${currentService.id}/slots?date=${currentDetails.selectedDate}`)
      .then(r => r.ok ? r.json() : [])
      .then(slots => setAvailableSlots(p => ({ ...p, [currentServiceId]: slots })))
      .catch(() => setAvailableSlots(p => ({ ...p, [currentServiceId]: [] })))
      .finally(() => setLoadingSlots(p => ({ ...p, [currentServiceId]: false })));
  }, [currentDetails.selectedDate, currentService, currentDetails.joinMode, currentServiceId, baseUrl]);

  // Fetch available dates for a specific month
  const fetchAvailableDates = async (serviceId: string, date: Date) => {
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    const cacheKey = `${serviceId}-${month}-${year}`;
    
    if (availableDatesMap[cacheKey]) return; // Already fetched

    setLoadingDates(true);
    try {
      const res = await fetch(`${baseUrl}/service/${serviceId}/available-dates?month=${month}&year=${year}`);
      if (res.ok) {
        const dates = await res.json();
        setAvailableDatesMap(prev => ({ ...prev, [cacheKey]: dates }));
      }
    } catch (e) {
      console.error('Failed to fetch available dates', e);
    } finally {
      setLoadingDates(false);
    }
  };

  // Initially fetch for current month when switching to a service in appointment mode
  useEffect(() => {
    if (currentServiceId && currentDetails.joinMode === 'appointment') {
      if (currentService?.dateSelectionType === 'slider') {
        const today = new Date();
        fetchAvailableDates(currentServiceId, today);
        const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
        fetchAvailableDates(currentServiceId, nextMonth);
      } else {
        const initDate = currentDetails.selectedDate ? new Date(`${currentDetails.selectedDate}T12:00:00`) : new Date();
        fetchAvailableDates(currentServiceId, initDate);
      }
    }
  }, [currentServiceId, currentDetails.joinMode, currentService?.dateSelectionType]);

  const sliderDates = React.useMemo(() => {
    if (!currentService || currentService.dateSelectionType !== 'slider') return [];
    const maxDays = currentService.maxDaysInAdvance || 30;
    const dates = [];
    const today = new Date();
    for (let i = 0; i < maxDays; i++) {
      const d = new Date();
      d.setDate(today.getDate() + i);
      dates.push(d);
    }
    return dates;
  }, [currentService]);

  // Extract safe array of custom form questions regardless of whether formConfig is array or object
  const extractFormFields = (raw: any): any[] => {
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
        } catch (e: any) {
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
      triggerJoinSequence();
    }
  }, [step, otpSent, loading]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  useEffect(() => {
    if (step !== 5 || !otpSent || typeof window === 'undefined' || !('OTPCredential' in window)) return;
    const ac = new AbortController();
    (navigator.credentials as AnyFixMe)
      .get({ otp: { transport: ['sms'] }, signal: ac.signal })
      .then((cred: AnyFixMe) => {
        if (cred?.code) {
          const clean = String(cred.code).replace(/\D/g, '').slice(0, 6);
          setOtp(clean);
          if (clean.length === 6) submitJoin(clean);
        }
      })
      .catch(() => {});
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, otpSent]);

  const submitJoin = async (otpCode?: string, counterPay?: boolean) => {
    setLoading(true);
    setErrorMsg('');
    const effectiveCounterPay = counterPay ?? isPayAtCounter;
    try {
      const bookings = selectedServiceIds.map((sid, idx) => {
        const d = serviceDetails[sid] || {};
        const s = services.find((x) => x.id === sid);
        const sFields = extractFormFields(s?.formConfig);
        const qFields = extractFormFields(currentQueue?.formConfig);
        const cfg = sFields.length > 0 ? sFields : qFields;
        const rawResponses = d.responses || {};
        const enrichedResponses: Record<string, any> = { ...rawResponses };

        if (Array.isArray(cfg)) {
          cfg.forEach((f: any) => {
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
        data.some((v: any) => v.currentState === 'PENDING_PAYMENT');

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
      if (err.message === 'QUEUE_FULL') {
        setErrorMsg('This queue is currently full and at maximum capacity. Please try again later or book an appointment.');
      } else if (err.message && err.message.startsWith('QUEUE_BLOCKED:')) {
        setErrorMsg(err.message.split('QUEUE_BLOCKED:')[1] || 'This queue is currently blocked.');
      } else {
        setErrorMsg(err.message || 'Failed to complete booking.');
      }
      setLoading(false);
    }
    // Loading stays true on success to wait for router.push
    if (typeof window !== 'undefined') {
      if (tenant?.id) sessionStorage.removeItem(`booking_state_${tenant.id}`);
      sessionStorage.removeItem('bookingState');
    }
  };

  const handleCancel = async (tokenId: string) => {
    try {
      const accessToken = tokens.find(t => t.id === tokenId)?.accessToken;
      if (!accessToken) return;
      await fetchApi(`/public-visit/${accessToken}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cancelReason: 'Cancelled by customer' }),
      });
      // Remove filtering to keep ticket visible and rely on SSE/WebSocket updates
    } catch (e) {
      console.error('Failed to cancel ticket', e);
    }
  };

  if (tenant?.isPaused) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white border rounded-2xl p-8 max-w-sm w-full text-center shadow">
          <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <h1 className="text-xl font-bold mb-2">Services Paused</h1>
          <p className="text-gray-500 mb-6">The services for {tenant?.name} are currently paused. Please check back later.</p>
          <div className="text-sm text-gray-400">If you are the owner, please renew your subscription in the dashboard.</div>
        </div>
      </div>
    );
  }

  if (error || !tenant || regionBlocked) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white border rounded-2xl p-8 max-w-sm w-full text-center shadow">
          <h1 className="text-xl font-bold mb-2">Unavailable</h1>
          <p className="text-gray-500">{regionBlocked ? 'Bookings are not currently available in your region.' : (error || 'This portal is unavailable.')}</p>
        </div>
      </div>
    );
  }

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

  const lookupStatusUrl = React.useMemo(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/t/')) {
      const parts = window.location.pathname.split('/');
      if (parts.length >= 3) return `/t/${parts[2]}/booking/status`;
    }
    return '/booking/status';
  }, []);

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
            <motion.div key={`step3-${currentService.id}-${currentServiceIndex}`} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6 flex-1">
              <div className="mb-4">
                <span className="text-xs font-bold uppercase tracking-widest text-gray-400">Step {currentServiceIndex + 1} of {selectedServiceIds.length}</span>
                <div className="flex items-center justify-between mt-1 gap-2">
                  <h2 className="text-2xl font-bold truncate">{currentService.name} Details</h2>
                  {(() => {
                    const bookingCurrency = (currentService as any)?.priceCurrency || (currentService as any)?.currency || 'ZAR';
                    const currSymbol = bookingCurrency.toUpperCase() === 'ZAR' ? 'R' : bookingCurrency.toUpperCase() === 'EUR' ? '€' : bookingCurrency.toUpperCase() === 'GBP' ? '£' : '$';
                    const basePriceCents = Number((currentService as any)?.basePrice || 0);
                    return (
                      <span className="shrink-0 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        {basePriceCents > 0 ? `${currSymbol}${(basePriceCents / 100).toFixed(2)}` : 'Free'}
                      </span>
                    );
                  })()}
                </div>
              </div>
              
              <form onSubmit={handleNextStep2} className="space-y-6">
                {formConfig.map((field: AnyFixMe) => {
                  const labelLower = (field.label || '').toLowerCase();
                  const isDateField =
                    field.type === 'date' ||
                    labelLower.includes('date of birth') ||
                    labelLower.includes('dob') ||
                    labelLower.includes('birth date') ||
                    labelLower.includes('birthdate') ||
                    labelLower.includes('birthday');
                  const isDob =
                    labelLower.includes('date of birth') ||
                    labelLower.includes('dob') ||
                    labelLower.includes('birth date') ||
                    labelLower.includes('birthdate') ||
                    labelLower.includes('birthday');

                  return (
                    <div key={field.id} className="space-y-2">
                      {field.type !== 'checkbox' && (
                        <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                          {field.label} {field.required && <span className="text-red-500">*</span>}
                        </label>
                      )}

                      {isDateField ? (
                        <div className="relative flex items-center">
                          <div className="absolute left-3.5 pointer-events-none text-gray-400 dark:text-zinc-500 z-10">
                            <Calendar className="w-5 h-5" />
                          </div>
                          <DatePicker
                            selected={
                              currentDetails.responses[field.id]
                                ? new Date(
                                    currentDetails.responses[field.id].includes('T')
                                      ? currentDetails.responses[field.id]
                                      : `${currentDetails.responses[field.id]}T00:00:00`
                                  )
                                : null
                            }
                            onChange={(date: Date | null) => {
                              if (date) {
                                const y = date.getFullYear();
                                const m = String(date.getMonth() + 1).padStart(2, '0');
                                const d = String(date.getDate()).padStart(2, '0');
                                updateCurrentDetails({
                                  responses: {
                                    ...currentDetails.responses,
                                    [field.id]: `${y}-${m}-${d}`,
                                  },
                                });
                              } else {
                                updateCurrentDetails({
                                  responses: {
                                    ...currentDetails.responses,
                                    [field.id]: '',
                                  },
                                });
                              }
                            }}
                            dateFormat="yyyy-MM-dd"
                            maxDate={isDob ? new Date() : undefined}
                            showYearDropdown
                            showMonthDropdown
                            dropdownMode="select"
                            yearDropdownItemNumber={100}
                            scrollableYearDropdown
                            placeholderText={isDob ? 'Select Date of Birth (YYYY-MM-DD)' : 'Select Date (YYYY-MM-DD)'}
                            required={field.required}
                            wrapperClassName="w-full"
                            className="w-full pl-11 pr-4 py-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl outline-none focus:ring-2 focus:border-transparent text-sm text-gray-900 dark:text-white transition-all shadow-sm cursor-pointer"
                            {...({ style: { '--tw-ring-color': primaryColor } } as any)}
                          />
                        </div>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          value={currentDetails.responses[field.id] || ''}
                          onChange={(e) =>
                            updateCurrentDetails({
                              responses: {
                                ...currentDetails.responses,
                                [field.id]: e.target.value,
                              },
                            })
                          }
                          required={field.required}
                          rows={3}
                          placeholder={field.label}
                          className="w-full p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl outline-none focus:ring-2 focus:border-transparent text-sm text-gray-900 dark:text-white"
                          style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                        />
                      ) : field.type === 'dropdown' ? (
                        <select
                          value={currentDetails.responses[field.id] || ''}
                          onChange={(e) =>
                            updateCurrentDetails({
                              responses: {
                                ...currentDetails.responses,
                                [field.id]: e.target.value,
                              },
                            })
                          }
                          required={field.required}
                          className="w-full p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl outline-none focus:ring-2 focus:border-transparent text-sm text-gray-900 dark:text-white"
                          style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                        >
                          <option value="" disabled>Select option</option>
                          {(field.options || []).map((opt: string, i: number) => (
                            <option key={i} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : field.type === 'radio' ? (
                        <div className="space-y-2 p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl">
                          {(field.options || []).map((opt: string, i: number) => (
                            <label key={i} className="flex items-center gap-3 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                              <input
                                type="radio"
                                name={field.id}
                                value={opt}
                                checked={currentDetails.responses[field.id] === opt}
                                onChange={() =>
                                  updateCurrentDetails({
                                    responses: {
                                      ...currentDetails.responses,
                                      [field.id]: opt,
                                    },
                                  })
                                }
                                required={field.required && !currentDetails.responses[field.id]}
                                style={{ accentColor: primaryColor }}
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      ) : field.type === 'multiselect' ? (
                        <div className="space-y-2 p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl">
                          {(field.options || []).map((opt: string, i: number) => {
                            const curVals: string[] = Array.isArray(currentDetails.responses[field.id])
                              ? currentDetails.responses[field.id]
                              : [];
                            const isChecked = curVals.includes(opt);
                            return (
                              <label key={i} className="flex items-center gap-3 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    const next = e.target.checked
                                      ? [...curVals, opt]
                                      : curVals.filter((v: string) => v !== opt);
                                    updateCurrentDetails({
                                      responses: {
                                        ...currentDetails.responses,
                                        [field.id]: next,
                                      },
                                    });
                                  }}
                                  style={{ accentColor: primaryColor }}
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                      ) : field.type === 'checkbox' ? (
                        <label className="flex items-center gap-3 cursor-pointer p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl">
                          <input
                            type="checkbox"
                            checked={!!currentDetails.responses[field.id]}
                            onChange={(e) =>
                              updateCurrentDetails({
                                responses: {
                                  ...currentDetails.responses,
                                  [field.id]: e.target.checked,
                                },
                              })
                            }
                            className="w-5 h-5 rounded border-gray-300"
                            style={{ accentColor: primaryColor }}
                          />
                          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                            {field.label} {field.required && <span className="text-red-500">*</span>}
                          </span>
                        </label>
                      ) : field.type === 'number' ? (
                        <input
                          type="number"
                          min={field.min ?? undefined}
                          max={field.max ?? undefined}
                          value={currentDetails.responses[field.id] ?? ''}
                          onChange={(e) =>
                            updateCurrentDetails({
                              responses: {
                                ...currentDetails.responses,
                                [field.id]: e.target.value,
                              },
                            })
                          }
                          required={field.required}
                          placeholder={field.label}
                          className="w-full p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl outline-none focus:ring-2 focus:border-transparent text-sm text-gray-900 dark:text-white"
                          style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                        />
                      ) : field.type === 'email' ? (
                        <input
                          type="email"
                          value={currentDetails.responses[field.id] || ''}
                          onChange={(e) =>
                            updateCurrentDetails({
                              responses: {
                                ...currentDetails.responses,
                                [field.id]: e.target.value,
                              },
                            })
                          }
                          required={field.required}
                          placeholder="email@example.com"
                          className="w-full p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl outline-none focus:ring-2 focus:border-transparent text-sm text-gray-900 dark:text-white"
                          style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                        />
                      ) : field.type === 'phone' || field.type === 'tel' ? (
                        <input
                          type="tel"
                          value={currentDetails.responses[field.id] || ''}
                          onChange={(e) =>
                            updateCurrentDetails({
                              responses: {
                                ...currentDetails.responses,
                                [field.id]: e.target.value,
                              },
                            })
                          }
                          required={field.required}
                          placeholder="+1..."
                          className="w-full p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl outline-none focus:ring-2 focus:border-transparent text-sm text-gray-900 dark:text-white"
                          style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                        />
                      ) : (
                        <input
                          type="text"
                          value={currentDetails.responses[field.id] || ''}
                          onChange={(e) =>
                            updateCurrentDetails({
                              responses: {
                                ...currentDetails.responses,
                                [field.id]: e.target.value,
                              },
                            })
                          }
                          required={field.required}
                          placeholder={field.label}
                          className="w-full p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl outline-none focus:ring-2 focus:border-transparent text-sm text-gray-900 dark:text-white"
                          style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                        />
                      )}
                    </div>
                  );
                })}

                {/* Provider Selection */}
                {currentService?.allowProviderSelection && availableProviders[currentServiceId]?.length > 0 && (
                  <div className="space-y-4 pt-4 border-t border-gray-200 dark:border-zinc-800">
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Select Provider (Optional)</label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => updateCurrentDetails({ providerId: '' })}
                        className={`px-4 py-2 rounded-xl text-sm font-bold border-2 transition-all ${
                          !currentDetails.providerId
                            ? 'border-transparent text-white shadow-md'
                            : 'border-gray-200 dark:border-zinc-800 hover:border-gray-300 text-gray-700 dark:text-gray-300'
                        }`}
                        style={!currentDetails.providerId ? { backgroundColor: primaryColor } : {}}
                      >
                        Anyone Available
                      </button>
                      {availableProviders[currentServiceId].map(provider => (
                        <button
                          key={provider.id}
                          type="button"
                          onClick={() => updateCurrentDetails({ providerId: provider.id })}
                          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border-2 transition-all ${
                            currentDetails.providerId === provider.id
                              ? 'border-transparent text-white shadow-md'
                              : 'border-gray-200 dark:border-zinc-800 hover:border-gray-300 text-gray-700 dark:text-gray-300'
                          }`}
                          style={currentDetails.providerId === provider.id ? { backgroundColor: primaryColor } : {}}
                        >
                          <div
                            className="w-5 h-5 rounded-md flex items-center justify-center text-white text-[10px]"
                            style={{ backgroundColor: provider.color || '#666' }}
                          >
                            {provider.name.charAt(0)}
                          </div>
                          {provider.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(currentService?.queues?.filter(q => q.status === 'ACTIVE').length || 0) > 1 && (
                  <div className="space-y-4 pt-4 border-t border-gray-200 dark:border-zinc-800">
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Select Queue <span className="text-red-500">*</span></label>
                    <select 
                      value={currentDetails.queueId || ''} 
                      onChange={e => updateCurrentDetails({ queueId: e.target.value })} 
                      required 
                      className="w-full p-3 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl outline-none focus:ring-2 focus:border-transparent" 
                      style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                    >
                      <option value="" disabled>Select a queue</option>
                      {currentService.queues.filter(q => q.status === 'ACTIVE').map(q => (
                        <option key={q.id} value={q.id}>{q.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Menu & Catering Selection */}
                {currentService?.enableCatalog && currentService?.catalog?.items && currentService.catalog.items.length > 0 && (
                  <div className="space-y-4 pt-4 border-t border-gray-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <Utensils className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider">
                            {currentService.catalog.name || 'Select Dishes & Menu'}
                          </h3>
                          <p className="text-xs text-gray-500 dark:text-zinc-400">
                            Choose your starters, mains, desserts, and beverages
                          </p>
                        </div>
                      </div>
                      {(() => {
                        const selCount = Object.values(currentDetails.orderSelections || {}).reduce((a, b) => a + (b || 0), 0);
                        const menuTotal = currentDetails.menuTotal || 0;
                        const cur = (currentService as any)?.priceCurrency || (currentService as any)?.currency || 'ZAR';
                        const sym = cur.toUpperCase() === 'ZAR' ? 'R' : cur.toUpperCase() === 'EUR' ? '€' : cur.toUpperCase() === 'GBP' ? '£' : '$';
                        if (selCount === 0) return null;
                        return (
                          <span className="shrink-0 text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                            {selCount} item{selCount > 1 ? 's' : ''} • +{sym}{(menuTotal / 100).toFixed(2)}
                          </span>
                        );
                      })()}
                    </div>

                    {/* Category Filter Tabs */}
                    {(() => {
                      const items = currentService.catalog.items;
                      const uniqueCats = Array.from(new Set(items.map((i: any) => i.category || 'General'))).filter(Boolean);
                      if (uniqueCats.length <= 1 && uniqueCats.includes('General')) return null;

                      const categories = ['ALL', ...uniqueCats];

                      return (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                          {categories.map((cat) => {
                            const isSelected = selectedMenuCategory === cat;
                            const count = cat === 'ALL' ? items.length : items.filter((i: any) => (i.category || 'General') === cat).length;
                            return (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setSelectedMenuCategory(cat)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 border ${
                                  isSelected
                                    ? 'border-transparent text-white shadow-sm'
                                    : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 text-gray-600 dark:text-zinc-400 hover:border-gray-300'
                                }`}
                                style={isSelected ? { backgroundColor: primaryColor } : {}}
                              >
                                {cat === 'ALL' ? 'All Dishes' : cat} ({count})
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {/* Catalog Items Grid */}
                    {(() => {
                      const allItems = currentService.catalog.items;
                      const filteredItems = selectedMenuCategory === 'ALL'
                        ? allItems
                        : allItems.filter((i: any) => (i.category || 'General') === selectedMenuCategory);
                      const cur = (currentService as any)?.priceCurrency || (currentService as any)?.currency || 'ZAR';
                      const sym = cur.toUpperCase() === 'ZAR' ? 'R' : cur.toUpperCase() === 'EUR' ? '€' : cur.toUpperCase() === 'GBP' ? '£' : '$';

                      const handleUpdateItemQty = (item: any, delta: number) => {
                        const curSelections = { ...(currentDetails.orderSelections || {}) };
                        const prevQty = curSelections[item.id] || 0;
                        const newQty = Math.max(0, Math.min(item.maxQty || 20, prevQty + delta));
                        if (newQty > 0) {
                          curSelections[item.id] = newQty;
                        } else {
                          delete curSelections[item.id];
                        }

                        const selectedList = allItems
                          .filter((i: any) => (curSelections[i.id] || 0) > 0)
                          .map((i: any) => ({
                            id: i.id,
                            itemId: i.id,
                            name: i.name,
                            category: i.category,
                            unitPrice: i.unitPrice || 0,
                            price: i.unitPrice || 0,
                            qty: curSelections[i.id],
                            lineTotal: (i.unitPrice || 0) * curSelections[i.id],
                          }));

                        const menuTotal = selectedList.reduce((acc: number, it: any) => acc + it.lineTotal, 0);

                        updateCurrentDetails({
                          orderSelections: curSelections,
                          selectedItems: selectedList,
                          menuTotal,
                        });
                      };

                      return (
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {filteredItems.map((item: any) => {
                            const qty = (currentDetails.orderSelections || {})[item.id] || 0;
                            const max = item.maxQty || 20;

                            return (
                              <div
                                key={item.id}
                                className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                                  qty > 0
                                    ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/60 shadow-xs'
                                    : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:border-gray-300'
                                }`}
                              >
                                {item.imageUrl && (
                                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-gray-100 dark:bg-zinc-800 border border-gray-100 dark:border-zinc-800 relative">
                                    <img
                                      src={item.imageUrl}
                                      alt={item.name}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        (e.currentTarget as HTMLElement).style.display = 'none';
                                      }}
                                    />
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-sm font-bold text-gray-900 dark:text-white">
                                      {item.name}
                                    </span>
                                    {item.category && (
                                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400">
                                        {item.category}
                                      </span>
                                    )}
                                  </div>
                                  {item.description && (
                                    <p className="text-xs text-gray-500 dark:text-zinc-400 truncate mt-0.5">
                                      {item.description}
                                    </p>
                                  )}
                                  <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-1 inline-block">
                                    {sym}{((item.unitPrice || 0) / 100).toFixed(2)}
                                  </span>
                                </div>

                                {/* Stepper / Add button */}
                                <div className="shrink-0 flex items-center">
                                  {qty === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateItemQty(item, 1)}
                                      className="px-3 py-1.5 rounded-lg text-xs font-bold border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 hover:bg-gray-100 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-200 flex items-center gap-1 transition-all"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      Add
                                    </button>
                                  ) : (
                                    <div className="flex items-center gap-1.5 bg-white dark:bg-zinc-800 rounded-lg p-1 border border-amber-200 dark:border-amber-800/80 shadow-xs">
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateItemQty(item, -1)}
                                        className="w-7 h-7 rounded-md flex items-center justify-center text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-700 transition-colors"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="w-6 text-center text-xs font-bold font-mono text-gray-900 dark:text-white">
                                        {qty}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={qty >= max}
                                        onClick={() => handleUpdateItemQty(item, 1)}
                                        className="w-7 h-7 rounded-md flex items-center justify-center text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-700 disabled:opacity-30 transition-colors"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {!currentService?.allowAppointments && !walkInAllowed ? (
                  <div className="space-y-4 pt-4 border-t border-border">
                    <div className="rounded-xl border border-danger/30 bg-danger-soft p-4 text-sm font-medium text-danger">
                      Walk-in queue join and online appointments are currently unavailable for this service.
                    </div>
                  </div>
                ) : !currentService?.allowAppointments ? (
                  <div className="space-y-4 pt-4 border-t border-border">
                    <div className="rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm font-medium text-warning">
                      Walk-in Only — You&apos;ll join the live queue right after confirming.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 pt-4 border-t border-border">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-on-surface-variant">When do you want to visit?</label>
                    <div className="flex gap-2">
                      <button 
                        type="button" 
                        disabled={!walkInAllowed} 
                        onClick={() => updateCurrentDetails({ joinMode: 'immediate' })} 
                        className={`flex-1 min-h-12 py-3 px-3 rounded-xl text-sm font-semibold border-2 transition-colors cursor-pointer ${currentDetails.joinMode === 'immediate' && walkInAllowed ? 'border-transparent shadow-sm' : 'border-border bg-card text-on-surface hover:border-primary/40'} disabled:opacity-50 disabled:cursor-not-allowed`} 
                        style={currentDetails.joinMode === 'immediate' && walkInAllowed ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' } : {}}
                      >
                        Now {currentService.communicationConfig?.walkInEnabled === false ? '(Disabled)' : currentService.queues?.filter((q: any) => q.status === 'ACTIVE').length === 0 ? '(Unavailable)' : (!currentService.isOpenNow ? '(Closed)' : '')}
                      </button>
                      <button type="button" onClick={() => updateCurrentDetails({ joinMode: 'appointment' })} className={`flex-1 min-h-12 py-3 px-3 rounded-xl text-sm font-semibold border-2 transition-colors cursor-pointer ${currentDetails.joinMode === 'appointment' ? 'border-transparent shadow-sm' : 'border-border bg-card text-on-surface hover:border-primary/40'}`} style={currentDetails.joinMode === 'appointment' ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' } : {}}>Book Time Slot</button>
                    </div>

                    {currentDetails.joinMode === 'appointment' && (
                      <div className="space-y-3 mt-4">
                        <div className="w-full relative">
                          {currentService.dateSelectionType === 'slider' ? (
                            loadingDates && !Object.keys(availableDatesMap).some(k => k.startsWith(currentServiceId)) ? (
                              // Loading skeleton for slider
                              <div className="flex overflow-x-auto pb-4 gap-3 snap-x" style={{ scrollbarWidth: 'none' }}>
                                {[...Array(7)].map((_, i) => (
                                  <div key={i} className="flex-none w-[72px] h-[88px] p-3 rounded-2xl border-2 border-gray-200 dark:border-zinc-800 bg-gray-100 dark:bg-zinc-800 animate-pulse" />
                                ))}
                              </div>
                            ) : (
                              <div className="flex overflow-x-auto pb-4 gap-3 snap-x scrollbar-hide" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                                {sliderDates.map((date) => {
                                  const y = date.getFullYear();
                                  const m = date.getMonth() + 1;
                                  const d = String(date.getDate()).padStart(2, '0');
                                  const localISOTime = `${y}-${String(m).padStart(2, '0')}-${d}`;
                                  const key = `${currentServiceId}-${m}-${y}`;
                                  
                                  // Only show dates once we know they are available
                                  // If data loaded for this month and date is NOT in it → skip
                                  if (availableDatesMap[key] && !availableDatesMap[key].includes(localISOTime)) return null;
                                  // If data not yet loaded for this month → show skeleton pill
                                  if (!availableDatesMap[key]) {
                                    return (
                                      <div key={localISOTime} className="flex-none w-[72px] h-[88px] p-3 rounded-2xl border-2 border-gray-200 dark:border-zinc-800 bg-gray-100 dark:bg-zinc-800 animate-pulse" />
                                    );
                                  }
                                  
                                  const isSelected = currentDetails.selectedDate === localISOTime;
                                  
                                  return (
                                    <button
                                      key={localISOTime}
                                      type="button"
                                      onClick={() => updateCurrentDetails({ selectedDate: localISOTime, selectedSlot: '' })}
                                      className={`flex-none w-[72px] p-3 rounded-2xl border-2 snap-center transition-all flex flex-col items-center justify-center ${isSelected ? 'border-transparent text-white shadow-md' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'}`}
                                      style={isSelected ? { backgroundColor: primaryColor } : {}}
                                    >
                                      <span className="text-xs font-semibold uppercase opacity-80">{date.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                                      <span className="text-2xl font-bold my-1">{date.getDate()}</span>
                                      <span className="text-[10px] font-medium opacity-80 uppercase">{date.toLocaleDateString('en-US', { month: 'short' })}</span>
                                    </button>
                                  );
                                })}
                                {sliderDates.length > 0 && sliderDates.every(date => {
                                  const y = date.getFullYear();
                                  const m = date.getMonth() + 1;
                                  const d = String(date.getDate()).padStart(2, '0');
                                  const localISOTime = `${y}-${String(m).padStart(2, '0')}-${d}`;
                                  const key = `${currentServiceId}-${m}-${y}`;
                                  return availableDatesMap[key] && !availableDatesMap[key].includes(localISOTime);
                                }) && (
                                  <p className="text-sm text-gray-500 w-full text-center py-4">No dates available in the next {currentService.maxDaysInAdvance || 30} days.</p>
                                )}
                              </div>
                            )
                          ) : loadingDates && !Object.keys(availableDatesMap).some(k => k.startsWith(currentServiceId)) ? (
                            // Loading skeleton for calendar mode
                            <div className="custom-calendar-container border border-gray-200 dark:border-zinc-800 rounded-xl w-full p-4">
                              <div className="h-6 bg-gray-200 dark:bg-zinc-700 rounded animate-pulse mb-4 mx-auto w-32" />
                              <div className="grid grid-cols-7 gap-1">
                                {[...Array(35)].map((_, i) => (
                                  <div key={i} className="h-9 rounded-lg bg-gray-100 dark:bg-zinc-800 animate-pulse" />
                                ))}
                              </div>
                            </div>
                          ) : (
                            <DatePicker
                              selected={currentDetails.selectedDate ? new Date(currentDetails.selectedDate + 'T12:00:00') : null}
                              onChange={(date: Date | null) => {
                                if (date) {
                                  const y = date.getFullYear();
                                  const mo = String(date.getMonth() + 1).padStart(2, '0');
                                  const d = String(date.getDate()).padStart(2, '0');
                                  updateCurrentDetails({ selectedDate: `${y}-${mo}-${d}`, selectedSlot: '' });
                                } else {
                                  updateCurrentDetails({ selectedDate: '', selectedSlot: '' });
                                }
                              }}
                              onMonthChange={(date) => fetchAvailableDates(currentServiceId, date)}
                              filterDate={(date) => {
                                const m = date.getMonth() + 1;
                                const y = date.getFullYear();
                                const key = `${currentServiceId}-${m}-${y}`;
                                // While data is loading → disable all to prevent clicking closed days
                                if (!availableDatesMap[key]) return false;
                                const yr = date.getFullYear();
                                const mo = String(date.getMonth() + 1).padStart(2, '0');
                                const d = String(date.getDate()).padStart(2, '0');
                                return availableDatesMap[key].includes(`${yr}-${mo}-${d}`);
                              }}
                              minDate={new Date()}
                              maxDate={(() => {
                                const maxDays = currentService.maxDaysInAdvance ?? 30;
                                const d = new Date();
                                d.setDate(d.getDate() + maxDays);
                                return d;
                              })()}
                              inline
                              calendarClassName="custom-calendar-container border border-gray-200 dark:border-zinc-800 rounded-xl w-full"
                            />
                          )}
                        </div>
                        {currentDetails.selectedDate && (
                          <div className="grid grid-cols-3 gap-2 mt-4 max-h-48 overflow-y-auto pr-1 border-t border-gray-200 dark:border-zinc-800 pt-4">
                            {loadingSlots[currentServiceId] ? <p className="col-span-3 text-sm text-center text-gray-500 py-4">Loading available times...</p> : availableSlots[currentServiceId]?.length === 0 ? <p className="col-span-3 text-sm text-center text-red-500">No times available on this date.</p> : availableSlots[currentServiceId]?.map((slotData: AnyFixMe) => {
                              const slotTime = typeof slotData === 'string' ? slotData : slotData.time;
                              const isAvailable = typeof slotData === 'string' ? true : slotData.available;
                              const isSelected = currentDetails.selectedSlot === slotTime;
                              const displayLabel = (typeof slotData === 'object' && slotData.displayTime) 
                                ? slotData.displayTime 
                                : new Date(slotTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                              
                              return (
                                <button 
                                  key={slotTime} 
                                  type="button" 
                                  disabled={!isAvailable}
                                  onClick={() => isAvailable && updateCurrentDetails({ selectedSlot: slotTime })} 
                                  className={`p-2 rounded-lg text-sm font-bold transition-colors ${!isAvailable ? 'bg-gray-100 dark:bg-zinc-800/50 text-gray-400 dark:text-zinc-600 cursor-not-allowed border border-gray-200 dark:border-zinc-800/50' : isSelected ? 'text-white shadow-md border-transparent' : 'bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:border-gray-300'}`} 
                                  style={isSelected && isAvailable ? { backgroundColor: primaryColor } : {}}>
                                  {displayLabel}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {errorMsg && <p role="alert" className="text-danger text-sm font-medium text-center bg-danger-soft p-3 rounded-xl border border-danger/20">{errorMsg}</p>}

                <PortalStickyFooter>
                  <button type="submit" className="w-full min-h-12 py-3.5 px-4 rounded-xl font-bold shadow-sm transition-opacity hover:opacity-95 active:scale-99 cursor-pointer" style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}>
                    {currentServiceIndex < selectedServiceIds.length - 1 ? 'Next Service' : 'Continue to Details'}
                  </button>
                </PortalStickyFooter>
              </form>
            </motion.div>
          ) : step === 3 ? (
            <div className="flex-1 flex items-center justify-center py-12">
              <div className="w-8 h-8 border-4 border-gray-200 border-t-current rounded-full animate-spin" style={{ color: primaryColor }} />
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
                if(!name.trim()) {
                  setErrorMsg('Please enter your full name.');
                  return;
                }
                if(!phone?.trim() && !email?.trim()) {
                  setErrorMsg('Please provide a WhatsApp number or email address so we can send your ticket.');
                  return;
                }
                if(email.trim() && (!email.includes('@') || !email.includes('.'))) {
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

          {/* STEP 4: Confirmation */}
          {step === 4 && (
            <motion.div key="step4" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6 flex-1 w-full max-w-lg mx-auto">
              <div className="text-center mb-6">
                <h2 className="text-2xl font-bold">Review Your Booking</h2>
                <p className="text-gray-500">Please confirm your details</p>
              </div>

              <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
                <div className="border-b border-gray-100 dark:border-zinc-800 pb-4">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Name</p>
                  <p className="font-bold text-lg">{name}</p>
                </div>
                {email && (
                  <div className="border-b border-gray-100 dark:border-zinc-800 pb-4">
                    <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Email</p>
                    <p className="font-bold text-lg">{email}</p>
                  </div>
                )}
                {phone && (
                  <div className="border-b border-gray-100 dark:border-zinc-800 pb-4">
                    <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Phone</p>
                    <p className="font-bold text-lg">{phone}</p>
                  </div>
                )}
                
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">Selected Services</p>
                  <div className="space-y-3">
                    {selectedServiceIds.map(sid => {
                      const s = services.find(x => x.id === sid);
                      const details = serviceDetails[sid];
                      const sCurrency = (s as any)?.priceCurrency || (s as any)?.currency || 'ZAR';
                      const sSym = sCurrency.toUpperCase() === 'ZAR' ? 'R' : sCurrency.toUpperCase() === 'EUR' ? '€' : sCurrency.toUpperCase() === 'GBP' ? '£' : '$';
                      const baseCents = Number((s as any)?.basePrice || 0);

                      return (
                        <div key={sid} className="bg-gray-50 dark:bg-black/50 rounded-xl p-3 border border-gray-100 dark:border-zinc-800">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-gray-900 dark:text-white truncate">{s?.name}</p>
                            <span className="shrink-0 font-mono font-bold text-sm text-gray-900 dark:text-zinc-100">
                              {baseCents > 0 ? `${sSym}${(baseCents / 100).toFixed(2)}` : 'Free'}
                            </span>
                          </div>
                          {details?.joinMode === 'appointment' ? (
                            <p className="text-sm text-indigo-600 dark:text-indigo-400 font-medium mt-1">
                              Appointment: {new Date(details.selectedSlot).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                            </p>
                          ) : (
                            <p className="text-sm text-amber-600 dark:text-amber-400 font-medium mt-1">Walk-in (Join Now)</p>
                          )}
                          {details?.selectedItems && details.selectedItems.length > 0 && (
                            <div className="mt-3 pt-2.5 border-t border-gray-200/60 dark:border-zinc-800/60 space-y-1">
                              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Catering & Menu Items</p>
                              {details.selectedItems.map((item: any) => (
                                <div key={item.id || item.itemId || item.name} className="flex items-center justify-between text-xs text-gray-700 dark:text-zinc-300">
                                  <span className="truncate pr-2">
                                    <span className="font-semibold text-gray-900 dark:text-white">{item.qty}x</span> {item.name}
                                    {item.category && <span className="text-[10px] text-gray-400 ml-1">({item.category})</span>}
                                  </span>
                                  <span className="font-mono font-medium shrink-0">
                                    {sSym}{((item.lineTotal || (item.unitPrice * item.qty)) / 100).toFixed(2)}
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

                {/* Comprehensive Price, Taxes & Total Breakdown in Review */}
                {(() => {
                  const firstService = services.find(x => selectedServiceIds.includes(x.id));
                  const bookingCurrency = (firstService as any)?.priceCurrency || (firstService as any)?.currency || 'ZAR';
                  const currSymbol = bookingCurrency.toUpperCase() === 'ZAR' ? 'R' : bookingCurrency.toUpperCase() === 'EUR' ? '€' : bookingCurrency.toUpperCase() === 'GBP' ? '£' : '$';
                  const totalGuests = 1 + (accompanyingGuests || 0);

                  const rawSubtotalCents = selectedServiceIds.reduce((total, sid) => {
                    const s = services.find(x => x.id === sid);
                    const base = s && (s as any).basePrice ? parseFloat((s as any).basePrice) : 0;
                    const menuSum = serviceDetails[sid]?.menuTotal || 0;
                    return total + (base * totalGuests) + menuSum;
                  }, 0);

                  if (rawSubtotalCents <= 0) return null;

                  const defaultTaxRate = bookingCurrency.toUpperCase() === 'ZAR' ? 15 : bookingCurrency.toUpperCase() === 'GB' || bookingCurrency.toUpperCase() === 'GBP' ? 20 : bookingCurrency.toUpperCase() === 'EUR' ? 20 : bookingCurrency.toUpperCase() === 'INR' ? 18 : 0;
                  const taxRate = tenant?.taxConfig?.defaultTaxRatePercent !== undefined ? Number(tenant.taxConfig.defaultTaxRatePercent) : defaultTaxRate;
                  const isTaxInclusive = tenant?.taxConfig?.taxInclusive !== undefined ? Boolean(tenant.taxConfig.taxInclusive) : (bookingCurrency.toUpperCase() === 'ZAR');

                  let netSubtotalCents = rawSubtotalCents;
                  let taxCents = 0;
                  let finalTotalCents = rawSubtotalCents;

                  if (taxRate > 0) {
                    if (isTaxInclusive) {
                      netSubtotalCents = Math.round(rawSubtotalCents / (1 + taxRate / 100));
                      taxCents = rawSubtotalCents - netSubtotalCents;
                      finalTotalCents = rawSubtotalCents;
                    } else {
                      taxCents = Math.round(rawSubtotalCents * (taxRate / 100));
                      finalTotalCents = rawSubtotalCents + taxCents;
                    }
                  }

                  const isTenantGatewayConfigured = Boolean(
                    tenant?.paymentAccount?.accountStatus === 'ENABLED' &&
                    (tenant?.paymentAccount?.chargesEnabled || tenant?.paymentAccount?.paystackSubaccountCode || tenant?.paymentAccount?.connectedAccountId)
                  );
                  const isPaystackProvider = tenant?.paymentAccount?.provider === 'paystack';
                  const minOnlineThreshold = isPaystackProvider ? 100 : (typeof getMinStripeCents === 'function' ? getMinStripeCents(bookingCurrency) : 100);
                  const isOnlineBooking = isTenantGatewayConfigured && selectedServiceIds.some(sid => {
                    const s = services.find(x => x.id === sid);
                    const flow = (s as any)?.serviceFlow;
                    return flow?.isActive
                      ? (flow.paymentTiming === 'BOOKING' && (flow.checkinPayMode === 'STRIPE_ONLY' || flow.checkinPayMode === 'BOTH'))
                      : ((s as any)?.paymentMode === 'PREPAY');
                  });
                  const isOnlineViable = isOnlineBooking && finalTotalCents >= minOnlineThreshold;
                  const isStripeBooking = isOnlineBooking;
                  const isStripeViable = isOnlineViable;
                  const minStripeThreshold = minOnlineThreshold;

                  const taxLabel = bookingCurrency.toUpperCase() === 'ZAR'
                    ? `VAT (${taxRate}%${isTaxInclusive ? ' Included' : ''})`
                    : bookingCurrency.toUpperCase() === 'INR'
                    ? `GST (${taxRate}%${isTaxInclusive ? ' Included' : ''})`
                    : `Tax / VAT (${taxRate}%${isTaxInclusive ? ' Included' : ''})`;

                  return (
                    <div className="bg-gray-50 dark:bg-black/40 rounded-2xl p-4 border border-gray-100 dark:border-zinc-800 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-gray-200/60 dark:border-zinc-800/60">
                        <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Payment & Taxes</span>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          {isOnlineViable ? 'Pay Online (Card / EFT)' : 'Pay at Counter'}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                          <span>Base Subtotal {isTaxInclusive ? '(Excl. Tax)' : ''}</span>
                          <span className="font-medium text-gray-900 dark:text-zinc-200 font-mono">
                            {currSymbol}{(netSubtotalCents / 100).toFixed(2)}
                          </span>
                        </div>

                        {selectedServiceIds.some(sid => (serviceDetails[sid]?.menuTotal || 0) > 0) && (
                          <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                            <span>Dishes & Menu Subtotal</span>
                            <span className="font-medium text-gray-900 dark:text-zinc-200 font-mono">
                              {currSymbol}{(selectedServiceIds.reduce((acc, sid) => acc + (serviceDetails[sid]?.menuTotal || 0), 0) / 100).toFixed(2)}
                            </span>
                          </div>
                        )}

                        {accompanyingGuests > 0 && (
                          <div className="flex justify-between text-gray-500 text-[11px]">
                            <span>Party Size</span>
                            <span>1 customer + {accompanyingGuests} guest{accompanyingGuests > 1 ? 's' : ''}</span>
                          </div>
                        )}

                        {taxRate > 0 && (
                          <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                            <span>{taxLabel}</span>
                            <span className="font-medium text-gray-900 dark:text-zinc-200 font-mono">
                              {currSymbol}{(taxCents / 100).toFixed(2)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-gray-200 dark:border-zinc-800 flex justify-between items-baseline">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-white">Total Amount</p>
                          <p className="text-[11px] text-gray-500">
                            {isTaxInclusive ? 'All applicable taxes included' : 'Final total payable'}
                          </p>
                        </div>
                        <p className="text-2xl font-black text-gray-900 dark:text-white font-mono">
                          {currSymbol}{(finalTotalCents / 100).toFixed(2)}
                        </p>
                      </div>

                      {isOnlineBooking && !isOnlineViable && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200/60 dark:border-amber-900/50">
                          Note: Amount is below card processor minimum ({currSymbol}{(minOnlineThreshold / 100).toFixed(2)}). You can complete booking and pay in cash or card at the counter upon arrival.
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Error message banner on Step 4 */}
              {errorMsg && (
                <div className="p-3.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl text-red-600 dark:text-red-400 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button type="button" onClick={handleBack} disabled={loading} className="px-6 py-4 rounded-xl font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors disabled:opacity-50">
                  Back
                </button>
                {(() => {
                  const bookingCurrency = (services.find(x => x.id === selectedServiceIds[0]) as any)?.priceCurrency || (services.find(x => x.id === selectedServiceIds[0]) as any)?.currency || tenant?.currency || 'ZAR';
                  const currSymbol = bookingCurrency.toUpperCase() === 'ZAR' ? 'R' : bookingCurrency.toUpperCase() === 'EUR' ? '€' : bookingCurrency.toUpperCase() === 'GBP' ? '£' : '$';

                  const totalGuests = 1 + accompanyingGuests;
                  const rawSubtotalCents = selectedServiceIds.reduce((total, sid) => {
                    const s = services.find(x => x.id === sid);
                    const flow = (s as any)?.serviceFlow;
                    const isBookingPay = flow?.isActive
                      ? (flow.paymentTiming === 'BOOKING')
                      : ((s as any)?.paymentMode === 'PREPAY');
                    const base = s && isBookingPay && (s as any).basePrice ? parseFloat((s as any).basePrice) : 0;
                    const menuSum = serviceDetails[sid]?.menuTotal || 0;
                    return total + (base * totalGuests) + menuSum;
                  }, 0);

                  const defaultTaxRate = bookingCurrency.toUpperCase() === 'ZAR' ? 15 : bookingCurrency.toUpperCase() === 'GB' || bookingCurrency.toUpperCase() === 'GBP' ? 20 : bookingCurrency.toUpperCase() === 'EUR' ? 20 : bookingCurrency.toUpperCase() === 'INR' ? 18 : 0;
                  const taxRate = tenant?.taxConfig?.defaultTaxRatePercent !== undefined ? Number(tenant.taxConfig.defaultTaxRatePercent) : defaultTaxRate;
                  const isTaxInclusive = tenant?.taxConfig?.taxInclusive !== undefined ? Boolean(tenant.taxConfig.taxInclusive) : (bookingCurrency.toUpperCase() === 'ZAR');

                  let finalTotalCents = rawSubtotalCents;
                  if (taxRate > 0 && !isTaxInclusive) {
                    finalTotalCents += Math.round(rawSubtotalCents * (taxRate / 100));
                  }

                  const isTenantGatewayConfigured = Boolean(
                    tenant?.paymentAccount?.accountStatus === 'ENABLED' &&
                    (tenant?.paymentAccount?.chargesEnabled || tenant?.paymentAccount?.paystackSubaccountCode || tenant?.paymentAccount?.connectedAccountId)
                  );
                  const isPaystackProvider = tenant?.paymentAccount?.provider === 'paystack';
                  const minOnlineThreshold = isPaystackProvider ? 100 : (typeof getMinStripeCents === 'function' ? getMinStripeCents(bookingCurrency) : 100);
                  const isOnlineBooking = isTenantGatewayConfigured && selectedServiceIds.some((sid) => {
                    const s = services.find((x) => x.id === sid);
                    const flow = (s as any)?.serviceFlow;
                    return flow?.isActive
                      ? flow.paymentTiming === 'BOOKING' &&
                          (flow.checkinPayMode === 'STRIPE_ONLY' ||
                            flow.checkinPayMode === 'BOTH')
                      : (s as any)?.paymentMode === 'PREPAY';
                  });
                  const isOnlineViable =
                    isOnlineBooking && finalTotalCents >= minOnlineThreshold;
                  const isStripeBooking = isOnlineBooking;
                  const isStripeViable = isOnlineViable;
                  const minStripeThreshold = minOnlineThreshold;

                  const allowsPayAtCounter = !isOnlineViable || selectedServiceIds.every((sid) => {
                    const s = services.find((x) => x.id === sid);
                    const flow = (s as any)?.serviceFlow;
                    return flow?.isActive
                      ? flow.checkinPayMode !== 'STRIPE_ONLY'
                      : (s as any)?.paymentMode !== 'PREPAY';
                  }) || selectedServiceIds.some(sid => {
                    const s = services.find(x => x.id === sid);
                    return (s as any)?.allowOfflinePayment !== false;
                  });

                  if (isOnlineViable && finalTotalCents > 0) {
                    return (
                      <div className="flex-1 flex flex-col gap-2">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setIsPayAtCounter(false);
                            submitJoin(undefined, false);
                          }}
                          className="w-full py-4 rounded-xl font-bold text-white shadow-lg transition-transform hover:scale-[1.01] active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                          style={{ backgroundColor: primaryColor }}
                        >
                          {loading ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Processing...</span>
                            </>
                          ) : (
                            <>
                              <CreditCard className="w-4 h-4" />
                              <span>
                                Pay Online • {currSymbol}
                                {(finalTotalCents / 100).toFixed(2)}
                              </span>
                            </>
                          )}
                        </button>
                        {allowsPayAtCounter && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => {
                              setIsPayAtCounter(true);
                              resetIdempotencyKey();
                              handleConfirm(true);
                            }}
                            className="w-full py-2.5 rounded-xl font-semibold text-xs sm:text-sm text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white bg-transparent hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center gap-1.5 border border-dashed border-gray-300 dark:border-zinc-700 disabled:opacity-50"
                          >
                            Pay in Person at Counter Instead
                          </button>
                        )}
                      </div>
                    );
                  }

                  return (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setIsPayAtCounter(true);
                        resetIdempotencyKey();
                        handleConfirm(true);
                      }}
                      className="flex-1 py-4 rounded-xl font-bold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                      style={{ backgroundColor: primaryColor }}
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Confirming...</span>
                        </>
                      ) : (
                        'Confirm Booking'
                      )}
                    </button>
                  );
                })()}
              </div>
            </motion.div>
          )}

          {/* STEP 4.5: Payment */}
          {step === 4.5 && (
            <motion.div
              key="step4_5"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="flex-1 w-full space-y-6"
            >
              <PaymentStep
                tenantId={tenant?.id}
                primaryColor={primaryColor}
                amount={(() => {
                  const bookingCurrency =
                    (services.find((x) => x.id === selectedServiceIds[0]) as any)
                      ?.priceCurrency ||
                    (services.find((x) => x.id === selectedServiceIds[0]) as any)
                      ?.currency ||
                    tenant?.currency ||
                    'ZAR';
                  const totalGuests = 1 + accompanyingGuests;
                  const rawSubtotalCents = selectedServiceIds.reduce(
                    (total, sid) => {
                      const s = services.find((x) => x.id === sid);
                      const flow = (s as any)?.serviceFlow;
                      const isBookingPay = flow?.isActive
                        ? flow.paymentTiming === 'BOOKING' ||
                          flow.paymentTiming === 'CHECKIN'
                        : (s as any)?.paymentMode === 'PREPAY' ||
                          (s as any)?.paymentMode === 'OPTIONAL_PREPAY' ||
                          (s as any)?.paymentMode === 'PAY_AT_SERVICE';
                      const base =
                        s && isBookingPay && (s as any).basePrice
                          ? parseFloat((s as any).basePrice)
                          : 0;
                      const menuSum = serviceDetails[sid]?.menuTotal || 0;
                      return total + base * totalGuests + menuSum;
                    },
                    0,
                  );
                  if (rawSubtotalCents <= 0) return 0;
                  const defaultTaxRate =
                    bookingCurrency.toUpperCase() === 'ZAR'
                      ? 15
                      : bookingCurrency.toUpperCase() === 'GB' ||
                        bookingCurrency.toUpperCase() === 'GBP'
                      ? 20
                      : bookingCurrency.toUpperCase() === 'EUR'
                      ? 20
                      : bookingCurrency.toUpperCase() === 'INR'
                      ? 18
                      : 0;
                  const taxRate =
                    tenant?.taxConfig?.defaultTaxRatePercent !== undefined
                      ? Number(tenant.taxConfig.defaultTaxRatePercent)
                      : defaultTaxRate;
                  const isTaxInclusive =
                    tenant?.taxConfig?.taxInclusive !== undefined
                      ? Boolean(tenant.taxConfig.taxInclusive)
                      : bookingCurrency.toUpperCase() === 'ZAR';
                  if (taxRate > 0 && !isTaxInclusive) {
                    const taxCents = Math.round(
                      rawSubtotalCents * (taxRate / 100),
                    );
                    return rawSubtotalCents + taxCents;
                  }
                  return rawSubtotalCents;
                })()}
                currency={
                  services.find((x) => x.id === selectedServiceIds[0])
                    ? (services.find((x) => x.id === selectedServiceIds[0]) as any)
                        .priceCurrency ||
                      (services.find((x) => x.id === selectedServiceIds[0]) as any)
                        .currency ||
                      tenant?.currency ||
                      'ZAR'
                    : tenant?.currency || 'ZAR'
                }
                stripeAccountId={tenant?.paymentAccount?.connectedAccountId}
                visitId={
                  createdVisits.find((v) => v.currentState === 'PENDING_PAYMENT')
                    ?.id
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
                onSuccess={(paymentId) => {
                  isNavigatingToStatusRef.current = true;
                  setCompletedPaymentId(paymentId);
                  redirectToStatus(createdVisits);
                }}
                onBack={async () => {
                  try {
                    const pendingIds = createdVisits
                      .filter((v: any) => v.currentState === 'PENDING_PAYMENT')
                      .map((v: any) => v.id);
                    if (pendingIds.length > 0) {
                      await fetchApi('/public-visit/abandon-pending-payment', {
                        method: 'POST',
                        body: JSON.stringify({ visitIds: pendingIds, idempotencyKey }),
                      });
                    }
                  } catch (err) {
                    console.warn(
                      'Failed to abandon provisional visit on back:',
                      err,
                    );
                  }
                  resetIdempotencyKey();
                  setCreatedVisits([]);
                  setStep(4);
                }}
                onSkip={async () => {
                  isNavigatingToStatusRef.current = true;
                  let visitsForStatus = createdVisits;
                  try {
                    const pendingIds = createdVisits
                      .map((v: any) => v.id)
                      .filter(Boolean);
                    if (pendingIds.length > 0) {
                      const res = await fetchApi('/public-visit/confirm-counter-payment', {
                        method: 'POST',
                        body: JSON.stringify({ visitIds: pendingIds, idempotencyKey }),
                      });
                      if (res?.visits && Array.isArray(res.visits) && res.visits.length > 0) {
                        visitsForStatus = res.visits;
                      }
                    }
                  } catch (err) {
                    console.warn(
                      'Failed to confirm counter payment on skip',
                      err,
                    );
                  }
                  setCreatedVisits(visitsForStatus);
                  redirectToStatus(visitsForStatus);
                }}
              />
            </motion.div>
          )}

          {/* STEP 5: OTP / Processing */}
          {step === 5 && (
            <motion.div key="step5" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex-1 flex flex-col items-center justify-center text-center space-y-6 pt-4">
              {loading && !otpSent ? (
                <div className="flex flex-col items-center gap-3 py-8">
                  <div className="size-11 border-4 border-border border-t-current rounded-full animate-spin" style={{ color: 'var(--brand)' }} />
                  <p className="text-on-surface-variant font-medium text-sm">Confirming your booking...</p>
                </div>
              ) : (
                <div className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-6 shadow-xs text-left">
                  {otpSent ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (otp.length === 6 && !loading) submitJoin(otp);
                      }}
                      className="space-y-4"
                    >
                      <div className="text-center space-y-1.5">
                        <h1 className="text-xl font-bold text-on-surface">
                          {otpChannel === 'email' ? 'Check your email' : 'Check your WhatsApp'}
                        </h1>
                        <p id="booking-otp-hint" className="text-sm text-on-surface-variant">
                          Enter the 6-digit code sent to <strong className="text-on-surface">{otpChannel === 'email' ? email : phone}</strong>
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="booking-otp-input" className="block text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                          6-Digit Verification Code
                        </label>
                        <input
                          id="booking-otp-input"
                          name="otp"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          pattern="\d{6}"
                          maxLength={6}
                          required
                          aria-describedby="booking-otp-hint"
                          value={otp}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                            setOtp(val);
                            if (val.length === 6 && !loading) submitJoin(val);
                          }}
                          placeholder="••••••"
                          className="w-full min-h-14 bg-surface-container-lowest border border-border focus:border-primary rounded-xl px-4 py-3 text-2xl sm:text-3xl tracking-[0.45em] text-center font-mono text-on-surface outline-none"
                          autoFocus
                        />
                      </div>

                      {errorMsg && (
                        <div role="alert" className="bg-danger-soft p-3 rounded-xl border border-danger/25 text-xs font-medium text-danger">
                          {errorMsg}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={otp.length < 6 || loading}
                        className="w-full min-h-12 rounded-xl font-bold text-sm transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                        style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                      >
                        {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                        <span>{loading ? 'Verifying...' : 'Verify & Complete Booking'}</span>
                      </button>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setStep(4);
                            setErrorMsg('');
                            setLoading(false);
                            setOtpSent(false);
                            setOtp('');
                          }}
                          className="font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer py-1.5"
                        >
                          ← Change details
                        </button>
                        <button
                          type="button"
                          disabled={otpCooldown > 0 || loading}
                          onClick={() => {
                            setOtp('');
                            setOtpSent(false);
                            triggerJoinSequence();
                          }}
                          className="font-semibold text-primary hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer py-1.5"
                        >
                          {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Resend code'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-4 text-center py-2">
                      <h1 className="text-xl font-bold text-on-surface">Unable to complete request</h1>
                      {errorMsg && (
                        <div role="alert" className="bg-danger-soft p-3.5 rounded-xl border border-danger/25 text-xs font-medium text-danger">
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
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        </BookingErrorBoundary>

        <AnimatePresence>
          {enlargedQrTokenId && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
              onClick={() => setEnlargedQrTokenId(null)}
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-white p-8 rounded-3xl shadow-2xl relative max-w-sm w-full"
                onClick={(e) => e.stopPropagation()}
              >
                <button 
                  type="button"
                  aria-label="Close QR modal"
                  onClick={() => setEnlargedQrTokenId(null)}
                  className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-gray-100 rounded-full text-gray-500 hover:bg-gray-200 transition-colors cursor-pointer"
                >
                  <X className="size-4" />
                </button>
                <h3 className="text-center font-bold text-lg mb-6 text-gray-800">Scan QR Code</h3>
                <div className="flex justify-center">
                  <QRCode value={enlargedQrTokenId} size={250} style={{ height: "auto", maxWidth: "100%", width: "100%" }} />
                </div>
                <p className="text-center text-sm text-gray-500 mt-6">Present this to the receptionist</p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </CustomerPortalShell>
  );
}
