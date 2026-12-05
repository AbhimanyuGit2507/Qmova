import React from 'react';
import { cn } from '@/lib/utils';
import type { VisitActionsController } from './useVisitActions';

/** What every tab receives. */
export interface VisitTabProps {
  visit: AnyFixMe;
  controller: VisitActionsController;
  /** Position in the Today list (0 when first or not in the list). */
  peopleAhead: number;
  /** Customer currently being served in the same queue, for estimates. */
  activeServingVisit?: AnyFixMe;
}

export function Section({
  title,
  action,
  children,
  className,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('flex flex-col gap-2', className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-2">
          {title && (
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">{title}</h4>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Label above a value, for the key-facts grid. */
export function Fact({
  label,
  children,
  className,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0 rounded-lg bg-surface-container px-3 py-2', className)}>
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-semibold text-on-surface">{children}</dd>
    </div>
  );
}

/** Native select styled like the shared inputs. */
export const selectClass =
  'h-9 w-full rounded-lg border border-input bg-surface-container-lowest px-2.5 text-sm text-on-surface outline-none transition-colors focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/25 disabled:opacity-50';
