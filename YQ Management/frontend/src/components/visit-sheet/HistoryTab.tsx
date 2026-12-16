import { cn } from '@/lib/utils';
import { formatDateTime, getSteps } from './helpers';
import { Section, type VisitTabProps } from './parts';
import { useBranchZone } from '@/hooks/useBranchZone';

interface TimelineEvent {
  label: string;
  at: string | Date;
  dot: string;
}

export function getTimeline(visit: AnyFixMe): TimelineEvent[] {
  const steps = getSteps(visit);
  const events: (TimelineEvent | null)[] = [
    visit.createdAt ? { label: 'Created / booked', at: visit.createdAt, dot: 'bg-outline' } : null,
    visit.waitingStart || visit.checkInTime
      ? { label: 'Checked in / waiting', at: visit.waitingStart || visit.checkInTime, dot: 'bg-warning' }
      : null,
    visit.serviceStart || steps.some((s) => s.activatedAt)
      ? {
          label: 'Service in progress',
          at: visit.serviceStart || steps.find((s) => s.activatedAt)?.activatedAt,
          dot: 'bg-info',
        }
      : null,
    visit.completedAt ? { label: 'Completed', at: visit.completedAt, dot: 'bg-success' } : null,
  ];
  return events.filter((e): e is TimelineEvent => !!e && !!e.at);
}

/** Timeline of this visit. Earlier visits live in the customer panel below it. */
export function HistoryTab({ visit }: VisitTabProps) {
  const tz = useBranchZone(visit.locationId);
  const timeline = getTimeline(visit);
  if (timeline.length === 0) return null;
  return (
    <Section title="This visit">
      <ol className="relative ml-2 flex flex-col gap-4 border-l-2 border-border pl-4">
        {timeline.map((e) => (
          <li key={e.label} className="relative">
            <span className={cn('absolute -left-[23px] top-1 size-2.5 rounded-full ring-4 ring-card', e.dot)} />
            <p className="text-xs font-semibold text-on-surface">{e.label}</p>
            <p className="font-mono text-[11px] text-on-surface-variant">{formatDateTime(e.at, tz)}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
