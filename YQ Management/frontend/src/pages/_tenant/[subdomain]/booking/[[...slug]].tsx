import { formatBranchTime } from '@/lib/branch-time';
import { tr, useLanguage } from '@/lib/i18n';
import { lineNotice } from '@/lib/line-notice';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import Head from 'next/head';
import { GetServerSideProps } from 'next';
import { useRouter } from 'next/router';
import { AnimatePresence } from 'framer-motion';
import 'react-phone-number-input/style.css';
import { useTheme } from '../../../../components/ThemeProvider';
import { fetchApi, getBackendUrl } from '../../../../lib/api';
import 'react-datepicker/dist/react-datepicker.css';
import { normalizeCustomerExperience, takesOnlinePayments } from '@yq/shared';
import { LocationStep } from '../../../../components/booking/LocationStep';
import { ServiceStep } from '../../../../components/booking/ServiceStep';
import {
  SlotAndDetailsStep,
  type ServiceBookingDetails,
} from '../../../../components/booking/SlotAndDetailsStep';
import { joinNews, useNewsOffer } from '@/components/news/NewsOptIn';
import { ContactStep, CUSTOMER_PROFILE_STORAGE_KEY } from '../../../../components/booking/ContactStep';
import { BookingErrorBoundary } from '../../../../components/booking/BookingErrorBoundary';
import {
  CustomerPortalShell,
  StepProgressBar,
} from '../../../../components/customer/CustomerPortalShell';
import { shouldAutoTriggerJoin } from '../../../../lib/booking-auto-trigger';
import { ssrFetch } from '../../../../lib/ssr-fetch';
import { DEFAULT_BRAND_COLOR } from '../../../../lib/brand-theme';
import { getMinOnlineThreshold } from '../../../../lib/currency';
import { customerTax } from '../../../../lib/tax-defaults';
import { taxLabel } from '../../../../lib/tax-label';
import { buildTenantPortalPath } from '../../../../lib/portal-routes';
import { trackPortalEvent } from '../../../../lib/portal-telemetry';
import { slugify } from '../../../../lib/utils';
import { CouldNotLoadPage } from '@/components/customer/CouldNotLoad';
import { countryForZone, detectCountryCode, getInitialCountryIso } from '../../../../lib/country-codes';
import { useSlotAvailability } from '@/hooks/useSlotAvailability';
import type { BookingService as Service, BookingQueue as Queue } from '../../../../components/booking/types';
import { ConfirmStep } from '../../../../components/booking/ConfirmStep';

interface TenantPortalProps {
  tenant: AnyFixMe;
  services: Service[];
  queues: Queue[];
  error?: string;
  ipCountry?: string;
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  const { subdomain } = context.params as { subdomain: string };
  try {
    const tenantRes = await ssrFetch(context.req, `/tenant/public/${subdomain}`);
    if (!tenantRes.ok) return tenantRes.status === 404 ? { notFound: true } : { props: { tenant: null, services: [], queues: [], error: 'unreachable' } };
    const tenant = await tenantRes.json();

    const [servicesRes, queuesRes] = await Promise.all([
      ssrFetch(context.req, `/service/public/tenant/${tenant.id}`),
      ssrFetch(context.req, `/queue/public/tenant/${tenant.id}`),
    ]);

    // An empty list would read as "nothing to book here".
    if (!servicesRes.ok) throw new Error(`The services answered ${servicesRes.status}`);
    const servicesRaw: Service[] = await servicesRes.json();
    const services: Service[] = servicesRaw.filter(
      (s: AnyFixMe) => !s.isArchived && s.name !== 'Archived Services' && !s.name?.toLowerCase()?.includes('archived services')
    );
    const queues: Queue[] = queuesRes.ok ? await queuesRes.json() : [];

    const ipCountry = context.req.headers['x-vercel-ip-country'] as string || null;

    return { props: { tenant, services, queues, ipCountry } };
  } catch {
    return { props: { tenant: null, services: [], queues: [], error: 'unreachable', ipCountry: null } };
  }
};

