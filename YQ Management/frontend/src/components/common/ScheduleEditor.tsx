import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Copy, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Input, Notice, Switch, Tabs } from '@/components/ui';
import { cn } from '@/lib/utils';

export type TimeSlot = { start: string; end: string };
export type DaySchedule = TimeSlot[];
export type WeeklySchedule = Record<string, DaySchedule>;

export type BaseHours = { start: string; end: string; isClosed: boolean };
export type Break = { start: string; end: string };

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const DAY_LABELS: Record<(typeof DAYS)[number], string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

function toMins(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function fromMins(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function normalizeSchedule(schedule?: WeeklySchedule | null): WeeklySchedule {
  const norm: WeeklySchedule = {};
  if (!schedule) return norm;
  for (const key of Object.keys(schedule)) {
    const lower = key.toLowerCase();
    const val = Array.isArray(schedule[key]) ? schedule[key] : [];
    if (!norm[lower] || norm[lower].length === 0) {
      norm[lower] = val;
    }
  }
  return norm;
}

export function parseDay(slots: DaySchedule): { base: BaseHours; breaks: Break[] } {
  if (!slots || slots.length === 0) {
    return { base: { start: '09:00', end: '17:00', isClosed: true }, breaks: [] };
  }
  const ordered = [...slots].sort((a, b) => a.start.localeCompare(b.start));
  const base: BaseHours = {
    start: ordered[0].start,
    end: ordered[ordered.length - 1].end,
    isClosed: false,
  };
  const breaks: Break[] = [];
  for (let i = 0; i < ordered.length - 1; i++) {
    if (ordered[i].end < ordered[i + 1].start) {
      breaks.push({ start: ordered[i].end, end: ordered[i + 1].start });
    }
  }
  return { base, breaks };
}

export function buildDay(base: BaseHours, breaks: Break[]): DaySchedule {
  if (base.isClosed || base.start >= base.end) return [];

  // Clamp breaks inside [base.start, base.end] and merge overlapping break windows.
  const clamped = breaks
    .map((b) => ({
      start: b.start < base.start ? base.start : b.start,
      end: b.end > base.end ? base.end : b.end,
    }))
    .filter((b) => b.start < b.end)
    .sort((a, b) => a.start.localeCompare(b.start));

  const mergedBreaks: Break[] = [];
  for (const b of clamped) {
    const last = mergedBreaks[mergedBreaks.length - 1];
    if (last && b.start <= last.end) {
      if (b.end > last.end) last.end = b.end;
    } else {
      mergedBreaks.push({ ...b });
    }
  }

  const slots: DaySchedule = [];
  let cursor = base.start;
  for (const b of mergedBreaks) {
    if (b.start > cursor) {
      slots.push({ start: cursor, end: b.start });
    }
    if (b.end > cursor) {
      cursor = b.end;
    }
  }
  if (cursor < base.end) {
    slots.push({ start: cursor, end: base.end });
  }
  return slots;
}

function suggestBreak(base: BaseHours, existing: Break[]): Break | null {
  const openM = toMins(base.start);
  const closeM = toMins(base.end);
  if (closeM - openM < 60) return null;

  // Prefer 12:00-13:00 if it fits cleanly inside open hours and doesn't overlap existing breaks.
  const lunchStart = 12 * 60;
  const lunchEnd = 13 * 60;
  const overlaps = (s: number, e: number) =>
    existing.some((b) => toMins(b.start) < e && toMins(b.end) > s);

  if (lunchStart > openM && lunchEnd < closeM && !overlaps(lunchStart, lunchEnd)) {
    return { start: '12:00', end: '13:00' };
  }

  // Otherwise pick a 30m-60m slot around the midpoint of the day.
  const dur = Math.min(60, Math.max(15, Math.floor((closeM - openM) / 4)));
  const mid = Math.floor((openM + closeM - dur) / 2 / 15) * 15;
  if (mid > openM && mid + dur < closeM && !overlaps(mid, mid + dur)) {
    return { start: fromMins(mid), end: fromMins(mid + dur) };
  }
  return null;
}

function formatHolidayDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function todayLocalIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface ScheduleEditorProps {
  schedule: WeeklySchedule;
  onChange: (schedule: WeeklySchedule) => void;
  exceptionDates: string[];
  onChangeExceptions: (dates: string[]) => void;
}

export function ScheduleEditor({
  schedule,
  onChange,
  exceptionDates,
  onChangeExceptions,
}: ScheduleEditorProps) {
  const [activeTab, setActiveTab] = useState<'weekly' | 'exceptions'>('weekly');
  const [selectedDateStr, setSelectedDateStr] = useState<string>('');

  const normalizedSchedule = useMemo(() => normalizeSchedule(schedule), [schedule]);
  const sortedExceptions = useMemo(
    () => Array.from(new Set(exceptionDates || [])).sort(),
    [exceptionDates],
  );

  const commitDay = (day: (typeof DAYS)[number], newSlots: DaySchedule) => {
    const clean: WeeklySchedule = { ...normalizedSchedule, [day]: newSlots };
    const cap = day.charAt(0).toUpperCase() + day.slice(1);
    delete (clean as Record<string, unknown>)[cap];
    onChange(clean);
  };

  const copyToOpenDays = (sourceDay: (typeof DAYS)[number]) => {
    const sourceSlots = normalizedSchedule[sourceDay] || [];
    const next: WeeklySchedule = { ...normalizedSchedule };
    let updatedCount = 0;

    for (const d of DAYS) {
      const isClosed = !normalizedSchedule[d] || normalizedSchedule[d].length === 0;
      if (d === sourceDay || !isClosed) {
        next[d] = sourceSlots.map((s) => ({ ...s }));
        if (d !== sourceDay) updatedCount++;
      }
    }
    onChange(next);
    toast.success(
      updatedCount > 0
        ? `Copied ${DAY_LABELS[sourceDay]} hours to ${updatedCount} open ${updatedCount === 1 ? 'day' : 'days'}.`
        : 'Only this day is currently open.',
    );
  };

  const addExceptionDate = (dateStr: string) => {
    if (!dateStr) return;
    if (sortedExceptions.includes(dateStr)) {
      toast.info(`${formatHolidayDate(dateStr)} is already in holidays.`);
      return;
    }
    onChangeExceptions([...sortedExceptions, dateStr].sort());
    setSelectedDateStr('');
  };

  const removeException = (dateStr: string) => {
    onChangeExceptions(sortedExceptions.filter((d) => d !== dateStr));
  };

  return (
    <div className="flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card text-on-surface">
      <div className="border-b border-border bg-surface-container-low/60 px-3 pt-2.5">
        <Tabs
          value={activeTab}
          onChange={setActiveTab}
          variant="underline"
          items={[
            { id: 'weekly', label: 'Weekly Hours & Breaks' },
            {
              id: 'exceptions',
              label: 'Holidays / Closed',
              badge:
                sortedExceptions.length > 0 ? (
                  <Badge tone="neutral" size="sm" className="tabular-nums">
                    {sortedExceptions.length}
                  </Badge>
                ) : undefined,
            },
          ]}
        />
      </div>

      <div className="p-4">
        {activeTab === 'weekly' ? (
          <div className="space-y-3">
            <Notice tone="info">
              Set operating hours per day and optionally add breaks (such as lunch). Copying applies to all currently open days so weekends stay closed unless enabled.
            </Notice>

            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {DAYS.map((day) => {
                const slots = normalizedSchedule[day] || [];
                const { base, breaks } = parseDay(slots);
                const isClosed = base.isClosed;

                const handleToggle = (checked: boolean) => {
                  commitDay(
                    day,
                    checked ? buildDay({ start: '09:00', end: '17:00', isClosed: false }, []) : [],
                  );
                };

                const handleBaseChange = (field: 'start' | 'end', value: string) => {
                  if (!value) return;
                  const nextBase = { ...base, [field]: value };
                  if (nextBase.start >= nextBase.end) {
                    toast.error('Closing time must be after opening time.');
                    return;
                  }
                  commitDay(day, buildDay(nextBase, breaks));
                };

                const handleAddBreak = () => {
                  const nextBreak = suggestBreak(base, breaks);
                  if (!nextBreak) {
                    toast.error('Not enough open hours remaining to add another break.');
                    return;
                  }
                  commitDay(day, buildDay(base, [...breaks, nextBreak]));
                };

                const handleUpdateBreak = (index: number, field: 'start' | 'end', value: string) => {
                  if (!value) return;
                  const updated = breaks.map((b, idx) => (idx === index ? { ...b, [field]: value } : b));
                  const target = updated[index];
                  if (target.start >= target.end) {
                    toast.error('Break end time must be after break start.');
                    return;
                  }
                  commitDay(day, buildDay(base, updated));
                };

                const handleRemoveBreak = (index: number) => {
                  commitDay(
                    day,
                    buildDay(
                      base,
                      breaks.filter((_, idx) => idx !== index),
                    ),
                  );
                };

                return (
                  <div
                    key={day}
                    className={cn(
                      'px-3.5 py-2.5 transition-colors',
                      isClosed ? 'bg-surface-container-low/40' : 'bg-card',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex min-w-[136px] items-center gap-2.5">
                        <Switch
                          checked={!isClosed}
                          onCheckedChange={handleToggle}
                          aria-label={`Toggle ${DAY_LABELS[day]}`}
                        />
                        <span
                          className={cn(
                            'text-sm font-medium',
                            isClosed ? 'text-on-surface-variant' : 'text-on-surface',
                          )}
                        >
                          {DAY_LABELS[day]}
                        </span>
                      </div>

                      {isClosed ? (
                        <Badge tone="neutral" size="sm">
                          Closed
                        </Badge>
                      ) : (
                        <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Input
                              type="time"
                              aria-label={`${DAY_LABELS[day]} opening time`}
                              value={base.start}
                              onChange={(e) => handleBaseChange('start', e.target.value)}
                              className="h-8 w-[124px] tabular-nums text-xs"
                            />
                            <span className="text-xs text-on-surface-variant">to</span>
                            <Input
                              type="time"
                              aria-label={`${DAY_LABELS[day]} closing time`}
                              value={base.end}
                              onChange={(e) => handleBaseChange('end', e.target.value)}
                              className="h-8 w-[124px] tabular-nums text-xs"
                            />
                          </div>

                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={handleAddBreak}
                              className="text-on-surface-variant hover:text-primary"
                            >
                              <Plus className="size-3.5" />
                              Break
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => copyToOpenDays(day)}
                              title="Copy these hours to all open days"
                              className="text-primary hover:bg-info-soft"
                            >
                              <Copy className="size-3.5" />
                              Copy to open
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    {!isClosed && breaks.length > 0 && (
                      <div className="mt-2 space-y-1.5 border-l-2 border-warning/40 pl-3 sm:ml-[42px]">
                        {breaks.map((brk, i) => (
                          <div key={`${day}-brk-${i}`} className="flex flex-wrap items-center gap-1.5">
                            <Badge tone="warning" size="sm">
                              Break
                            </Badge>
                            <Input
                              type="time"
                              aria-label={`${DAY_LABELS[day]} break ${i + 1} start`}
                              value={brk.start}
                              onChange={(e) => handleUpdateBreak(i, 'start', e.target.value)}
                              className="h-7 w-[118px] tabular-nums text-xs"
                            />
                            <span className="text-xs text-on-surface-variant">to</span>
                            <Input
                              type="time"
                              aria-label={`${DAY_LABELS[day]} break ${i + 1} end`}
                              value={brk.end}
                              onChange={(e) => handleUpdateBreak(i, 'end', e.target.value)}
                              className="h-7 w-[118px] tabular-nums text-xs"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Remove ${DAY_LABELS[day]} break ${i + 1}`}
                              onClick={() => handleRemoveBreak(i)}
                              className="size-7 text-on-surface-variant hover:bg-danger-soft hover:text-danger"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-on-surface-variant">
              Add specific dates when bookings and walk-ins are closed (such as public holidays).
            </p>

            <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-container-low/60 p-3 sm:flex-row sm:items-center">
              <div className="flex flex-1 items-center gap-2">
                <Input
                  type="date"
                  aria-label="Select holiday date"
                  value={selectedDateStr}
                  min={todayLocalIso(0)}
                  onChange={(e) => setSelectedDateStr(e.target.value)}
                  className="h-9 flex-1 sm:max-w-[200px]"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={!selectedDateStr}
                  onClick={() => addExceptionDate(selectedDateStr)}
                >
                  <CalendarIcon className="size-3.5" />
                  Add holiday
                </Button>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-on-surface-variant">Quick:</span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => addExceptionDate(todayLocalIso(0))}
                >
                  Today
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => addExceptionDate(todayLocalIso(1))}
                >
                  Tomorrow
                </Button>
              </div>
            </div>

            {sortedExceptions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface-container-low/30 p-8 text-center text-xs text-on-surface-variant">
                No holidays or closed dates added yet.
              </div>
            ) : (
              <div className="max-h-[280px] divide-y divide-border overflow-y-auto rounded-xl border border-border bg-card">
                {sortedExceptions.map((date) => (
                  <div key={date} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CalendarIcon className="size-3.5 shrink-0 text-on-surface-variant" />
                      <span className="truncate text-sm font-medium text-on-surface">
                        {formatHolidayDate(date)}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove holiday ${date}`}
                      onClick={() => removeException(date)}
                      className="size-7 text-on-surface-variant hover:bg-danger-soft hover:text-danger"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
