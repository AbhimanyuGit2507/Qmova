import * as React from 'react';
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const DIALOG_SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-3xl',
  '2xl': 'max-w-4xl',
  full: 'max-w-5xl',
} as const;

export type DialogSize = keyof typeof DIALOG_SIZES;

const Dialog = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<'div'> & {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    size?: DialogSize;
    /** Omit default outer padding when composing with DialogHeader / DialogBody / DialogFooter. */
    flush?: boolean;
  }
>(({ className, children, open, onOpenChange, size = 'md', flush = false, ...props }, ref) => {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-[140] overscroll-contain bg-zinc-950/55 backdrop-blur-xs transition-opacity duration-200 dark:bg-black/80 data-[open]:opacity-100 data-[closed]:opacity-0" />
        <DialogPrimitive.Viewport className="fixed inset-0 z-[150] flex min-h-full items-center justify-center overflow-y-auto p-4 pointer-events-none">
          <DialogPrimitive.Popup
            ref={ref}
            className={cn(
              'relative w-full pointer-events-auto overscroll-contain rounded-xl border border-border bg-card text-card-foreground shadow-xl transition-all duration-200 dark:shadow-2xl data-[open]:scale-100 data-[open]:opacity-100 data-[closed]:scale-95 data-[closed]:opacity-0',
              DIALOG_SIZES[size],
              flush ? 'flex max-h-[88dvh] flex-col overflow-hidden p-0' : 'p-6',
              className,
            )}
            {...props}
          >
            {children}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
});
Dialog.displayName = 'Dialog';

const DialogTrigger = DialogPrimitive.Trigger;

const DialogClose = DialogPrimitive.Close;

const DialogTitle = React.forwardRef<
  HTMLHeadingElement,
  React.ComponentProps<'h3'>
>(({ className, ...props }, ref) => (
  // Primitive parts, so the dialog is announced with its title and description.
  <DialogPrimitive.Title
    ref={ref}
    render={<h3 />}
    className={cn('text-[0.9375rem] font-semibold leading-snug tracking-tight text-on-surface', className)}
    {...props}
  />
));
DialogTitle.displayName = 'DialogTitle';

const DialogDescription = React.forwardRef<
  HTMLParagraphElement,
  React.ComponentProps<'p'>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-xs leading-relaxed text-on-surface-variant', className)}
    {...props}
  />
));
DialogDescription.displayName = 'DialogDescription';

function DialogHeader({
  className,
  onClose,
  children,
  ...props
}: React.ComponentProps<'div'> & { onClose?: () => void }) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3',
        className,
      )}
      {...props}
    >
      <div className="min-w-0 space-y-1">{children}</div>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface cursor-pointer"
        >
          <X className="size-4" strokeWidth={1.75} />
        </button>
      ) : (
        <DialogPrimitive.Close
          aria-label="Close dialog"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface cursor-pointer"
        >
          <X className="size-4" strokeWidth={1.75} />
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('min-h-0 flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5', className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-end gap-2 border-t border-border bg-surface-container-low/60 px-4 py-2.5',
        className,
      )}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogBody,
  DialogFooter,
};
