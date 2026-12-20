import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Cohesive Vercel-inspired SaaS section panel used across Settings and structured
 * configuration pages: hairline border, subtle card background, crisp divider bars.
 */
const SectionCard = React.forwardRef<HTMLDivElement, React.ComponentProps<'div'>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none',
        className,
      )}
      {...props}
    />
  ),
);
SectionCard.displayName = 'SectionCard';

function SectionCardHeader({
  title,
  description,
  icon,
  actions,
  className,
  children,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      {children ? (
        children
      ) : (
        <>
          <div className="min-w-0 space-y-0.5">
            {title && (
              <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-on-surface">
                {icon && <span className="shrink-0 text-on-surface-variant [&_svg]:size-[18px]">{icon}</span>}
                <span>{title}</span>
              </h2>
            )}
            {description && (
              <p className="text-sm leading-relaxed text-on-surface-variant">{description}</p>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </>
      )}
    </div>
  );
}

function SectionCardBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('p-5', className)} {...props} />;
}

function SectionCardFooter({
  hint,
  className,
  children,
}: {
  hint?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-t border-border bg-surface-container-low/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0 text-[0.8125rem] text-on-surface-variant">{hint}</div>
      <div className="flex shrink-0 items-center justify-end gap-2">{children}</div>
    </div>
  );
}

export {
  SectionCard,
  SectionCardHeader,
  SectionCardBody,
  SectionCardFooter,
};

