import { zoneCity } from '@/lib/branch-time';
import { getLocale, tr } from '@/lib/i18n';
import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, AlertCircle } from 'lucide-react';
import { fetchApi } from '../../lib/api';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Skeleton,
} from '@/components/ui';
import { cn } from '@/lib/utils';

interface RawSlotItem {
  time?: string;
  startTime?: string;
  displayTime?: string;
  localTime?: string;
  label?: string;
  available?: boolean;
}

interface RescheduleSlot {
  startTime: string;
  label: string;
  available: boolean;
}

interface RescheduleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string;
  currentScheduledTime?: string | null;
  maxDaysInAdvance?: number;
  timezone?: string;
  onSuccess: (updatedVisit: AnyFixMe) => void;
  /** 'convert' books a time for a waiting walk-in instead of moving a booking. */
  mode?: 'reschedule' | 'convert';
}

function formatZonedYmd(date: Date, timezone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || undefined,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
}

function buildZonedDateList(days = 14, timezone?: string): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const now = Date.now();
  for (let i = 0; i < days + 2 && result.length < days; i++) {
    const dt = new Date(now + i * 86400000);
    const ymd = formatZonedYmd(dt, timezone);
    if (!seen.has(ymd)) {
      seen.add(ymd);
      result.push(ymd);
    }
  }
  return result;
}

