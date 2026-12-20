import * as React from 'react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/** What to show when a list has nothing in it yet, and what to do next. */
export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-5 py-8 text-center', className)}>
      {icon && (
        <div className="mb-3.5 flex size-11 items-center justify-center rounded-xl border border-border bg-surface-container text-on-surface-variant [&_svg]:size-5">
          {icon}
        </div>
      )}
      <p className="text-[0.9375rem] font-semibold text-on-surface">{title}</p>
      {description && <p className="mt-1.5 max-w-md text-[0.8125rem] leading-relaxed text-on-surface-variant">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
