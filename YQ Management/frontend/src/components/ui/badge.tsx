import * as React from 'react';
import { cn } from '@/lib/utils';
import { getStatusMeta, TONE_CLASSES, type StatusTone } from '@/lib/visit-status';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
  variant?: 'soft' | 'solid' | 'outline';
  size?: 'sm' | 'md';
  /** Show a small coloured dot before the text. */
  dot?: boolean;
}

export function Badge({
  tone = 'neutral',
  variant = 'soft',
  size = 'md',
  dot,
  className,
  children,
  ...props
}: BadgeProps) {
  const t = TONE_CLASSES[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold',
        size === 'sm' ? 'px-2 py-0.5 text-[0.6875rem] leading-4' : 'px-2.5 py-0.5 text-xs leading-4',
        variant === 'outline' ? cn('border bg-transparent', t.outline) : t[variant],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden
          className={cn('size-1.5 rounded-full', variant === 'solid' ? 'bg-current' : t.dot)}
        />
      )}
      {children}
    </span>
  );
}

export interface StatusBadgeProps extends Omit<BadgeProps, 'tone' | 'children'> {
  status: string | null | undefined;
  /** Override the default label. */
  label?: React.ReactNode;
}

/** Visit / appointment status, with the same colour and wording everywhere. */
export function StatusBadge({ status, label, className, ...props }: StatusBadgeProps) {
  const meta = getStatusMeta(status);
  return (
    <Badge
      tone={meta.tone}
      dot
      className={cn(meta.pulse && 'motion-safe:animate-pulse', className)}
      {...props}
    >
      {label ?? meta.label}
    </Badge>
  );
}
