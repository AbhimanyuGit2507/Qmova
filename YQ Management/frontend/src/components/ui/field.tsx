import * as React from 'react';
import { cn } from '@/lib/utils';

export interface FieldProps {
  label: React.ReactNode;
  /** Help text under the control. */
  hint?: React.ReactNode;
  /** Error text; also marks the control invalid for screen readers. */
  error?: React.ReactNode;
  required?: boolean;
  className?: string;
  /** A single input, select or textarea. */
  children: React.ReactElement<Record<string, unknown>>;
}

/**
 * Label + control + hint/error, wired for accessibility: the label points
 * at the control, and the hint/error are read out with it.
 */
export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const autoId = React.useId();
  const id = (children.props.id as string | undefined) ?? autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [children.props['aria-describedby'] as string | undefined, hintId, errorId]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-on-surface">
        {label}
        {required && (
          <span className="ml-0.5 text-danger" aria-hidden>
            *
          </span>
        )}
      </label>
      {React.cloneElement(children, {
        id,
        required: required || children.props.required,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : children.props['aria-invalid'],
      })}
      {hint && !error && (
        <p id={hintId} className="text-[0.8125rem] text-on-surface-variant">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-[0.8125rem] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
