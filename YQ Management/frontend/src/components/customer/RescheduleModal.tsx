import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Loader2, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { fetchApi } from '../../lib/api';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
}

function buildLocalDateList(days = 14): string[] {
  const result: string[] = [];
  const now = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    result.push(`${yyyy}-${mm}-${dd}`);
  }
  return result;
}

export function RescheduleModal({
  open,
  onOpenChange,
  accessToken,
  currentScheduledTime,
  maxDaysInAdvance = 14,
  timezone,
  onSuccess,
}: RescheduleModalProps) {
  const days = buildLocalDateList(Math.max(7, Math.min(30, maxDaysInAdvance || 14)));
  const [selectedDate, setSelectedDate] = useState<string>(days[0]);
  const [slots, setSlots] = useState<RescheduleSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!open || !accessToken || !selectedDate) return;
    let cancelled = false;
    setLoadingSlots(true);
    setError('');
    setSelectedSlot('');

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
            const fallbackLabel = new Date(iso).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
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
        setError(err?.message || 'Unable to load available time slots.');
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, accessToken, selectedDate]);

  const handleConfirm = async () => {
    if (!selectedSlot) return;
    setSubmitting(true);
    setError('');
    try {
      const updated = await fetchApi<AnyFixMe>(
        `/public-visit/${encodeURIComponent(accessToken)}/reschedule`,
        {
          method: 'POST',
          body: JSON.stringify({ scheduledTime: selectedSlot }),
        },
      );
      onSuccess(updated);
      onOpenChange(false);
    } catch (err: AnyFixMe) {
      setError(err?.message || 'Could not reschedule this appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} size="md" flush>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Calendar className="size-4 text-primary" />
          Reschedule Appointment
        </DialogTitle>
        <DialogDescription>
          Pick a new date and time slot.{timezone ? ` Times shown in ${timezone}.` : ''}
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-4">
        {currentScheduledTime && (
          <div className="rounded-xl border border-border bg-surface-container-low px-3.5 py-2.5 text-xs text-on-surface-variant">
            Current time:{' '}
            <strong className="text-on-surface">
              {format(new Date(currentScheduledTime), 'EEE, MMM d · h:mm a')}
            </strong>
          </div>
        )}

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            Select Date
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {days.map((dateStr) => {
              const [y, m, d] = dateStr.split('-').map(Number);
              const dt = new Date(y, m - 1, d);
              const active = selectedDate === dateStr;
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={cn(
                    'flex min-w-[66px] min-h-14 shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 py-2 text-center transition-colors cursor-pointer',
                    active
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-card text-on-surface hover:border-primary/40',
                  )}
                >
                  <span className="text-[10px] font-semibold uppercase text-on-surface-variant">
                    {format(dt, 'EEE')}
                  </span>
                  <span className="text-sm font-bold tabular-nums">{format(dt, 'd MMM')}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            Available Times
          </p>
          {loadingSlots ? (
            <div className="flex items-center justify-center py-8 text-xs text-on-surface-variant gap-2">
              <Loader2 className="size-4 animate-spin text-primary" />
              Checking open slots...
            </div>
          ) : slots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-container-low/60 p-6 text-center text-xs text-on-surface-variant">
              No open slots available on this date. Please choose another day.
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
                        ? 'border-primary bg-primary text-white shadow-xs'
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
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
          Cancel
        </Button>
        <Button
          type="button"
          onClick={handleConfirm}
          disabled={!selectedSlot || submitting}
          loading={submitting}
        >
          Confirm New Time
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
