import * as React from 'react';
import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Spinner } from './spinner';

/**
 * Sizes: `default` is 40px tall (comfortable on staff tablets); `lg` (48px)
 * is for the main customer action on phones and kiosks.
 */
const buttonVariants = cva(
  'group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent text-sm font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-white hover:bg-sky-600 active:bg-sky-700',
        secondary: 'bg-surface-container text-on-surface hover:bg-surface-container-high',
        outline:
          'border-border bg-surface-container-lowest text-on-surface hover:bg-surface-container-low',
        ghost: 'text-on-surface hover:bg-surface-container',
        destructive: 'bg-danger text-white hover:opacity-90 dark:text-zinc-950',
        'destructive-soft': 'bg-danger-soft text-danger hover:opacity-90',
        success: 'bg-success text-white hover:opacity-90 dark:text-zinc-950',
        link: 'h-auto px-0 text-primary underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 px-3 text-[13px]',
        default: 'h-10 px-4',
        lg: 'h-12 rounded-xl px-5 text-base',
        icon: 'size-10',
        'icon-sm': 'size-8',
        'icon-lg': 'size-12 rounded-xl',
        // Older names, kept so existing screens keep working.
        xs: 'h-7 px-2 text-xs',
        'icon-xs': 'size-7',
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
