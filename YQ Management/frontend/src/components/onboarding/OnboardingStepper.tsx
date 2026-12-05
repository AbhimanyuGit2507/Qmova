import * as React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';

interface StepperProps {
  steps: readonly string[];
  /** 1-based number of the current step. */
  current: number;
  /** Lets owners jump back to a finished step. */
  onSelect?: (step: number) => void;
  className?: string;
}

/**
 * Progress indicator for the setup steps. A numbered list with the current
 * step marked via aria-current, so screen readers hear "Step 2 of 3".
 */
export function OnboardingStepper({ steps, current, onSelect, className }: StepperProps) {
  return (
    <nav aria-label="Setup progress" className={className}>
      <p className="sr-only">
        Step {current} of {steps.length}: {steps[current - 1]}
      </p>
      <ol className="flex items-center gap-2">
        {steps.map((label, i) => {
          const n = i + 1;
          const done = n < current;
          const active = n === current;
          const body = (
            <>
              <span
                aria-hidden
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors',
                  done && 'bg-primary text-white',
                  active && 'bg-primary text-white ring-4 ring-primary/20',
                  !done && !active && 'bg-surface-container text-on-surface-variant',
                )}
              >
                {done ? <Check className="size-4" /> : n}
              </span>
              <span
                className={cn(
                  'hidden text-sm font-medium sm:inline',
                  active ? 'text-on-surface' : 'text-on-surface-variant',
                )}
              >
                {label}
              </span>
              <span className="sr-only">{done ? ', completed' : active ? ', current step' : ', not started'}</span>
            </>
          );
          return (
            <li
              key={label}
              aria-current={active ? 'step' : undefined}
              className={cn('flex items-center gap-2', i < steps.length - 1 && 'flex-1')}
            >
              {done && onSelect ? (
                <button
                  type="button"
                  onClick={() => onSelect(n)}
                  className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  {body}
                </button>
              ) : (
                <span className="flex items-center gap-2">{body}</span>
              )}
              {i < steps.length - 1 && (
                <span
                  aria-hidden
                  className={cn('h-0.5 flex-1 rounded-full', done ? 'bg-primary' : 'bg-surface-container-high')}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

interface FooterProps {
  onBack?: () => void;
  backLabel?: string;
  nextLabel: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
}

/** Back / Next row shared by the steps. Next submits the surrounding form. */
export function StepFooter({ onBack, backLabel = 'Back', nextLabel, loading, disabled }: FooterProps) {
  return (
    <div className="mt-2 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
      {onBack ? (
        <Button type="button" variant="ghost" onClick={onBack} disabled={loading}>
          {backLabel}
        </Button>
      ) : (
        <span />
      )}
      <Button type="submit" size="lg" loading={loading} disabled={disabled}>
        {nextLabel}
      </Button>
    </div>
  );
}
