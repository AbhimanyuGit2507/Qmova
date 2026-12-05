import type * as React from 'react';
import { cn } from '@/lib/utils';

/** Placeholder block shown while content loads. */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn('rounded-md bg-surface-container motion-safe:animate-pulse', className)}
      {...props}
    />
  );
}
