import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ChoiceCardProps {
  /** `radio` for pick-one lists, `checkbox` for pick-many. */
  type: 'radio' | 'checkbox';
  checked: boolean;
  onChange: () => void;
  /** Radios in the same list share a name. */
  name?: string;
  /** The business's brand colour, used for the selected outline. */
  accentColor?: string;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * A large, tappable option (location, service...). The real input stays in
 * the page for keyboards and screen readers; the card is its visible label.
 */
export function ChoiceCard({
  type,
  checked,
  onChange,
  name,
  accentColor,
  disabled,
  className,
  children,
}: ChoiceCardProps) {
  return (
    <label
      className={cn(
        'relative flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors',
        'focus-within:ring-2 focus-within:ring-ring/35',
        checked ? 'border-primary bg-primary/5 ring-1 ring-primary/25' : 'border-border bg-card hover:bg-surface-container-low',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
      style={
        checked && accentColor
          ? {
              borderColor: accentColor,
              backgroundColor: `color-mix(in oklab, ${accentColor} 8%, var(--card))`,
            }
          : undefined
      }
    >
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="mt-0.5 size-4 shrink-0"
        style={accentColor ? { accentColor } : undefined}
      />
      <div className="min-w-0 flex-1">{children}</div>
    </label>
  );
}
