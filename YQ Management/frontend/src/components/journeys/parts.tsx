import * as React from 'react';
import { cn } from '@/lib/utils';
import { fieldBase } from '@/components/ui';

/** A group of related settings with a visible heading. */
export function Section({
  title,
  aside,
  children,
}: {
  title: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 id={id} className="text-label-caps uppercase text-primary">
          {title}
        </h4>
        {aside && <span className="text-xs text-on-surface-variant">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** Checkbox with a title and a one-line explanation, all one click target. */
export function ToggleRow({
  checked,
  onChange,
  label,
  description,
  disabled,
  className,
}: {
  checked: boolean;
  onChange?: (checked: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const descId = React.useId();
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface-container-lowest p-3 transition-colors hover:bg-surface-container-low',
        'has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40',
        disabled && 'cursor-not-allowed opacity-60 hover:bg-surface-container-lowest',
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
        aria-describedby={description ? descId : undefined}
        className="mt-0.5 size-4 shrink-0 accent-primary"
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-on-surface">{label}</span>
        {description && (
          <span id={descId} className="block text-xs text-on-surface-variant">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}

/** Native select styled like the text inputs. Use inside <Field>. */
export const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentProps<'select'>>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(fieldBase, 'h-10 py-2', className)} {...props}>
      {children}
    </select>
  ),
);
NativeSelect.displayName = 'NativeSelect';
