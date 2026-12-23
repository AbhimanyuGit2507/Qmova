import { tr } from '@/lib/i18n';
import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Compass, Loader2, MapPin, Navigation, Search } from 'lucide-react';
import { formatDistanceKm, haversineKm, type CustomerExperienceConfig } from '@yq/shared';
import { Badge, Button, ChoiceCard, EmptyState, Input, Notice } from '@/components/ui';
import { PortalStickyFooter } from '../customer/CustomerPortalShell';

interface LocationStepProps {
  tenant: AnyFixMe;
  selectedLocationId: string | null;
  setSelectedLocationId: (id: string) => void;
  onNext: (e: React.FormEvent) => void;
  errorMsg: string;
  primaryColor: string;
  customerExperience?: CustomerExperienceConfig | null;
  onLocationDetect?: (locationId: string) => void;
}

function isLocationOpenNow(loc: AnyFixMe): boolean | null {
  try {
    const bh = loc?.businessHours;
    if (!bh || typeof bh !== 'object') return null;
    const tz = loc.timezone || 'UTC';
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const weekday = parts.find((p) => p.type === 'weekday')?.value?.toLowerCase();
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    if (!weekday) return null;
    const dayCfg = bh[weekday] ?? bh[weekday.slice(0, 3)];
    if (!dayCfg) return null;
    if (Array.isArray(dayCfg)) {
      if (dayCfg.length === 0) return false;
      const nowMins = hour * 60 + minute;
      return dayCfg.some((slot: { start?: string; end?: string }) => {
        if (!slot.start || !slot.end) return false;
        const [sh, sm] = slot.start.split(':').map(Number);
        const [eh, em] = slot.end.split(':').map(Number);
        return nowMins >= sh * 60 + sm && nowMins <= eh * 60 + em;
      });
    }
    if (dayCfg.closed) return false;
    if (dayCfg.start && dayCfg.end) {
      const nowMins = hour * 60 + minute;
      const [sh, sm] = String(dayCfg.start).split(':').map(Number);
      const [eh, em] = String(dayCfg.end).split(':').map(Number);
      return nowMins >= sh * 60 + sm && nowMins <= eh * 60 + em;
    }
    return null;
  } catch {
    return null;
  }
}

