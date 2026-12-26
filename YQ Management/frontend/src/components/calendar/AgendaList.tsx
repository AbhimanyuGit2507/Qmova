import React from 'react';
import { format } from 'date-fns';
import { CalendarOff } from 'lucide-react';
import { EmptyState, StatusBadge } from '@/components/ui';
import { getCalendarColors } from '@/lib/visit-status';
import { cn } from '@/lib/utils';

export interface AgendaEntry {
  id: string;
  start: number;
  end: number;
  title: string;
  subtitle?: string;
  provider?: string;
  status?: string;
  isBlock?: boolean;
  raw?: AnyFixMe;
}

export interface AgendaGroup {
  key: string;
  label: string;
  isToday?: boolean;
  /** Who is off, for example. */
  note?: string;
  entries: AgendaEntry[];
}

interface AgendaListProps {
  groups: AgendaGroup[];
  onSelect: (raw: AnyFixMe) => void;
  onSelectBlock?: (block: AnyFixMe) => void;
  highlightId?: string | null;
  className?: string;
}

/** Phone-sized fallback for the time grid: a plain chronological list. */
export function AgendaList({ groups, onSelect, onSelectBlock, highlightId, className }: AgendaListProps) {
  const total = groups.reduce((n, g) => n + g.entries.length, 0);
  if (total === 0 && !groups.some((g) => g.note)) {
    return (
      <div className={className}>
        <EmptyState icon={<CalendarOff aria-hidden />} title="Nothing scheduled" description="No appointments in this period." />
      </div>
    );
  }
  return (
    <div className={cn('space-y-4', className)}>
      {groups
        .filter((g) => g.entries.length > 0 || g.note)
        .map((g) => (
          <section key={g.key} aria-label={g.label}>
            <h3
              className={cn(
                'sticky top-0 z-10 bg-surface-container-lowest/95 py-1.5 text-xs font-bold uppercase tracking-widest backdrop-blur',
                g.isToday ? 'text-primary' : 'text-on-surface-variant',
              )}
            >
              {g.label}
            </h3>
            {g.note && <p className="pb-2 text-xs text-on-surface-variant">{g.note}</p>}
            {!g.entries.length && <p className="text-sm text-on-surface-variant">Nothing booked.</p>}
            <ul className="space-y-2">
              {g.entries.map((e) => {
                const colors = getCalendarColors(e.status);
                const time = `${format(e.start, 'h:mm a')} - ${format(e.end, 'h:mm a')}`;
                if (e.isBlock) {
                  return (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => onSelectBlock?.(e.raw)}
                        className="flex w-full items-center gap-3 rounded-xl border border-dashed border-outline-variant bg-surface-container-low px-3 py-2.5 text-left text-sm text-on-surface-variant focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <span className="w-28 shrink-0 text-xs tabular-nums">{time}</span>
                        <span className="truncate font-medium">{e.title}</span>
                      </button>
                    </li>
                  );
                }
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      data-booking={e.id}
                      onClick={() => onSelect(e.raw)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl border border-l-4 px-3 py-2.5 text-left transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                        colors.bg,
                        colors.border,
                        colors.accent,
                        highlightId === e.id && 'ring-2 ring-primary',
                      )}
                    >
                      <span className="w-28 shrink-0 text-xs font-medium tabular-nums text-on-surface-variant">{time}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-on-surface">{e.title}</span>
                        {(e.subtitle || e.provider) && (
                          <span className="block truncate text-xs text-on-surface-variant">
                            {[e.subtitle, e.provider].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </span>
                      <StatusBadge status={e.status} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
    </div>
  );
}
