import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Coffee,
  Loader2,
  QrCode,
  RefreshCw,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { useMyDesk } from './MyDeskContext';
import { useDeskVisits } from './queries';
import { Badge, Button } from '@/components/ui';
import { cn } from '@/lib/utils';

type ShiftStatus = 'available' | 'busy' | 'break';

interface StationShiftBarProps {
  staffName: string;
  stationLabel: string;
  templateName?: string;
  timerPresets?: number[];
  showQrScan?: boolean;
  showAiBrief?: boolean;
}

export function StationShiftBar({
  staffName,
  stationLabel,
  templateName,
  timerPresets = [5, 10, 15, 35],
  showQrScan = true,
  showAiBrief = true,
}: StationShiftBarProps) {
  const { activeVisit, refetchVisits, isRealtimeConnected } = useMyDesk();
  const { data: activeVisits = [] } = useDeskVisits();
  const [shiftStatus, setShiftStatus] = useState<ShiftStatus>('available');
  const [timerEndsAt, setTimerEndsAt] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [showTimers, setShowTimers] = useState(false);
  const [aiBriefOpen, setAiBriefOpen] = useState(false);
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefText, setAiBriefText] = useState('');

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const saved = localStorage.getItem('qmova_station_shift_status') as ShiftStatus | null;
        if (saved === 'available' || saved === 'busy' || saved === 'break') {
          setShiftStatus(saved);
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!timerEndsAt) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.round((timerEndsAt - Date.now()) / 1000));
      setRemainingSec(left);
      if (left === 0) {
        setTimerEndsAt(null);
        toast.info('Station timer finished');
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerEndsAt]);

  const changeShift = async (next: ShiftStatus) => {
    const previous = shiftStatus;
    setShiftStatus(next);
    const apiStatus =
      next === 'available' ? 'AVAILABLE' : next === 'busy' ? 'BUSY' : 'ON_BREAK';
    try {
      await fetchApi('/staff/me/status', {
        method: 'PATCH',
        body: JSON.stringify({ availabilityStatus: apiStatus, stationLabel }),
      });
    } catch {
      setShiftStatus(previous);
      toast.error('Could not change your status. Your team still sees the old one.');
      return;
    }
    try {
      localStorage.setItem('qmova_station_shift_status', next);
    } catch {
      // ignore storage errors
    }
    toast.success(
      next === 'available'
        ? 'Marked Available'
        : next === 'busy'
          ? 'Marked Busy'
          : 'On Break — paused auto-alerts',
    );
  };

  const startTimer = (mins: number) => {
    const endsAt = new Date().getTime() + mins * 60 * 1000;
    setRemainingSec(mins * 60);
    setTimerEndsAt(endsAt);
    setShowTimers(false);
    toast.success(`${mins}m timer started`);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const generateAiBrief = async () => {
    if (!activeVisit) {
      toast.info('Select an active visit first');
      return;
    }
    setAiBriefOpen(true);
    setAiBriefLoading(true);
    setAiBriefText('');
    try {
      const summaryContext = [
        `Ticket: ${activeVisit.displayId || activeVisit.id}`,
        `Customer: ${activeVisit.customer?.name || 'Walk-in'}`,
        `Service: ${activeVisit.service?.name || 'General'}`,
        `Status: ${activeVisit.currentState}`,
        activeVisit.notes ? `Notes: ${activeVisit.notes}` : '',
        activeVisit.tags?.length ? `Tags: ${activeVisit.tags.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      const res = await fetchApi<{ reply?: string; message?: string; content?: string }>(
        '/copilot/chat',
        {
          method: 'POST',
          body: JSON.stringify({
            scope: 'operations',
            message: `Give a crisp 3-bullet operational handoff brief for the active visit (${summaryContext.slice(0, 3500)}). Be factual only; never invent medical diagnoses.`,
          }),
        },
      );
      setAiBriefText(
        res?.reply || res?.message || res?.content || 'No brief available right now.',
      );
    } catch {
      setAiBriefText('Could not reach AI Copilot right now. Check the ticket notes and history tabs directly.');
    } finally {
      setAiBriefLoading(false);
    }
  };

  const waitingCount = (activeVisits as Array<{ currentState?: string }>).filter((v) =>
    ['WAITING', 'CONFIRMED', 'SCHEDULED', 'CHECKED_IN', 'QUEUED', 'ASSIGNED'].includes(
      String(v.currentState),
    ),
  ).length;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5 shadow-xs">
        {/* Left: staff identity, read-only assigned station/mode, live sync */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="truncate text-sm font-semibold text-on-surface">{staffName}</span>
          <Badge tone="neutral" size="sm">
            {templateName || stationLabel}
          </Badge>
          <Badge tone={isRealtimeConnected ? 'success' : 'warning'} size="sm">
            <span
              className={cn(
                'mr-1.5 inline-block size-1.5 rounded-full',
                isRealtimeConnected ? 'bg-success animate-pulse' : 'bg-warning',
              )}
            />
            {isRealtimeConnected ? 'Live' : 'Syncing'}
          </Badge>
          <span className="text-xs text-on-surface-variant font-medium">
            {waitingCount} waiting
          </span>
        </div>

        {/* Right: Shift availability, Timer, AI Brief, QR Scan, Refresh (NO layout selector) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex rounded-xl border border-border bg-surface-container-low p-0.5"
            role="group"
            aria-label="Shift availability"
          >
            {([
              { id: 'available', label: 'Available' },
              { id: 'busy', label: 'Busy' },
              { id: 'break', label: 'Break', icon: true },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={shiftStatus === opt.id}
                onClick={() => changeShift(opt.id)}
                className={cn(
                  'inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer',
                  shiftStatus === opt.id
                    ? opt.id === 'available'
                      ? 'bg-success-soft text-success'
                      : opt.id === 'busy'
                        ? 'bg-info-soft text-primary'
                        : 'bg-warning-soft text-warning'
                    : 'text-on-surface-variant hover:text-on-surface',
                )}
              >
                {'icon' in opt && opt.icon && <Coffee className="size-3" />}
                {opt.label}
              </button>
            ))}
          </div>

          {/* Processing / Prep timer */}
          <div className="relative">
            {timerEndsAt && remainingSec > 0 ? (
              <button
                type="button"
                onClick={() => setTimerEndsAt(null)}
                title="Click to cancel timer"
                className={cn(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-mono font-bold cursor-pointer',
                  remainingSec < 60
                    ? 'border-danger/40 bg-danger-soft text-danger animate-pulse'
                    : 'border-warning/40 bg-warning-soft text-warning',
                )}
              >
                <Timer className="size-3.5" />
                {formatTimer(remainingSec)}
                <X className="size-3" />
              </button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowTimers((prev) => !prev)}
                aria-expanded={showTimers}
              >
                <Timer className="size-3.5" aria-hidden />
                Timer
              </Button>
            )}
            {showTimers && (
              <div className="absolute right-0 top-10 z-30 flex gap-1 rounded-xl border border-border bg-card p-1.5 shadow-md">
                {timerPresets.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => startTimer(m)}
                    className="rounded-lg bg-surface-container-low px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                  >
                    {m}m
                  </button>
                ))}
              </div>
            )}
          </div>

          {showAiBrief && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={generateAiBrief}
              aria-label="AI Brief"
              disabled={!activeVisit}
            >
              <Sparkles className="size-3.5 text-primary" aria-hidden />
              <span className="hidden sm:inline">AI Brief</span>
            </Button>
          )}

          {showQrScan && (
            <Link
              href="/dashboard/scan"
              aria-label="Scan QR"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-semibold text-on-surface hover:bg-accent transition-colors"
            >
              <QrCode className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Scan QR</span>
            </Link>
          )}

          <Button type="button" variant="outline" size="sm" aria-label="Refresh" onClick={() => refetchVisits()}>
            <RefreshCw className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      {/* Dismissible AI Handoff Brief */}
      {aiBriefOpen && (
        <div className="rounded-xl border border-primary/30 bg-info-soft/40 p-3 text-xs text-on-surface">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-primary">
              <Sparkles className="size-3.5" />
              AI Visit Brief (Review before acting)
            </div>
            <button
              type="button"
              aria-label="Close AI brief"
              onClick={() => setAiBriefOpen(false)}
              className="rounded p-0.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {aiBriefLoading ? (
            <p className="mt-2 flex items-center gap-1.5 text-on-surface-variant">
              <Loader2 className="size-3.5 animate-spin" /> Summarizing visit context…
            </p>
          ) : (
            <p className="mt-1.5 whitespace-pre-line leading-relaxed text-on-surface">
              {aiBriefText}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
