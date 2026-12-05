import * as React from 'react';
import { Switch } from '@base-ui/react/switch';
import { cn } from '@/lib/utils';
import { fieldBase } from '@/components/ui';

/**
 * Small form controls shared by the offering editor and onboarding.
 *
 * NativeSelect: the shared `Select` shows the raw option value rather than its
 * label, so options whose value differs from their label use the native
 * element, styled with the same field tokens.
 */

export const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentProps<'select'>>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(fieldBase, 'h-10 py-2', className)} {...props}>
      {children}
    </select>
  ),
);
NativeSelect.displayName = 'NativeSelect';

export interface SwitchRowProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

/** A labelled on/off switch. The whole row is clickable and keyboard focusable. */
export function SwitchRow({ checked, onCheckedChange, label, description, disabled, className }: SwitchRowProps) {
  const descId = React.useId();
  return (
    <label
      className={cn(
        'flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3 transition-colors',
        'focus-within:ring-3 focus-within:ring-ring/40',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-on-surface">{label}</span>
        {description && (
          <span id={descId} className="mt-0.5 block text-xs text-on-surface-variant">
            {description}
          </span>
        )}
      </span>
      <Switch.Root
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(Boolean(v))}
        disabled={disabled}
        aria-describedby={description ? descId : undefined}
        className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-surface-container-high p-0.5 outline-none transition-colors data-[checked]:bg-primary"
      >
        <Switch.Thumb className="block size-5 rounded-full bg-white shadow-sm transition-transform data-[checked]:translate-x-5" />
      </Switch.Root>
    </label>
  );
}

/** Heading + optional description for a block inside a tab. */
export function SectionHeading({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-on-surface">{title}</h4>
        {description && <p className="mt-0.5 text-xs text-on-surface-variant">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
