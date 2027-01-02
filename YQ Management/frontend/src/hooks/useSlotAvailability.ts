import { useCallback, useEffect, useMemo, useRef, useState } from 'react';


export interface SlotAvailabilityInput {
  baseUrl: string;
  tenantId?: string;
  service?: { id: string; allowProviderSelection?: boolean | null } | null;
  joinMode?: string;
  selectedDate?: string;
  providerId?: string;
}

const ANY_PROVIDER = 'any';

/** Cache key the booking step reads: `${serviceId}-${month}-${year}`. */
export function monthCacheKey(serviceId: string, date: Date): string {
  return `${serviceId}-${date.getMonth() + 1}-${date.getFullYear()}`;
}

/** Query suffix for provider-aware lookups (empty when no provider). */
export function providerQuery(providerId?: string): string {
  return providerId ? `&providerId=${encodeURIComponent(providerId)}` : '';
}

/**
 * Open dates, time slots and providers for the booking funnel. Dates are
 * cached per provider so switching provider never shows another provider's
 * days; the exposed map keeps the `${serviceId}-${m}-${y}` keys.
 */
export function useSlotAvailability({
  baseUrl,
  tenantId,
  service,
  joinMode,
  selectedDate,
  providerId,
}: SlotAvailabilityInput) {
  const serviceId = service?.id;
  const providerKey = providerId || ANY_PROVIDER;

  const [providers, setProviders] = useState<Record<string, AnyFixMe[]>>({});
  const [slots, setSlots] = useState<Record<string, AnyFixMe[]>>({});
  const [loadingSlots, setLoadingSlots] = useState<Record<string, boolean>>({});
  const [slotsError, setSlotsError] = useState<Record<string, boolean>>({});
  const [datesByProvider, setDatesByProvider] = useState<Record<string, Record<string, string[]>>>({});
  const [loadingDates, setLoadingDates] = useState(false);
  const [datesError, setDatesError] = useState(false);

  const availableDatesMap = useMemo(
    () => datesByProvider[providerKey] || {},
    [datesByProvider, providerKey],
  );

  // Providers for the current service (and date, in appointment mode).
  useEffect(() => {
    if (!service?.allowProviderSelection || !serviceId || !tenantId) return;
    const dateParam =
      joinMode === 'appointment' && selectedDate ? `&date=${encodeURIComponent(selectedDate)}` : '';
    let current = true;
    fetch(`${baseUrl}/staff/available?tenantId=${tenantId}&serviceId=${serviceId}${dateParam}`)
      .then((res) => {
        // A failed load keeps the people already listed; it does not mean nobody is there.
        if (!res.ok) throw new Error('Could not load the team');
        return res.json();
      })
      .then((data) => current && setProviders((prev) => ({ ...prev, [serviceId]: Array.isArray(data) ? data : [] })))
      .catch(console.error);
    return () => {
      current = false;
    };
  }, [service?.allowProviderSelection, serviceId, tenantId, joinMode, selectedDate, baseUrl]);

  // The latest question per service. An answer to an older one is for another day or person.
  const asked = useRef<Record<string, number>>({});

  const fetchSlotsForSelection = useCallback(
    async (sid: string, dateStr: string, pid?: string): Promise<AnyFixMe[]> => {
      if (!sid || !dateStr) return [];
      const turn = (asked.current[sid] ?? 0) + 1;
      asked.current[sid] = turn;
      const current = () => asked.current[sid] === turn;
      setLoadingSlots((p) => ({ ...p, [sid]: true }));
      setSlotsError((p) => ({ ...p, [sid]: false }));
      try {
        const res = await fetch(
          `${baseUrl}/service/${sid}/slots?date=${encodeURIComponent(dateStr)}${providerQuery(pid)}`,
        );
        if (!res.ok) throw new Error('Slots fetch failed');
        const data = await res.json();
        const safe = Array.isArray(data) ? data : [];
        if (current()) setSlots((p) => ({ ...p, [sid]: safe }));
        return safe;
      } catch {
        if (!current()) return [];
        setSlotsError((p) => ({ ...p, [sid]: true }));
        setSlots((p) => ({ ...p, [sid]: [] }));
        return [];
      } finally {
        if (current()) setLoadingSlots((p) => ({ ...p, [sid]: false }));
      }
    },
    [baseUrl],
  );

  // Slots follow the selected date and provider.
  useEffect(() => {
    if (!serviceId || !selectedDate || joinMode !== 'appointment') return;
    queueMicrotask(() => {
      void fetchSlotsForSelection(serviceId, selectedDate, providerId);
    });
  }, [serviceId, selectedDate, providerId, joinMode, fetchSlotsForSelection]);

  const fetchAvailableDates = useCallback(
    async (sid: string, date: Date, forceRefresh = false) => {
      const key = monthCacheKey(sid, date);
      if (!forceRefresh && datesByProvider[providerKey]?.[key]) return;

      setLoadingDates(true);
      setDatesError(false);
      try {
        const res = await fetch(
          `${baseUrl}/service/${sid}/available-dates?month=${date.getMonth() + 1}&year=${date.getFullYear()}${providerQuery(providerId)}`,
        );
        if (!res.ok) throw new Error('Failed to fetch available dates');
        const dates = await res.json();
        setDatesByProvider((prev) => ({
          ...prev,
          [providerKey]: { ...(prev[providerKey] || {}), [key]: Array.isArray(dates) ? dates : [] },
        }));
      } catch (e) {
        console.error('Failed to fetch available dates', e);
        setDatesError(true);
      } finally {
        setLoadingDates(false);
      }
    },
    [datesByProvider, providerKey, providerId, baseUrl],
  );

  // Current + next month (so the 14-day strip crosses month boundaries);
  // re-runs when the provider changes.
  useEffect(() => {
    if (!serviceId || joinMode !== 'appointment') return;
    const today = new Date();
    const initDate = selectedDate ? new Date(`${selectedDate}T12:00:00`) : today;
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    queueMicrotask(() => {
      void fetchAvailableDates(serviceId, initDate);
      void fetchAvailableDates(serviceId, nextMonth);
    });
    // Only on service/mode/provider change; month paging calls fetchAvailableDates directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId, joinMode, providerKey]);

  return {
    providers,
    availableDatesMap,
    loadingDates,
    datesError,
    fetchAvailableDates,
    slots,
    loadingSlots,
    slotsError,
    fetchSlotsForSelection,
  };
}
