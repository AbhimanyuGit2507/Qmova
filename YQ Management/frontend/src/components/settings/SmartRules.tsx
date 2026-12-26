import Link from 'next/link';
import type { LocationDraft } from '@/lib/location-draft';
import type { SectionProps } from './BranchSettings';
import { Switch } from '../ui';

const RULES: { key: keyof LocationDraft; title: string; body: string }[] = [
  {
    key: 'ruleAutoQueue',
    title: 'Move bookings to the waiting line 15 min before start',
    body: 'Booked customers can be called without checking in first. No message is sent. Services that need a manual check-in are left alone.',
  },
  {
    key: 'ruleStopWalkIns',
    title: 'Stop walk-ins when the wait runs past closing',
    body: 'Customers can no longer join online, by WhatsApp or at a kiosk once the line would still be waiting at closing time. Nobody already waiting is removed, and your team can still add people.',
  },
  {
    key: 'ruleCompleteOnCallNext',
    title: 'Complete my current customer when I call the next one',
    body: 'Call Next finishes the visit you are serving first. Unpaid visits, and visits with stages still ahead, stay open and the desk is told why.',
  },
];

/** Branch automation switches. What changes live visits starts off. */
export function SmartRulesFields({ draft, set }: SectionProps) {
  return (
    <div className="space-y-3">
      {RULES.map((rule) => (
        <div
          key={rule.key}
          className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-3.5"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-on-surface">{rule.title}</p>
            <p className="text-xs text-on-surface-variant">{rule.body}</p>
          </div>
          <Switch
            checked={draft[rule.key] as boolean}
            onCheckedChange={(on) => set({ [rule.key]: on } as Partial<LocationDraft>)}
            aria-label={rule.title}
          />
        </div>
      ))}
      <p className="text-xs text-on-surface-variant">
        Alerts for long waits are set in{' '}
        <Link href="/dashboard/settings/sla" className="font-medium text-primary hover:underline">
          Waiting time alerts
        </Link>
        .
      </p>
    </div>
  );
}
