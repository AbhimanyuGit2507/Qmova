import * as React from 'react';
import { cn } from '@/lib/utils';

export interface MetricTileProps {
  label: React.ReactNode;
  value: React.ReactNode;
  sublabel?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
  density?: 'default' | 'compact';
  className?: string;
}

const TONE_ICON_BG: Record<NonNullable<MetricTileProps['tone']>, string> = {
  default: 'bg-surface-container text-on-surface-variant',
  primary: 'bg-info-soft text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

/** Compact Vercel-inspired metric card with hairline border and tabular numerals. */
export function MetricTile({
  label,
  value,
  sublabel,
  icon,
  tone = 'default',
  density = 'default',
  className,
}: MetricTileProps) {
  const isCompact = density === 'compact';

  return (
    <div
      className={cn(
        'flex flex-col justify-between rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none',
        isCompact ? 'gap-1 px-3 py-2.5' : 'gap-2 p-3.5',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-on-surface-variant">{label}</span>
        {icon && (
          <span
            className={cn(
              'inline-flex shrink-0 items-center justify-center rounded-md',
              isCompact ? 'size-6 [&_svg]:size-3.5' : 'size-7 rounded-lg [&_svg]:size-3.5',
              TONE_ICON_BG[tone],
            )}
          >
            {icon}
          </span>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <div
          className={cn(
            'font-semibold tracking-tight tabular-nums text-on-surface',
            isCompact ? 'text-base sm:text-lg leading-tight' : 'text-lg sm:text-[1.25rem] leading-tight',
          )}
        >
          {value}
        </div>
        {sublabel && (
          <p className="truncate text-[0.6875rem] text-on-surface-variant">{sublabel}</p>
        )}
      </div>
    </div>
  );
}

