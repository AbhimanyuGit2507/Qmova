import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { tr } from '@/lib/i18n';

/** "How many people are coming?" for tables, groups and events. `guests` leaves out the customer. */
export function PeopleStepper({ guests, onChange }: { guests: number; onChange: (guests: number) => void }) {
  return (
    <div role="group" aria-labelledby="people-label" className="flex flex-col gap-1.5">
      <span id="people-label" className="text-sm font-medium text-on-surface">
        {tr('How many people are coming?')}
      </span>
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          className="min-h-12 min-w-12"
          aria-label={tr('One fewer')}
          disabled={guests === 0}
          onClick={() => onChange(guests - 1)}
        >
          <Minus aria-hidden="true" />
        </Button>
        <output aria-live="polite" aria-labelledby="people-label" className="w-12 text-center text-xl font-bold tabular-nums">
          {guests + 1}
        </output>
        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          className="min-h-12 min-w-12"
          aria-label={tr('One more')}
          disabled={guests >= 99}
          onClick={() => onChange(guests + 1)}
        >
          <Plus aria-hidden="true" />
        </Button>
        <span className="text-sm text-on-surface-variant">{tr('Including you')}</span>
      </div>
    </div>
  );
}
