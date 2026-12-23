import { getLocale, tr, useLanguage } from '@/lib/i18n';
import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import DatePicker from 'react-datepicker';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Minus,
  Plus,
  RefreshCw,
  Sunrise,
  Sun,
  Moon,
  UserCheck,
  Utensils,
} from 'lucide-react';
import { Badge, Button, ChoiceCard, Input, Notice, Skeleton } from '@/components/ui';
import { formatMinorCurrency } from '@/lib/currency';
import { DEFAULT_BRAND_COLOR } from '@/lib/brand-theme';
import { PortalStickyFooter } from '../customer/CustomerPortalShell';

export interface ServiceBookingDetails {
  joinMode: 'immediate' | 'appointment';
  selectedDate: string;
  selectedSlot: string;
  providerId?: string;
  queueId?: string;
  responses: Record<string, AnyFixMe>;
  orderSelections?: Record<string, number>;
  selectedItems?: Array<AnyFixMe>;
  menuTotal?: number;
}

export interface SlotItem {
  time: string;
  available: boolean;
  localTime?: string;
  displayTime?: string;
}

interface SlotAndDetailsStepProps {
  service: AnyFixMe;
  serviceIndex: number;
  totalServices: number;
  tenantCurrency?: string;
  branchTimezone?: string;
  details: ServiceBookingDetails;
  onUpdateDetails: (updates: Partial<ServiceBookingDetails>) => void;
  providers: AnyFixMe[];
  availableDatesMap: Record<string, string[]>;
  loadingDates: boolean;
  datesError: boolean;
  onFetchDatesForMonth: (serviceId: string, date: Date) => void;
  onRetryDates: () => void;
  slots: Array<string | SlotItem>;
  loadingSlots: boolean;
  slotsError: boolean;
  onRetrySlots: () => void;
  slotCollisionOptions?: Array<{ time: string; displayTime: string }>;
  onSelectCollisionSlot?: (iso: string) => void;
  walkInAllowed: boolean;
  formConfig: AnyFixMe[];
  errorMsg: string;
  onSubmit: (e: React.FormEvent) => void;
  onBack: () => void;
}

function addMinutesToLocalHHMM(localHHMM: string, durationMins: number): string | null {
  const parts = localHHMM.split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  const total = parts[0] * 60 + parts[1] + durationMins;
  const hh = Math.floor((total % 1440) / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function getHourFromSlot(slot: string | SlotItem, timeZone?: string): number {
  if (typeof slot === 'object' && slot.localTime) {
    const h = parseInt(slot.localTime.split(':')[0] || '', 10);
    if (!Number.isNaN(h)) return h;
  }
  const timeStr = typeof slot === 'string' ? slot : slot.time;
  const d = new Date(timeStr);
  if (Number.isNaN(d.getTime())) return 12;
  try {
    const hStr = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      hour12: false,
      timeZone: timeZone || undefined,
    }).format(d);
    const parsed = parseInt(hStr, 10);
    return Number.isNaN(parsed) ? d.getHours() : parsed % 24;
  } catch {
    return d.getHours();
  }
}

function formatSlotChipLabel(
  slot: string | SlotItem,
  durationMins?: number,
  timeZone?: string,
): string {
  const timeStr = typeof slot === 'string' ? slot : slot.time;
  let startText = '';
  let local24 = typeof slot === 'object' ? slot.localTime : undefined;

  if (typeof slot === 'object' && slot.localTime) {
    startText = slot.localTime;
  } else {
    const d = new Date(timeStr);
    if (!Number.isNaN(d.getTime())) {
      try {
        startText = new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: timeZone || undefined,
        }).format(d);
        local24 = startText;
      } catch {
        startText = d.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
      }
    }
  }

  if (durationMins && durationMins > 0 && local24) {
    const end24 = addMinutesToLocalHHMM(local24, durationMins);
    if (end24) return `${startText}–${end24}`;
  }
  if (typeof slot === 'object' && slot.displayTime) {
    return slot.displayTime;
  }
  return startText || timeStr;
}