export const LocationStep: React.FC<LocationStepProps> = ({
  tenant,
  selectedLocationId,
  setSelectedLocationId,
  onNext,
  errorMsg,
  primaryColor,
  customerExperience,
  onLocationDetect,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState('');
  const [branchQuery, setBranchQuery] = useState('');

  const locations: AnyFixMe[] = useMemo(() => tenant?.locations || [], [tenant?.locations]);
  const hasAnyCoords = useMemo(
    () =>
      locations.some(
        (l) => typeof l.latitude === 'number' && typeof l.longitude === 'number',
      ),
    [locations],
  );
  const geoEnabled = customerExperience?.geolocation?.enabled !== false && hasAnyCoords;
  const autoSelectNearest = Boolean(customerExperience?.geolocation?.autoSelectNearest);

  const locationsWithDistance = useMemo(() => {
    const mapped = locations
      .filter((loc) => {
        const q = branchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
          loc.name?.toLowerCase().includes(q) ||
          loc.address?.toLowerCase().includes(q) ||
          loc.city?.toLowerCase().includes(q)
        );
      })
      .map((loc) => {
      const distanceKm =
        userCoords &&
        typeof loc.latitude === 'number' &&
        typeof loc.longitude === 'number'
          ? haversineKm(userCoords.lat, userCoords.lng, loc.latitude, loc.longitude)
          : null;
      return { loc, distanceKm, openNow: isLocationOpenNow(loc) };
    });
    if (userCoords) {
      mapped.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    }
    return mapped;
  }, [locations, userCoords, branchQuery]);

  const selectedEntry = useMemo(
    () => locationsWithDistance.find((item) => item.loc.id === selectedLocationId),
    [locationsWithDistance, selectedLocationId],
  );

  const detectNearest = (autoSelect = true) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoMessage(tr('Location services are unavailable in this browser.'));
      return;
    }
    setLocating(true);
    setGeoMessage('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(coords);
        setLocating(false);

        const nearest = [...locations]
          .filter((l) => typeof l.latitude === 'number' && typeof l.longitude === 'number')
          .sort(
            (a, b) =>
              haversineKm(coords.lat, coords.lng, a.latitude, a.longitude) -
              haversineKm(coords.lat, coords.lng, b.latitude, b.longitude),
          )[0];

        if (nearest) {
          const dist = haversineKm(coords.lat, coords.lng, nearest.latitude, nearest.longitude);
          if (autoSelect) {
            setSelectedLocationId(nearest.id);
            onLocationDetect?.(nearest.id);
          }
          setGeoMessage(tr('Sorted by distance — nearest branch: {name} ({amount})', { name: nearest.name, amount: formatDistanceKm(dist) }));
        }
      },
      () => {
        setLocating(false);
        setGeoMessage(tr('Location permission denied. Pick your preferred branch below.'));
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 },
    );
  };

  useEffect(() => {
    if (
      geoEnabled &&
      autoSelectNearest &&
      !selectedLocationId &&
      typeof navigator !== 'undefined' &&
      'permissions' in navigator
    ) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (res.state === 'granted') detectNearest(true);
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoEnabled, autoSelectNearest]);

  const welcomeTitle =
    customerExperience?.portal?.welcomeTitle?.trim() || tr('Welcome to {name}', { name: tenant.name });
  const welcomeMessage =
    customerExperience?.portal?.welcomeMessage?.trim() ||
    tr('Select a branch below to view live wait times and book your visit.');

  return (
    <motion.div
      key="step1"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="flex-1 space-y-5"
    >
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
          {welcomeTitle}
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant">{welcomeMessage}</p>
      </div>

      {geoEnabled && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: `var(--brand-soft, color-mix(in oklab, ${primaryColor} 12%, transparent))`,
                color: `var(--brand-ink, ${primaryColor})`,
              }}
            >
              <Compass className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-on-surface">
                {userCoords ? tr('Distance sorting active') : tr('Find closest branch')}
              </p>
              <p
                aria-live="polite"
                className="truncate text-[11px] text-on-surface-variant"
              >
                {geoMessage || tr('Automatically sort locations by travel distance')}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="touch"
            onClick={() => detectNearest(true)}
            disabled={locating}
            className="px-3.5 shrink-0"
          >
            {locating ? (
              <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <Navigation
                className="size-4"
                style={{ color: `var(--brand-ink, ${primaryColor})` }}
                aria-hidden="true"
              />
            )}
            <span>{locating ? tr('Locating...') : userCoords ? tr('Refresh GPS') : tr('Use My Location')}</span>
          </Button>
        </div>
      )}

      {locations.length > 4 && (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={branchQuery}
            onChange={(e) => setBranchQuery(e.target.value)}
            placeholder={tr('Search branch or city')}
            aria-label={tr('Search branch or city')}
            className="pl-10 min-h-11 text-base sm:text-sm"
          />
        </div>
      )}

      <form id="location-step-form" onSubmit={onNext} className="space-y-5">
        <fieldset className="space-y-3">
          <legend className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            {tr('Available Branches ({count})', { count: locationsWithDistance.length })}
          </legend>
          {locationsWithDistance.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card">
              <EmptyState
                title={tr('No matching branch found')}
                description={tr('Try clearing your search filter to see all locations.')}
              />
            </div>
          ) : (
            locationsWithDistance.map(({ loc, distanceKm, openNow }) => (
              <ChoiceCard
                key={loc.id}
                type="radio"
                name="location"
                checked={selectedLocationId === loc.id}
                onChange={() => setSelectedLocationId(loc.id)}
                accentColor={primaryColor}
                className="min-h-[68px]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-bold text-on-surface">{loc.name}</p>
                      {openNow === true && (
                        <Badge tone="success" size="sm">
                          {tr('Open now')}
                        </Badge>
                      )}
                      {openNow === false && (
                        <Badge tone="neutral" size="sm">
                          {tr('Closed now')}
                        </Badge>
                      )}
                    </div>
                    {(loc.address || loc.city) && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs sm:text-sm text-on-surface-variant">
                        <MapPin className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
                        <span>{[loc.address, loc.city].filter(Boolean).join(', ')}</span>
                      </p>
                    )}
                  </div>
                  {distanceKm !== null && (
                    <Badge tone="info" size="sm" className="font-mono shrink-0">
                      {formatDistanceKm(distanceKm)}
                    </Badge>
                  )}
                </div>
              </ChoiceCard>
            ))
          )}
        </fieldset>

        {selectedEntry?.openNow === false && (
          <Notice tone="warning">
            {tr('This branch appears closed right now. Walk-in check-in may be paused until opening hours, though scheduled appointments remain available.')}
          </Notice>
        )}

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        <PortalStickyFooter>
          <Button
            type="submit"
            size="lg"
            block
            disabled={!selectedLocationId}
            className="min-h-12 text-base font-bold"
            style={{
              backgroundColor: 'var(--brand)',
              color: 'var(--brand-fg)',
            }}
          >
            {tr('Continue to Services')}
          </Button>
        </PortalStickyFooter>
      </form>
    </motion.div>
  );
};
