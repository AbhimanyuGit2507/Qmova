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

/** Where they are: five names and a line that fills up. */
export function OnboardingStepper({ steps, current, onSelect, className }: StepperProps) {
  return (
    <nav aria-label="Setup progress" className={className}>
      <p className="mb-2 text-[15px] font-semibold text-[#0E1733] sm:hidden">
        Step {current} of {steps.length}: {steps[current - 1]}
      </p>
      <ol className="flex gap-2">
        {steps.map((label, i) => {
          const n = i + 1;
          const done = n < current;
          const active = n === current;
          const body = (
            <>
              <span
                aria-hidden
                className={cn('h-1.5 w-full rounded-full transition-colors', done ? 'bg-[#0E1733]' : active ? 'bg-[#FFC629]' : 'bg-[#D5DCEC]')}
              />
              <span
                className={cn(
                  'sr-only items-center gap-1.5 text-[15px] sm:not-sr-only sm:flex',
                  active ? 'font-semibold text-[#0E1733]' : 'font-medium text-[#45506E]',
                )}
              >
                {done && <Check className="size-4" aria-hidden />}
                {label}
                <span className="sr-only">{done ? ', done' : active ? ', current step' : ', not started'}</span>
              </span>
            </>
          );
          return (
            <li key={label} aria-current={active ? 'step' : undefined} className="flex-1">
              {done && onSelect ? (
                <button
                  type="button"
                  onClick={() => onSelect(n)}
                  className="flex min-h-11 w-full cursor-pointer flex-col gap-2 rounded-lg pt-1 text-left outline-none hover:opacity-80 focus-visible:ring-3 focus-visible:ring-[#FFC629]"
                >
                  {body}
                </button>
              ) : (
                <span className="flex min-h-11 flex-col gap-2 pt-1">{body}</span>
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
  /** Id of the form the main button sends, when it stands outside it. */
  form?: string;
}

/** Back / Next row shared by the steps. */
export function StepFooter({ onBack, backLabel = 'Back', nextLabel, loading, disabled, form }: FooterProps) {
  return (
    <div className="mt-2 flex flex-col-reverse items-stretch gap-3 border-t border-[#D5DCEC] pt-6 sm:flex-row sm:items-center sm:justify-between">
      {onBack ? (
        <Button type="button" variant="ghost" size="lg" onClick={onBack} disabled={loading} className="text-[16px] text-[#45506E] hover:text-[#0E1733]">
          {backLabel}
        </Button>
      ) : (
        <span />
      )}
      <Button
        type="submit"
        form={form}
        size="lg"
        loading={loading}
        disabled={disabled}
        className="h-13 rounded-full border-0 bg-[#FFC629] px-9 text-[17px] font-semibold text-[#090E20] hover:bg-[#FFD65C]"
      >
        {nextLabel}
      </Button>
    </div>
  );
}