export const SlotAndDetailsStep: React.FC<SlotAndDetailsStepProps> = ({
  service,
  serviceIndex,
  totalServices,
  tenantCurrency,
  branchTimezone,
  details,
  onUpdateDetails,
  providers,
  availableDatesMap,
  loadingDates,
  datesError,
  onFetchDatesForMonth,
  onRetryDates,
  slots,
  loadingSlots,
  slotsError,
  onRetrySlots,
  slotCollisionOptions = [],
  onSelectCollisionSlot,
  walkInAllowed,
  formConfig,
  errorMsg,
  onSubmit,
  onBack,
}) => {
  const language = useLanguage();
  const prefersReducedMotion = useReducedMotion();
  const [menuCategoryByService, setMenuCategoryByService] = useState<Record<string, string>>({});
  const [calendarModeByService, setCalendarModeByService] = useState<Record<string, boolean>>({});

  const selectedMenuCategory = menuCategoryByService[service.id] || 'ALL';
  const setSelectedMenuCategory = (cat: string) =>
    setMenuCategoryByService((prev) => ({ ...prev, [service.id]: cat }));

  const showFullMonthCalendar =
    calendarModeByService[service.id] ?? service.dateSelectionType === 'calendar';
  const setShowFullMonthCalendar = (updater: (prev: boolean) => boolean) =>
    setCalendarModeByService((prev) => {
      const cur = prev[service.id] ?? service.dateSelectionType === 'calendar';
      return { ...prev, [service.id]: updater(cur) };
    });

  const serviceCurrency = service?.priceCurrency || service?.currency || tenantCurrency || 'ZAR';
  const basePriceCents = Number(service?.basePrice || 0);
  const activeQueues: AnyFixMe[] = useMemo(
    () => (service.queues || []).filter((q: AnyFixMe) => q.status === 'ACTIVE'),
    [service.queues],
  );

  const horizonDates = useMemo(() => {
    const maxDays = Math.min(Math.max(Number(service.maxDaysInAdvance) || 30, 14), 60);
    const list: Date[] = [];
    const base = new Date();
    for (let i = 0; i < (showFullMonthCalendar ? maxDays : Math.min(maxDays, 14)); i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      list.push(d);
    }
    return list;
  }, [service.maxDaysInAdvance, showFullMonthCalendar]);

  const hasLoadedCurrentMonth = useMemo(() => {
    if (!service.id) return false;
    const prefix = `${service.id}-`;
    return Object.keys(availableDatesMap).some((k) => k.startsWith(prefix));
  }, [availableDatesMap, service.id]);

  // Auto-select earliest available day when in appointment mode with no date picked yet
  useEffect(() => {
    if (details.joinMode !== 'appointment' || details.selectedDate || !service?.id) return;
    const today = new Date();
    const m = today.getMonth() + 1;
    const y = today.getFullYear();
    const curKey = `${service.id}-${m}-${y}`;
    const nextMonth = new Date(y, m, 1);
    const nextKey = `${service.id}-${nextMonth.getMonth() + 1}-${nextMonth.getFullYear()}`;
    const merged = [
      ...(availableDatesMap[curKey] || []),
      ...(availableDatesMap[nextKey] || []),
    ].sort();
    if (merged.length > 0) {
      onUpdateDetails({ selectedDate: merged[0], selectedSlot: '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [details.joinMode, details.selectedDate, availableDatesMap, service?.id]);

  const groupedSlots = useMemo(() => {
    const morning: Array<string | SlotItem> = [];
    const afternoon: Array<string | SlotItem> = [];
    const evening: Array<string | SlotItem> = [];
    for (const s of slots || []) {
      const h = getHourFromSlot(s, branchTimezone);
      if (h < 12) morning.push(s);
      else if (h < 17) afternoon.push(s);
      else evening.push(s);
    }
    return [
      { key: 'morning', label: tr('Morning'), icon: Sunrise, items: morning },
      { key: 'afternoon', label: tr('Afternoon'), icon: Sun, items: afternoon },
      { key: 'evening', label: tr('Evening'), icon: Moon, items: evening },
    ].filter((g) => g.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the labels follow the language
  }, [slots, branchTimezone, language]);

  const handleUpdateItemQty = (item: AnyFixMe, delta: number) => {
    const allItems = service?.catalog?.items || [];
    const curSelections = { ...(details.orderSelections || {}) };
    const prevQty = curSelections[item.id] || 0;
    const newQty = Math.max(0, Math.min(item.maxQty || 20, prevQty + delta));
    if (newQty > 0) curSelections[item.id] = newQty;
    else delete curSelections[item.id];

    const selectedList = allItems
      .filter((i: AnyFixMe) => (curSelections[i.id] || 0) > 0)
      .map((i: AnyFixMe) => ({
        id: i.id,
        itemId: i.id,
        name: i.name,
        category: i.category,
        unitPrice: i.unitPrice || 0,
        price: i.unitPrice || 0,
        qty: curSelections[i.id],
        lineTotal: (i.unitPrice || 0) * curSelections[i.id],
      }));

    const menuTotal = selectedList.reduce((acc: number, it: AnyFixMe) => acc + it.lineTotal, 0);
    onUpdateDetails({
      orderSelections: curSelections,
      selectedItems: selectedList,
      menuTotal,
    });
  };

  const catalogCategories: string[] = useMemo(() => {
    const items = service.catalog?.items || [];
    return Array.from(new Set(items.map((i: AnyFixMe) => i.category || 'General')));
  }, [service.catalog?.items]);

  const filteredCatalogItems = useMemo(() => {
    const items = service.catalog?.items || [];
    if (selectedMenuCategory === 'ALL') return items;
    return items.filter((i: AnyFixMe) => (i.category || 'General') === selectedMenuCategory);
  }, [service.catalog?.items, selectedMenuCategory]);

  return (
    <motion.div
      key={`step3-${service.id}-${serviceIndex}`}
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="space-y-5 flex-1"
    >
      <div className="space-y-1">
        {totalServices > 1 && (
          <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant font-mono">
            {tr('Service {serviceIndex} of {totalServices}', { serviceIndex: serviceIndex + 1, totalServices })}
          </span>
        )}
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface truncate">
            {service.name}
          </h1>
          <Badge tone={basePriceCents > 0 ? 'success' : 'neutral'} size="sm" className="font-mono shrink-0">
            {basePriceCents > 0 ? formatMinorCurrency(basePriceCents, serviceCurrency) : tr('Free')}
          </Badge>
        </div>
        {service.expectedDuration && (
          <p className="text-xs text-on-surface-variant flex items-center gap-1.5 tabular-nums">
            <Clock className="size-3.5 opacity-75" aria-hidden="true" />
            {tr('Estimated duration: ~{expectedDuration} min', { expectedDuration: service.expectedDuration })}
          </p>
        )}
      </div>

      {slotCollisionOptions.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-warning/40 bg-warning-soft p-4 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="size-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-on-surface">
              <p className="font-bold">{tr('That time slot was just taken')}</p>
              <p className="text-on-surface-variant mt-0.5">
                {tr('Pick one of these nearest open times — all your entered details are saved:')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {slotCollisionOptions.map((alt) => (
              <button
                key={alt.time}
                type="button"
                onClick={() => onSelectCollisionSlot?.(alt.time)}
                className="min-h-11 px-3.5 rounded-lg border border-warning/40 bg-card text-xs font-bold text-on-surface hover:border-primary cursor-pointer"
              >
                {alt.displayTime}
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-5">
        {/* 1. Visit Timing & Slot Picker */}
        {!service?.allowAppointments && !walkInAllowed ? (
          <Notice tone="danger">
            {tr('Walk-in queue join and online appointments are currently unavailable for this service.')}
          </Notice>
        ) : !service?.allowAppointments ? (
          <Notice tone="info">
            {tr("Walk-in queue — you'll join the live line as soon as you confirm.")}
          </Notice>
        ) : (
          <section className="rounded-xl border border-border bg-card p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                {tr('When would you like to visit?')}
              </span>
              {branchTimezone && (
                <span className="text-[11px] font-mono text-on-surface-variant">
                  {branchTimezone}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!walkInAllowed}
                onClick={() => onUpdateDetails({ joinMode: 'immediate' })}
                className={`min-h-12 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  details.joinMode === 'immediate' && walkInAllowed
                    ? 'border-transparent shadow-xs'
                    : 'border-border bg-surface-container-low text-on-surface hover:border-primary/40'
                }`}
                style={
                  details.joinMode === 'immediate' && walkInAllowed
                    ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                    : undefined
                }
              >
                {tr('Join Walk-In Now')}
                {!walkInAllowed && (
                  <span className="block text-[10px] font-normal opacity-80">
                    {service.communicationConfig?.walkInEnabled === false
                      ? tr('Appointments only')
                      : activeQueues.length === 0
                        ? tr('Queue unavailable')
                        : tr('Branch closed')}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onUpdateDetails({ joinMode: 'appointment' })}
                className={`min-h-12 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                  details.joinMode === 'appointment'
                    ? 'border-transparent shadow-xs'
                    : 'border-border bg-surface-container-low text-on-surface hover:border-primary/40'
                }`}
                style={
                  details.joinMode === 'appointment'
                    ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                    : undefined
                }
              >
                {tr('Pick Time Slot')}
              </button>
            </div>

            {details.joinMode === 'immediate' && walkInAllowed && (
              <p className="text-xs text-on-surface-variant">
                {tr('Wait too long?')}{' '}
                <button
                  type="button"
                  onClick={() => onUpdateDetails({ joinMode: 'appointment' })}
                  className="inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-2 cursor-pointer"
                  style={{ color: 'var(--brand-ink)' }}
                >
                  {tr('Book a time instead')}
                </button>
              </p>
            )}

            {details.joinMode === 'appointment' && (
              <div className="space-y-4 pt-2 border-t border-border/70">
                {/* Date Picker: 14-day horizontal mobile strip OR expandable calendar */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                    <Calendar className="size-3.5 opacity-75" aria-hidden="true" />
                    {tr('Select a date')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowFullMonthCalendar((v) => !v)}
                    className="inline-flex min-h-11 items-center gap-1 px-2 text-xs font-semibold cursor-pointer"
                    style={{ color: 'var(--brand-ink)' }}
                  >
                    <span>{showFullMonthCalendar ? tr('14-day strip') : tr('Full month')}</span>
                    {showFullMonthCalendar ? (
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {datesError ? (
                  <div className="rounded-xl border border-danger/30 bg-danger-soft p-3.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-danger">
                      {tr('Could not load open dates right now.')}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="touch"
                      onClick={onRetryDates}
                      className="shrink-0"
                    >
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                      {tr('Try again')}
                    </Button>
                  </div>
                ) : !showFullMonthCalendar ? (
                  loadingDates && !hasLoadedCurrentMonth ? (
                    <div className="flex overflow-x-auto pb-2 gap-2.5">
                      {Array.from({ length: 7 }).map((_, i) => (
                        <Skeleton key={i} className="flex-none w-[74px] h-[84px] rounded-xl" />
                      ))}
                    </div>
                  ) : (
                    <div className="flex overflow-x-auto pb-2 gap-2 snap-x scrollbar-hide">
                      {horizonDates.map((date) => {
                        const y = date.getFullYear();
                        const m = date.getMonth() + 1;
                        const d = String(date.getDate()).padStart(2, '0');
                        const iso = `${y}-${String(m).padStart(2, '0')}-${d}`;
                        const key = `${service.id}-${m}-${y}`;
                        const monthList = availableDatesMap[key];
                        const isOpen = Array.isArray(monthList) ? monthList.includes(iso) : true;
                        const isSelected = details.selectedDate === iso;

                        return (
                          <button
                            key={iso}
                            type="button"
                            disabled={Array.isArray(monthList) && !isOpen}
                            onClick={() => onUpdateDetails({ selectedDate: iso, selectedSlot: '' })}
                            aria-pressed={isSelected}
                            className={`flex-none w-[72px] min-h-[82px] p-2.5 rounded-xl border snap-center transition-colors flex flex-col items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                              isSelected
                                ? 'border-transparent shadow-xs'
                                : 'border-border bg-surface-container-low text-on-surface hover:border-primary/40'
                            }`}
                            style={
                              isSelected
                                ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                                : undefined
                            }
                          >
                            <span className="text-[11px] font-semibold uppercase opacity-80">
                              {date.toLocaleDateString(getLocale() ?? 'en-US', { weekday: 'short' })}
                            </span>
                            <span className="text-xl font-extrabold my-0.5 tabular-nums">
                              {date.getDate()}
                            </span>
                            <span className="text-[10px] font-medium uppercase opacity-80">
                              {date.toLocaleDateString(getLocale() ?? 'en-US', { month: 'short' })}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <DatePicker
                    selected={details.selectedDate ? new Date(`${details.selectedDate}T12:00:00`) : null}
                    onChange={(date: Date | null) => {
                      if (date) {
                        const y = date.getFullYear();
                        const mo = String(date.getMonth() + 1).padStart(2, '0');
                        const da = String(date.getDate()).padStart(2, '0');
                        onUpdateDetails({ selectedDate: `${y}-${mo}-${da}`, selectedSlot: '' });
                      } else {
                        onUpdateDetails({ selectedDate: '', selectedSlot: '' });
                      }
                    }}
                    onMonthChange={(date) => onFetchDatesForMonth(service.id, date)}
                    filterDate={(date) => {
                      const m = date.getMonth() + 1;
                      const y = date.getFullYear();
                      const key = `${service.id}-${m}-${y}`;
                      if (!availableDatesMap[key]) return false;
                      const da = String(date.getDate()).padStart(2, '0');
                      return availableDatesMap[key].includes(`${y}-${String(m).padStart(2, '0')}-${da}`);
                    }}
                    minDate={new Date()}
                    maxDate={(() => {
                      const maxDays = service.maxDaysInAdvance ?? 30;
                      const d = new Date();
                      d.setDate(d.getDate() + maxDays);
                      return d;
                    })()}
                    inline
                    calendarClassName="custom-calendar-container border border-border rounded-xl w-full"
                  />
                )}

                {/* Grouped Morning / Afternoon / Evening Slots */}
                {details.selectedDate && (
                  <div className="space-y-3 pt-3 border-t border-border/70">
                    {loadingSlots ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <Skeleton key={i} className="h-11 rounded-xl" />
                        ))}
                      </div>
                    ) : slotsError ? (
                      <div className="rounded-xl border border-danger/30 bg-danger-soft p-3 flex items-center justify-between gap-2">
                        <span className="text-xs text-danger font-medium">
                          {tr('Could not load times for this day.')}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="touch"
                          onClick={onRetrySlots}
                          className="shrink-0"
                        >
                          {tr('Try again')}
                        </Button>
                      </div>
                    ) : groupedSlots.length === 0 ? (
                      <Notice tone="warning">
                        {tr('No open times remain on this day. Try picking another date above.')}
                      </Notice>
                    ) : (
                      groupedSlots.map((group) => {
                        const GroupIcon = group.icon;
                        return (
                          <div key={group.key} className="space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                              <GroupIcon className="size-3.5" aria-hidden="true" />
                              {group.label}
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {group.items.map((slotData) => {
                                const slotTime =
                                  typeof slotData === 'string' ? slotData : slotData.time;
                                const isAvailable =
                                  typeof slotData === 'string' ? true : slotData.available;
                                const isSelected = details.selectedSlot === slotTime;
                                const label = formatSlotChipLabel(
                                  slotData,
                                  service.expectedDuration,
                                  branchTimezone,
                                );

                                return (
                                  <button
                                    key={slotTime}
                                    type="button"
                                    disabled={!isAvailable}
                                    aria-pressed={isSelected}
                                    onClick={() =>
                                      isAvailable && onUpdateDetails({ selectedSlot: slotTime })
                                    }
                                    className={`min-h-11 px-2.5 py-2 rounded-xl text-xs sm:text-sm font-bold font-mono tabular-nums border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                                      isSelected && isAvailable
                                        ? 'border-transparent shadow-xs'
                                        : 'border-border bg-surface-container-low text-on-surface hover:border-primary/40'
                                    }`}
                                    style={
                                      isSelected && isAvailable
                                        ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                                        : undefined
                                    }
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* 2. Optional Provider Selection */}
        {service.allowProviderSelection && providers.length > 0 && (
          <section className="rounded-xl border border-border bg-card p-4 space-y-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <UserCheck className="size-3.5" aria-hidden="true" />
              {tr('Preferred Specialist')}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onUpdateDetails({ providerId: undefined, selectedSlot: '' })}
                className={`min-h-11 px-3.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                  !details.providerId
                    ? 'border-transparent shadow-xs'
                    : 'border-border bg-surface-container-low text-on-surface'
                }`}
                style={
                  !details.providerId
                    ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                    : undefined
                }
              >
                {tr('Any Available')}
              </button>
              {providers.map((p: AnyFixMe) => {
                const selected = details.providerId === p.id;
                const label = p.name || p.user?.name || tr('Specialist');
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onUpdateDetails({ providerId: p.id, selectedSlot: '' })}
                    className={`min-h-11 px-3.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                      selected
                        ? 'border-transparent shadow-xs'
                        : 'border-border bg-surface-container-low text-on-surface'
                    }`}
                    style={
                      selected
                        ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                        : undefined
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. Multi-Queue Choice Cards (no native <select>) */}
        {activeQueues.length > 1 && (
          <fieldset className="rounded-xl border border-border bg-card p-4 space-y-2.5">
            <legend className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              {tr('Select Queue')}
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeQueues.map((q: AnyFixMe) => (
                <ChoiceCard
                  key={q.id}
                  type="radio"
                  name={`queue-${service.id}`}
                  checked={details.queueId === q.id}
                  onChange={() => onUpdateDetails({ queueId: q.id })}
                  className="min-h-11"
                >
                  <span className="text-sm font-bold text-on-surface">{q.name}</span>
                </ChoiceCard>
              ))}
            </div>
          </fieldset>
        )}

        {/* 4. Custom Service/Queue Intake Questions */}
        {formConfig.length > 0 && (
          <section className="rounded-xl border border-border bg-card p-4 space-y-4">
            <span className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              {tr('Service Questions')}
            </span>
            {formConfig.map((field: AnyFixMe) => {
              const fid = field.id || field.name;
              const val = details.responses?.[fid];
              const setVal = (next: AnyFixMe) =>
                onUpdateDetails({
                  responses: { ...(details.responses || {}), [fid]: next },
                });

              if (field.type === 'checkbox') {
                return (
                  <label
                    key={fid}
                    className="flex min-h-11 items-center gap-3 cursor-pointer p-3 bg-surface-container-low border border-border rounded-xl"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(val)}
                      onChange={(e) => setVal(e.target.checked)}
                      required={Boolean(field.required)}
                      className="size-5 rounded shrink-0"
                      style={{ accentColor: `var(--brand, ${DEFAULT_BRAND_COLOR})` }}
                    />
                    <span className="text-sm font-medium text-on-surface">
                      {field.label} {field.required && <span className="text-danger">*</span>}
                    </span>
                  </label>
                );
              }

              if (field.type === 'radio' || field.type === 'multiselect') {
                const multi = field.type === 'multiselect';
                const curVals: string[] = Array.isArray(val) ? val : [];
                return (
                  <fieldset key={fid} className="space-y-2">
                    <legend className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      {field.label} {field.required && <span className="text-danger">*</span>}
                    </legend>
                    <div className="space-y-1.5">
                      {(field.options || []).map((opt: string) => {
                        const checked = multi ? curVals.includes(opt) : val === opt;
                        return (
                          <label
                            key={opt}
                            className="flex min-h-11 items-center gap-3 cursor-pointer p-2.5 bg-surface-container-low border border-border rounded-xl text-sm text-on-surface"
                          >
                            <input
                              type={multi ? 'checkbox' : 'radio'}
                              name={fid}
                              checked={checked}
                              onChange={(e) => {
                                if (multi) {
                                  setVal(
                                    e.target.checked
                                      ? [...curVals, opt]
                                      : curVals.filter((v) => v !== opt),
                                  );
                                } else {
                                  setVal(opt);
                                }
                              }}
                              required={Boolean(field.required && !multi && !val)}
                              className="size-4 shrink-0"
                              style={{ accentColor: `var(--brand, ${DEFAULT_BRAND_COLOR})` }}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              }

              return (
                <div key={fid} className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    {field.label} {field.required && <span className="text-danger">*</span>}
                  </label>
                  {field.type === 'textarea' ? (
                    <textarea
                      value={val || ''}
                      onChange={(e) => setVal(e.target.value)}
                      required={Boolean(field.required)}
                      rows={3}
                      placeholder={field.placeholder || field.label}
                      className="w-full p-3 bg-surface-container-lowest border border-input rounded-xl outline-none focus:ring-2 text-base sm:text-sm text-on-surface"
                      style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                    />
                  ) : field.type === 'dropdown' || field.type === 'select' ? (
                    <select
                      value={val || ''}
                      onChange={(e) => setVal(e.target.value)}
                      required={Boolean(field.required)}
                      className="w-full min-h-12 px-3 bg-surface-container-lowest border border-input rounded-xl outline-none focus:ring-2 text-base sm:text-sm text-on-surface"
                      style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                    >
                      <option value="" disabled>
                        {tr('Select an option')}
                      </option>
                      {(field.options || []).map((opt: string) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      type={
                        field.type === 'number'
                          ? 'number'
                          : field.type === 'email'
                            ? 'email'
                            : field.type === 'phone' || field.type === 'tel'
                              ? 'tel'
                              : field.type === 'date'
                                ? 'date'
                                : 'text'
                      }
                      value={val ?? ''}
                      onChange={(e) => setVal(e.target.value)}
                      required={Boolean(field.required)}
                      placeholder={field.placeholder || field.label}
                      inputSize="touch"
                    />
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* 5. Optional Pre-Order Menu / Catalog */}
        {service.enableCatalog && service.catalog?.items?.length > 0 && (
          <section className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <Utensils className="size-3.5" aria-hidden="true" />
                {service.catalog.name || tr('Add-ons & Items')}
              </span>
              {(details.menuTotal || 0) > 0 && (
                <Badge tone="success" size="sm" className="font-mono">
                  {formatMinorCurrency(details.menuTotal || 0, serviceCurrency)}
                </Badge>
              )}
            </div>

            {catalogCategories.length > 1 && (
              <div className="flex overflow-x-auto gap-1.5 pb-1">
                {['ALL', ...catalogCategories].map((cat) => {
                  const active = selectedMenuCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedMenuCategory(cat)}
                      className={`min-h-11 px-3 rounded-lg text-xs font-semibold shrink-0 border transition-colors cursor-pointer ${
                        active
                          ? 'border-transparent'
                          : 'border-border bg-surface-container-low text-on-surface-variant'
                      }`}
                      style={
                        active
                          ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                          : undefined
                      }
                    >
                      {cat === 'ALL' ? tr('All') : cat}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
              {filteredCatalogItems.map((item: AnyFixMe) => {
                const qty = (details.orderSelections || {})[item.id] || 0;
                const max = item.maxQty || 20;
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      qty > 0
                        ? 'border-primary/40 bg-brand-soft/40'
                        : 'border-border bg-surface-container-low'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-on-surface truncate">{item.name}</p>
                      {item.description && (
                        <p className="text-xs text-on-surface-variant truncate">{item.description}</p>
                      )}
                      <span className="text-xs font-mono font-bold text-success mt-0.5 inline-block">
                        {formatMinorCurrency(item.unitPrice || 0, serviceCurrency)}
                      </span>
                    </div>

                    <div className="shrink-0 flex items-center gap-1">
                      {qty === 0 ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="touch"
                          onClick={() => handleUpdateItemQty(item, 1)}
                          className="px-3"
                        >
                          <Plus className="size-3.5" aria-hidden="true" />
                          {tr('Add')}
                        </Button>
                      ) : (
                        <div className="flex items-center gap-1 bg-card rounded-xl border border-border p-1">
                          <button
                            type="button"
                            aria-label={tr('Remove one {name}', { name: item.name })}
                            onClick={() => handleUpdateItemQty(item, -1)}
                            className="size-9 min-h-11 min-w-11 rounded-lg flex items-center justify-center hover:bg-surface-container cursor-pointer"
                          >
                            <Minus className="size-4" aria-hidden="true" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold font-mono tabular-nums">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={qty >= max}
                            aria-label={tr('Add one more {name}', { name: item.name })}
                            onClick={() => handleUpdateItemQty(item, 1)}
                            className="size-9 min-h-11 min-w-11 rounded-lg flex items-center justify-center hover:bg-surface-container disabled:opacity-35 cursor-pointer"
                          >
                            <Plus className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        <PortalStickyFooter>
          <div className="flex w-full gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-1/3 min-h-12"
              onClick={onBack}
            >
              {tr('Back')}
            </Button>
            <Button
              type="submit"
              size="lg"
              className="flex-1 min-h-12 text-base font-bold"
              style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              {serviceIndex < totalServices - 1 ? tr('Next Service') : tr('Continue to Contact')}
            </Button>
          </div>
        </PortalStickyFooter>
      </form>
    </motion.div>
  );
};