export default function TenantBooking({ tenant, services, queues: _queues, error, ipCountry }: TenantPortalProps) {
  const language = useLanguage();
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
  const newsText = useNewsOffer(tenant?.id);
  const [wantsNews, setWantsNews] = useState(false);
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
  const [serviceDetails, setServiceDetails] = useState<Record<string, ServiceBookingDetails>>({});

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
        (async () => {
          try {
            const savedVisits = JSON.parse(savedVisitsStr);
            await fetchApi('/tenant-payments/public/paystack/verify', {
              method: 'POST',
              body: JSON.stringify({ reference: pRef }),
            }).catch((err) => console.warn('Paystack return verify err:', err));
            sessionStorage.removeItem('qmova_pending_visits');
            redirectToStatus(savedVisits);
          } catch (e) {
            console.error('Error handling Paystack redirect return:', e);
          }
        })();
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

  const {
    providers: availableProviders,
    availableDatesMap,
    loadingDates,
    datesError,
    fetchAvailableDates,
    slots: availableSlots,
    loadingSlots,
    slotsError,
    fetchSlotsForSelection,
  } = useSlotAvailability({
    baseUrl: getBackendUrl(),
    tenantId: tenant?.id,
    service: currentService,
    joinMode: currentDetails.joinMode,
    selectedDate: currentDetails.selectedDate,
    providerId: currentDetails.providerId,
  });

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

  // One service at this branch: it is already chosen, so the first tap is "Continue".
  useEffect(() => {
    if (step !== 2) return;
    const here = services.filter((x: AnyFixMe) => !x.isArchived && (!x.locationId || x.locationId === selectedLocationId));
    if (here.length === 1) queueMicrotask(() => setSelectedServiceIds((prev) => (prev.length ? prev : [here[0].id])));
  }, [step, services, selectedLocationId]);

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
      // That booking is given up. Whoever comes back finds their choices at the
      // last step, not a payment for a cancelled booking.
      try {
        const key = `booking_state_${tenant?.id}`;
        const saved = JSON.parse(sessionStorage.getItem(key) || 'null');
        if (saved) {
          sessionStorage.setItem(
            key,
            JSON.stringify({ ...saved, step: 4, createdVisits: [], idempotencyKey: generateIdempotencyKey() }),
          );
        }
      } catch {
        // Without storage there is nothing to come back to.
      }
    };
    // The browser can also bring the page back exactly as it was left.
    const handleReturn = (e: PageTransitionEvent) => {
      if (!e.persisted || isNavigatingToStatusRef.current || isRedirectingToGatewayRef.current) return;
      resetIdempotencyKey();
      setCreatedVisits([]);
      setStep(4);
    };

    window.addEventListener('pageshow', handleReturn);
    window.addEventListener('pagehide', handleUnload);
    return () => {
      window.removeEventListener('pageshow', handleReturn);
      window.removeEventListener('pagehide', handleUnload);
    };
  }, [step, createdVisits, baseUrl, idempotencyKey, tenant?.id, generateIdempotencyKey, resetIdempotencyKey]);

  const toggleService = (id: string) => {
    setSelectedServiceIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleNextStepLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLocationId) return setErrorMsg(tr('Please select a location.'));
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
    if (selectedServiceIds.length === 0) return setErrorMsg(tr('Please select at least one service.'));
    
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
      return setErrorMsg(
        lineNotice(currentService?.queues?.[0]?.closedBecause) ??
          tr('This service is currently unavailable for online booking or walk-in queue join.'),
      );
    }
    
    if (currentDetails.joinMode === 'appointment' && !currentDetails.selectedSlot) {
      return setErrorMsg(tr('Please select a time slot.'));
    }
    
    const activeQueues = currentService?.queues?.filter(q => q.status === 'ACTIVE') || [];
    if (activeQueues.length > 1 && !currentDetails.queueId) {
      return setErrorMsg(tr('Please select a queue.'));
    }

    for (const field of formConfig) {
      if (field.required && !currentDetails.responses[field.id]) {
        return setErrorMsg(tr('Please fill in: {label}', { label: field.label }));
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
      setErrorMsg(lineNotice(err.message) ?? (err.message || tr('Something went wrong.')));
      setLoading(false);
    }
  };

  // Armed once per entry to step 5; disarmed the moment it fires, so an error
  // never restarts the sequence by itself (the customer taps "Try again").
  const autoTriggerArmedRef = useRef(false);
  useEffect(() => {
    autoTriggerArmedRef.current = step === 5;
  }, [step]);

  useEffect(() => {
    if (
      shouldAutoTriggerJoin({
        step,
        armed: autoTriggerArmedRef.current,
        otpSent,
        loading,
      })
    ) {
      autoTriggerArmedRef.current = false;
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
                // "Mileage" and "Package" are not somebody's age.
                if (/(^|_)age(_|$)/.test(normalized)) {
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
          accompanyingGuests: services.find((x) => x.id === sid)?.asksPartySize ? accompanyingGuests : 0,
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
      if (!data) throw new Error(tr('Failed to complete booking.'));
      if (wantsNews && email.trim() && Array.isArray(data)) void joinNews(data[0]?.accessToken, 'BOOKING', email.trim());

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

      // Only now: after a failure the choices have to survive a reload.
      if (tenant?.id) sessionStorage.removeItem(`booking_state_${tenant.id}`);
      sessionStorage.removeItem('bookingState');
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
              displayTime: formatBranchTime(typeof slot === 'string' ? slot : slot.time, tenant?.locations?.find((l: AnyFixMe) => l.id === selectedLocationId)?.timezone),
            }));
          setSlotCollisionOptions(openAlts);
        }
        setCurrentServiceIndex(targetIdx);
        setOtpSent(false);
        setOtp('');
        setStep(3);
        setErrorMsg(
          msg || tr('That time slot was just booked by someone else. Please pick an open time below.'),
        );
        setLoading(false);
        return;
      }

      setErrorMsg(lineNotice(msg) ?? (msg || tr('Failed to complete booking.')));
      setLoading(false);
    }
    // Loading stays true on success to wait for router.push
  };

  const selectedLocationObj = tenant?.locations?.find((l: AnyFixMe) => l.id === selectedLocationId);
  // Four logical screens: 1 branch+service, 2 time, 3 contact, 4 confirm
  // (review, then payment or OTP only when needed).
  const bookingProgressSteps = React.useMemo(() => {
    const multiBranch = !isDirectLocation && (tenant?.locations?.length || 0) > 1;
    return [
      { id: 'service', label: multiBranch ? tr('Branch & Service') : tr('Service') },
      { id: 'details', label: tr('Time') },
      { id: 'contact', label: tr('Your Details') },
      { id: 'review', label: tr('Confirm') },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the labels follow the language
  }, [isDirectLocation, tenant?.locations?.length, language]);

  const currentProgressIndex = React.useMemo(() => {
    const mapStep = step <= 2 ? 'service' : step === 3 ? 'details' : step === 3.5 ? 'contact' : 'review';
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
  const asksPartySize = services.some((x) => selectedServiceIds.includes(x.id) && x.asksPartySize);
  const checkoutSummary = React.useMemo(() => {
    const firstSvc = services.find((x) => selectedServiceIds.includes(x.id));
    const bookingCurrency =
      (firstSvc as AnyFixMe)?.priceCurrency || (firstSvc as AnyFixMe)?.currency || tenant?.currency || 'ZAR';

    let grossServicesCents = 0;
    let prepaySubtotalCents = 0;
    let menuSubtotalCents = 0;

    selectedServiceIds.forEach((sid) => {
      const s = services.find((x) => x.id === sid);
      const base = s && (s as AnyFixMe).basePrice ? parseFloat(String((s as AnyFixMe).basePrice)) : 0;
      const menuSum = serviceDetails[sid]?.menuTotal || 0;
      const people = s?.asksPartySize ? 1 + accompanyingGuests : 1;
      const lineTotal = base * people + menuSum;
      grossServicesCents += lineTotal;
      menuSubtotalCents += menuSum;

      const flow = (s as AnyFixMe)?.serviceFlow;
      const isBookingPay = flow?.isActive
        ? flow.paymentTiming === 'BOOKING'
        : (s as AnyFixMe)?.paymentMode === 'PREPAY';
      if (isBookingPay || menuSum > 0) {
        prepaySubtotalCents += (isBookingPay ? base * people : 0) + menuSum;
      }
    });

    const { taxRate, isTaxInclusive } = customerTax(tenant?.taxConfig);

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

    const isTenantGatewayConfigured = takesOnlinePayments(tenant?.paymentAccount);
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
      });

    return {
      currency: bookingCurrency,
      menuSubtotalCents,
      taxRate,
      isTaxInclusive,
      taxLabel: taxLabel(tenant?.taxConfig),
      gross,
      dueNow,
      minOnlineThreshold,
      isOnlineBooking,
      isOnlineViable,
      allowsPayAtCounter,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the tax label follows the language
  }, [services, selectedServiceIds, tenant, accompanyingGuests, serviceDetails, language]);

  if (tenant?.isPaused) {
    return (
      <CustomerPortalShell tenant={tenant} title={tr('{name} | Services Paused', { name: tenant?.name || tr('Portal') })} mode="minimal" maxWidth="sm">
        <div className="bg-card border border-border rounded-xl p-8 max-w-sm w-full text-center shadow-sm">
          <div className="w-16 h-16 bg-danger-soft text-danger rounded-full flex items-center justify-center mx-auto mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <h1 className="text-xl font-bold mb-2 text-on-surface">{tr('Services Paused')}</h1>
          <p className="text-on-surface-variant mb-6">{tr('The services for {name} are currently paused. Please check back later.', { name: tenant?.name })}</p>
          <div className="text-sm text-on-surface-variant">{tr('If you are the owner, please renew your subscription in the dashboard.')}</div>
        </div>
      </CustomerPortalShell>
    );
  }

  if (error) return <CouldNotLoadPage />;

  if (!tenant || regionBlocked) {
    return (
      <CustomerPortalShell tenant={tenant} title={tr('Booking Unavailable')} mode="minimal" maxWidth="sm">
        <div className="bg-card border border-border rounded-xl p-8 max-w-sm w-full text-center shadow-sm">
          <h1 className="text-xl font-bold mb-2 text-on-surface">{tr('Unavailable')}</h1>
          <p className="text-on-surface-variant">{regionBlocked ? tr('Bookings are not currently available in your region.') : tr('This portal is unavailable.')}</p>
        </div>
      </CustomerPortalShell>
    );
  }

  return (
    <CustomerPortalShell
      title={tr('{name} | Book an Appointment', { name: tenant.name })}
      description={tr('Book an appointment or join the queue at {name}.', { name: tenant.name })}
      tenant={tenant}
      subtitle={selectedLocationObj?.name}
      onBack={!isFirstStep && step < 5 ? handleBack : undefined}
      lookupHref={lookupStatusUrl}
      maxWidth="md"
      hasStickyFooter={step === 1 || step === 2 || step === 3 || step === 3.5 || step === 4}
    >
      <Head>
        <meta property="og:title" content={tr('{name} | Book an Appointment', { name: tenant.name })} />
        <meta property="og:description" content={tr('Book an appointment or join the queue at {name}.', { name: tenant.name })} />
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
                    : `https://${tenant.subdomain || tenant.id}.${process.env.NEXT_PUBLIC_DOMAIN_BASE || 'qmova.yqbuddy.com'}`
              }/booking`,
              "telephone": tenant.phone || tenant.customerCareNumber || undefined,
              "description": `Book an appointment or join the waitlist at ${tenant.name}. Services include ${services.map(s => s.name).join(', ')}.`
            }).replace(/</g, '\\u003c')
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
              // Branch is changed from the service screen's back button.
              if (target === 'service') goToStep(2);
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
              welcome={isDirectLocation ? customerExp?.portal : null}
              errorMsg={errorMsg}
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
              newsText={newsText}
              wantsNews={wantsNews}
              setWantsNews={setWantsNews}
              accompanyingGuests={accompanyingGuests}
              setAccompanyingGuests={setAccompanyingGuests}
              showGuestCount={asksPartySize}
              defaultCountry={countryForZone(selectedLocationObj?.timezone) ?? defaultCountry}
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
                  setErrorMsg(tr('Please enter your full name.'));
                  return;
                }
                if (!phone?.trim() && !email?.trim()) {
                  setErrorMsg(tr('Please provide a WhatsApp number or email address so we can send your ticket.'));
                  return;
                }
                if (email.trim() && (!email.includes('@') || !email.includes('.'))) {
                  setErrorMsg(tr('Please enter a valid email address'));
                  return;
                }
                for (const gf of customerExp.globalIntakeForm || []) {
                  const k = (gf.id || gf.label || '').toLowerCase();
                  if (k === 'name' || k === 'full_name' || k === 'phone' || k === 'mobile' || k === 'email') continue;
                  if (gf.required && !globalResponses[gf.id]) {
                    setErrorMsg(tr('Please fill in: {label}', { label: gf.label }));
                    return;
                  }
                }
                setErrorMsg('');
                goToStep(4);
              }}
              onBack={handleBack}
            />
          )}

          {/* Screen 4: Confirm (review, then payment or OTP when needed) */}
          {(step === 4 || step === 4.5 || step === 5) && (
            <ConfirmStep
              key="confirm"
              accompanyingGuests={accompanyingGuests}
              checkoutSummary={checkoutSummary}
              createdVisits={createdVisits}
              email={email}
              name={name}
              errorMsg={errorMsg}
              handleBack={handleBack}
              handleConfirm={handleConfirm}
              isNavigatingToStatusRef={isNavigatingToStatusRef}
              isRedirectingToGatewayRef={isRedirectingToGatewayRef}
              loading={loading}
              otp={otp}
              otpChannel={otpChannel}
              otpCooldown={otpCooldown}
              otpSent={otpSent}
              phone={phone}
              primaryColor={primaryColor}
              redirectToStatus={redirectToStatus}
              resetIdempotencyKey={resetIdempotencyKey}
              resolvedTheme={resolvedTheme}
              selectedLocationObj={selectedLocationObj}
              selectedServiceIds={selectedServiceIds}
              serviceDetails={serviceDetails}
              services={services}
              setCreatedVisits={setCreatedVisits}
              setErrorMsg={setErrorMsg}
              setIsPayAtCounter={setIsPayAtCounter}
              setLoading={setLoading}
              setOtp={setOtp}
              setOtpSent={setOtpSent}
              setStep={setStep}
              step={step}
              submitJoin={submitJoin}
              tenant={tenant}
              triggerJoinSequence={triggerJoinSequence}
              idempotencyKey={idempotencyKey}
            />
          )}
        </AnimatePresence>
        </BookingErrorBoundary>
      </div>
    </CustomerPortalShell>
  );
}
