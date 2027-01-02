import * as React from 'react';
import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Spinner } from './spinner';

/**
 * On touch screens every button can be hit a little outside its edge (the
 * `after` layer), so compact rows keep their look and are still easy to tap.
 *
 * Sizes: `default` is 36px tall (clean desktop density aligned with inputs);
 * `lg` (44px) is for primary customer actions on phones and kiosks.
 */
const buttonVariants = cva(
  'group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent text-sm font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/35 disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:inset-x-0 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90 active:bg-primary/80',
        // Signal yellow: only for calling someone, so it always means "your turn".
        call: 'bg-call text-call-foreground shadow-xs hover:bg-call-hover',
        secondary: 'bg-surface-container text-on-surface hover:bg-surface-container-high',
        outline:
          'border-border bg-surface-container-lowest text-on-surface shadow-xs hover:bg-surface-container-low',
        ghost: 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container',
        destructive: 'bg-red-600 text-white shadow-xs hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500',
        'destructive-soft': 'bg-danger-soft text-danger hover:opacity-90',
        success: 'bg-emerald-700 text-white shadow-xs hover:bg-emerald-800',
        link: 'h-auto px-0 text-[var(--brand-ink,var(--primary))] underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-9 px-3 text-[0.8125rem]',
        default: 'h-10 px-4 text-sm',
        lg: 'h-11 rounded-xl px-5 text-[0.9375rem]',
        icon: 'size-10',
        'icon-sm': 'size-9',
        'icon-lg': 'size-11 rounded-xl',
        // Customer surfaces: 44px tap target, 16px text on phones (no iOS zoom).
        touch: 'h-11 rounded-xl px-4 text-base sm:text-sm',
        'icon-touch': 'size-11 rounded-xl',
        // Older names, kept so existing screens keep working.
        xs: 'h-8 px-2.5 text-xs',
        'icon-xs': 'size-8',
      },
      block: { true: 'w-full', false: '' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends Omit<ButtonPrimitive.Props, 'children'>,
    VariantProps<typeof buttonVariants> {
  children?: React.ReactNode;
  /** Shows a spinner, keeps the button's width and blocks clicks. */
  loading?: boolean;
}

function Button({
  className,
  variant,
  size,
  block,
  loading,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size, block }), className)}
      {...props}
    >
      {loading ? (
        <>
          <span className="invisible inline-flex items-center gap-2">{children}</span>
          <Spinner className="absolute" />
        </>
      ) : (
        children
      )}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
