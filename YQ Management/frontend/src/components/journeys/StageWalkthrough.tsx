import * as React from 'react';
import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { JourneyStep } from '@/types/journey';

/** The journey as the customer experiences it: stages in order, each one a button. */
export function StageWalkthrough({
  steps,
  selectedStepId,
  onStepClick,
}: {
  steps: JourneyStep[];
  selectedStepId?: string | null;
  onStepClick: (step: JourneyStep) => void;
}) {
  if (steps.length === 0) {
    return <p className="py-1 text-xs text-on-surface-variant">No stages configured yet.</p>;
  }

  return (
    <ol aria-label="Journey stages in order" className="flex items-center gap-1.5 overflow-x-auto py-1.5">
      {steps.map((step, idx) => {
        const selected = !!selectedStepId && step.id === selectedStepId;
        const system = step.type === 'CHECK_IN' || step.type === 'CHECK_OUT';
        return (
          <React.Fragment key={step.id}>
            <li className="shrink-0">
              <button
                type="button"
                onClick={() => onStepClick(step)}
                aria-current={selected ? 'step' : undefined}
                className={cn(
                  'flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                  selected
                    ? 'border-primary bg-primary/10 text-on-surface ring-1 ring-primary/40'
                    : system
                      ? 'border-dashed border-border bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                      : 'border-border bg-surface-container-low text-on-surface hover:border-primary/50',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                    selected ? 'bg-primary text-white' : 'bg-surface-container-high text-on-surface-variant',
                  )}
                >
                  {idx + 1}
                </span>
                <span className={cn('whitespace-nowrap', selected ? 'font-bold' : 'font-semibold')}>
                  {step.name}
                </span>
                {step.isOptional && (
                  <Badge size="sm" tone="neutral">
                    Optional
                  </Badge>
                )}
                {step.roomNumber && (
                  <span className="whitespace-nowrap text-[11px] text-on-surface-variant">Rm {step.roomNumber}</span>
                )}
              </button>
            </li>
            {idx < steps.length - 1 && (
              <li aria-hidden className="shrink-0 text-outline">
                <ChevronRight className="size-3.5" />
              </li>
            )}
          </React.Fragment>
        );
      })}
    </ol>
  );
}
