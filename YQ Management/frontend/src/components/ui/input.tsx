import * as React from 'react';
import { cn } from '@/lib/utils';

/** Shared look for text inputs, textareas and select triggers. */
export const fieldBase =
  'w-full rounded-lg border border-input bg-surface-container-lowest px-3 text-[0.8125rem] text-on-surface transition-colors placeholder:text-outline focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/20';

/** Customer surfaces: 48px high, 16px text on phones so iOS Safari never zooms. */
export const touchField = 'h-12 text-base sm:text-sm';

type InputProps = React.ComponentProps<'input'> & { inputSize?: 'default' | 'touch' };

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, inputSize = 'default', ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        fieldBase,
        'h-9 py-1.5 file:border-0 file:bg-transparent file:text-[0.8125rem] file:font-medium',
        inputSize === 'touch' && touchField,
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<'textarea'>>(
  ({ className, rows = 3, ...props }, ref) => (
    <textarea ref={ref} rows={rows} className={cn(fieldBase, 'min-h-20 py-2', className)} {...props} />
  ),
);
Textarea.displayName = 'Textarea';

export { Input, Textarea };
