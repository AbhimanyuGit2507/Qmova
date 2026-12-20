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
 * crisp night-ink and marigold active states.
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
                  done && 'bg-[#06141D] text-[#F5A623]',
                  active && 'bg-[#F5A623] text-[#06141D] ring-4 ring-[#F5A623]/25',
                  !done && !active && 'border border-[#D3DDE4] bg-white text-[#6F8494]',
                )}
              >
                {done ? <Check className="size-3.5 stroke-[2.5]" /> : n}
              </span>
              <span
                className={cn(
                  'hidden text-[13px] font-semibold sm:inline transition-colors',
                  active ? 'text-[#0A1E2B]' : done ? 'text-[#46596A]' : 'text-[#6F8494]',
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
                  className="flex cursor-pointer items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-[#F5A623]/40"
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
                    done ? 'bg-[#06141D]' : 'bg-[#D3DDE4]',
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

/** Back / Next row shared across onboarding steps with marigold primary CTA. */
export function StepFooter({ onBack, backLabel = 'Back', nextLabel, loading, disabled }: FooterProps) {
  return (
    <div className="mt-2 flex flex-col-reverse items-stretch gap-3 border-t border-[#E6ECF0] pt-5 sm:flex-row sm:items-center sm:justify-between">
      {onBack ? (
        <Button type="button" variant="ghost" onClick={onBack} disabled={loading} className="text-[#46596A] hover:text-[#0A1E2B]">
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
        className="rounded-full bg-[#F5A623] px-7 font-semibold text-[#06141D] hover:bg-[#FFC046] border-0 shadow-xs"
      >
        {nextLabel}
      </Button>
    </div>
  );
}
