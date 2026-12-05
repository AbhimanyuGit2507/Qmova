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
        'relative flex min-h-14 cursor-pointer items-start gap-4 rounded-2xl border-2 p-4 transition-colors',
        'focus-within:ring-3 focus-within:ring-ring/40',
        checked ? 'border-primary bg-primary/5' : 'border-border bg-card hover:bg-surface-container-low',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
      style={checked && accentColor ? { borderColor: accentColor, backgroundColor: `${accentColor}12` } : undefined}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="mt-1 size-5 shrink-0"
        style={accentColor ? { accentColor } : undefined}
      />
      <div className="min-w-0 flex-1">{children}</div>
    </label>
  );
}
