import React from 'react';
import { Logo } from '@/components/Logo';
import { Spinner } from './spinner';
import { cn } from '@/lib/utils';

interface WorkspaceLoaderProps {
  label?: string;
  className?: string;
}

/**
 * Full-viewport loading screen aligned with Qmova dashboard theme tokens
 * (`bg-canvas`, `bg-card`, `border-border`, `text-primary`) for both light and dark modes.
 */
export function WorkspaceLoader({
  label = 'Loading workspace...',
  className,
}: WorkspaceLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn(
        'flex min-h-screen w-full items-center justify-center bg-canvas p-6 text-on-surface',
        className,
      )}
    >
      <div className="flex w-full max-w-[290px] flex-col items-center gap-4 rounded-2xl border border-border bg-card px-7 py-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none">
        <Logo width={126} height={20} href="" />
        <Spinner className="size-6 text-primary" label={label} />
        <p className="text-xs font-medium text-on-surface-variant">{label}</p>
      </div>
    </div>
  );
}

