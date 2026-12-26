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
 * Light-mode editorial stepper matching Qmova's moon/paper canvas with
 * crisp navy and yellow active states.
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
                  'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all',
                  done && 'bg-[#090E20] text-[#FFC629]',
                  active && 'bg-[#FFC629] text-[#090E20] ring-4 ring-[#FFC629]/25',
                  !done && !active && 'border border-[#D5DCEC] bg-white text-[#5F6B8C]',
                )}
              >
                {done ? <Check className="size-3.5 stroke-[2.5]" /> : n}
              </span>
              <span
                className={cn(
                  'hidden text-[13px] font-semibold sm:inline transition-colors',
                  active ? 'text-[#0E1733]' : done ? 'text-[#45506E]' : 'text-[#5F6B8C]',
                )}
              >
                {label}
              </span>
              <span className="sr-only">
                {done ? ', completed' : active ? ', current step' : ', not started'}
              </span>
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
                  className="flex cursor-pointer items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-[#FFC629]/40"
                >
                  {body}
                </button>
              ) : (
                <span className="flex items-center gap-2">{body}</span>
              )}
              {i < steps.length - 1 && (
                <span
                  aria-hidden
                  className={cn(
                    'h-[2px] flex-1 rounded-full transition-colors',
                    done ? 'bg-[#090E20]' : 'bg-[#D5DCEC]',
                  )}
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

/** Back / Next row shared across onboarding steps with a yellow main button. */
export function StepFooter({ onBack, backLabel = 'Back', nextLabel, loading, disabled }: FooterProps) {
  return (
    <div className="mt-2 flex flex-col-reverse items-stretch gap-3 border-t border-[#E9EEF9] pt-5 sm:flex-row sm:items-center sm:justify-between">
      {onBack ? (
        <Button type="button" variant="ghost" onClick={onBack} disabled={loading} className="text-[#45506E] hover:text-[#0E1733]">
          {backLabel}
        </Button>
      ) : (
        <span />
      )}
      <Button
        type="submit"
        size="lg"
        loading={loading}
        disabled={disabled}
        className="rounded-full bg-[#FFC629] px-7 font-semibold text-[#090E20] hover:bg-[#FFD65C] border-0 shadow-xs"
      >
        {nextLabel}
      </Button>
    </div>
  );
}