function formatDayPillLabels(ymd: string): { weekday: string; dayMonth: string } {
  const [y, m, d] = ymd.split('-').map(Number);
  const utcMidday = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return {
    weekday: utcMidday.toLocaleDateString(getLocale() ?? 'en-US', { weekday: 'short', timeZone: 'UTC' }),
    dayMonth: utcMidday.toLocaleDateString(getLocale() ?? 'en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
  };
}

function formatCurrentTimeInTz(iso: string, timezone?: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  try {
    return dt.toLocaleString(getLocale(), {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone || undefined,
    });
  } catch {
    return dt.toLocaleString();
  }
}

export function RescheduleModal({
  open,
  onOpenChange,
  accessToken,
  currentScheduledTime,
  maxDaysInAdvance = 14,
  timezone,
  onSuccess,
  mode = 'reschedule',
}: RescheduleModalProps) {
  const isConvert = mode === 'convert';
  const days = useMemo(
    () => buildZonedDateList(Math.max(7, Math.min(30, maxDaysInAdvance || 14)), timezone),
    [maxDaysInAdvance, timezone],
  );
  const [selectedDate, setSelectedDate] = useState<string>(days[0]);
  const [availableDates, setAvailableDates] = useState<Set<string> | null>(null);
  const [slots, setSlots] = useState<RescheduleSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>('');

  // Prefetch multi-day open dates across current + next month for availability dots
  useEffect(() => {
    if (!open || !accessToken) return;
    let cancelled = false;
    const now = new Date();
    const curM = now.getMonth() + 1;
    const curY = now.getFullYear();
    const nextDate = new Date(curY, curM, 1);
    const nextM = nextDate.getMonth() + 1;
    const nextY = nextDate.getFullYear();

    Promise.all([
      fetchApi<string[]>(
        `/public-visit/${encodeURIComponent(accessToken)}/reschedule-available-dates?month=${curM}&year=${curY}`,
      ).catch(() => []),
      fetchApi<string[]>(
        `/public-visit/${encodeURIComponent(accessToken)}/reschedule-available-dates?month=${nextM}&year=${nextY}`,
      ).catch(() => []),
    ]).then(([a, b]) => {
      if (cancelled) return;
      const merged = new Set<string>([
        ...(Array.isArray(a) ? a : []),
        ...(Array.isArray(b) ? b : []),
      ]);
      if (merged.size > 0) {
        setAvailableDates(merged);
        if (!merged.has(selectedDate)) {
          const firstOpen = days.find((d) => merged.has(d));
          if (firstOpen) setSelectedDate(firstOpen);
        }
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, accessToken]);

  useEffect(() => {
    if (!open || !accessToken || !selectedDate) return;
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;
      setLoadingSlots(true);
      setError('');
      setSelectedSlot('');
    });

    fetchApi<RawSlotItem[] | { slots?: RawSlotItem[] }>(
      `/public-visit/${encodeURIComponent(accessToken)}/reschedule-slots?date=${encodeURIComponent(selectedDate)}`,
    )
      .then((res) => {
        if (cancelled) return;
        const rawList = Array.isArray(res) ? res : Array.isArray(res?.slots) ? res.slots : [];
        const normalized: RescheduleSlot[] = rawList
          .filter((s) => Boolean(s?.time || s?.startTime))
          .map((s) => {
            const iso = String(s.time || s.startTime);
            const fallbackLabel = new Date(iso).toLocaleTimeString(getLocale(), {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: timezone || undefined,
            });
            return {
              startTime: iso,
              label: s.displayTime || s.label || s.localTime || fallbackLabel,
              available: s.available !== false,
            };
          })
          .filter((s) => s.available);
        setSlots(normalized);
      })
      .catch((err) => {
        if (cancelled) return;
        setSlots([]);
        setError(err?.message || tr('Unable to load available time slots.'));
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, accessToken, selectedDate, timezone]);

  const handleConfirm = async () => {
    if (!selectedSlot) return;
    setSubmitting(true);
    setError('');
    try {
      const updated = await fetchApi<AnyFixMe>(
        `/public-visit/${encodeURIComponent(accessToken)}/${isConvert ? 'convert-to-booking' : 'reschedule'}`,
        {
          method: 'POST',
          body: JSON.stringify(
            isConvert ? { scheduledFor: selectedSlot } : { scheduledTime: selectedSlot },
          ),
        },
      );
      onSuccess(updated);
      onOpenChange(false);
    } catch (err: AnyFixMe) {
      setError(
        err?.message ||
          (isConvert ? tr('Could not book that time.') : tr('Could not reschedule this appointment.')),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} size="md" flush>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Calendar className="size-4 text-primary" />
          {isConvert ? tr('Book a Time Instead') : tr('Reschedule')}
        </DialogTitle>
        <DialogDescription>
          {`${tr('Pick a new date and time slot.')}${timezone ? ` ${tr('Times shown in {timezone}.', { timezone: zoneCity(timezone) })}` : ''}`}
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-4">
        {currentScheduledTime && (
          <div className="rounded-xl border border-border bg-surface-container-low px-3.5 py-2.5 text-xs text-on-surface-variant">
            {tr('Current time:')}{' '}
            <strong className="text-on-surface">
              {formatCurrentTimeInTz(currentScheduledTime, timezone)}
            </strong>
          </div>
        )}

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            {tr('Select a date')}
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {days.map((dateStr) => {
              const { weekday, dayMonth } = formatDayPillLabels(dateStr);
              const active = selectedDate === dateStr;
              const hasOpenSlots = availableDates ? availableDates.has(dateStr) : true;
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={cn(
                    'flex min-w-[68px] min-h-14 shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 py-2 text-center transition-colors cursor-pointer relative',
                    active
                      ? 'font-bold'
                      : 'border-border bg-card text-on-surface hover:border-primary/40',
                    !hasOpenSlots && !active && 'opacity-50',
                  )}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--brand-soft)',
                          borderColor: 'var(--brand)',
                          color: 'var(--brand-ink)',
                        }
                      : undefined
                  }
                >
                  <span className="text-xs font-semibold uppercase opacity-80">
                    {weekday}
                  </span>
                  <span className="text-sm font-bold tabular-nums">{dayMonth}</span>
                  {availableDates && hasOpenSlots && (
                    <span
                      className="mt-0.5 size-1.5 rounded-full bg-success"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            {tr('Available Times')}
          </p>
          {loadingSlots ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" aria-busy="true">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-11 rounded-xl" />
              ))}
            </div>
          ) : slots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-container-low/60 p-6 text-center text-xs text-on-surface-variant">
              {tr('No open slots available on this date. Please choose another day.')}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {slots.map((slot) => {
                const active = selectedSlot === slot.startTime;
                return (
                  <button
                    key={slot.startTime}
                    type="button"
                    onClick={() => setSelectedSlot(slot.startTime)}
                    className={cn(
                      'flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer',
                      active
                        ? 'shadow-xs'
                        : 'border-border bg-card text-on-surface hover:border-primary/40',
                    )}
                    style={
                      active
                        ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)', borderColor: 'var(--brand)' }
                        : undefined
                    }
                  >
                    <Clock className="size-3.5 opacity-80" />
                    <span>{slot.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => onOpenChange(false)} disabled={submitting}>
          {tr('Cancel')}
        </Button>
        <Button
          type="button"
          className="min-h-11"
          onClick={handleConfirm}
          disabled={!selectedSlot || submitting}
          loading={submitting}
          style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
        >
          {isConvert ? tr('Book This Time') : tr('Confirm New Time')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
