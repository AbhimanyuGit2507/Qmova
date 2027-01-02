import * as React from 'react';
import { Select as SelectPrimitive } from '@base-ui/react/select';
import { cn } from '@/lib/utils';
import { fieldBase } from './input';

export interface SelectProps {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  children?: React.ReactNode;
}

/** What each choice is called. Without this the closed dropdown shows the stored value. */
function labelsOf(children: React.ReactNode, into = new Map<string, React.ReactNode>()) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<{ value?: string; children?: React.ReactNode }>(child)) return;
    if (child.type === SelectItem) into.set(String(child.props.value), child.props.children);
    else labelsOf(child.props.children, into);
  });
  return into;
}

/** Dropdown. Use with <SelectItem>. Works inside <Field>. */
function Select({
  value,
  defaultValue,
  onValueChange,
  placeholder,
  disabled,
  name,
  className,
  children,
  ...triggerProps
}: SelectProps) {
  const labels = labelsOf(children);
  return (
    <SelectPrimitive.Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={(v) => onValueChange?.(v as string | null)}
      disabled={disabled}
      name={name}
    >
      <SelectPrimitive.Trigger
        className={cn(fieldBase, 'flex h-10 items-center justify-between gap-2 py-2 text-left', className)}
        {...triggerProps}
      >
        <SelectPrimitive.Value
          className="truncate data-[placeholder]:text-outline"
          placeholder={placeholder}
        >
          {(chosen: string | null) =>
            chosen === null || chosen === undefined || (chosen === '' && !labels.has(''))
              ? placeholder
              : (labels.get(chosen) ?? chosen)
          }
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon className="shrink-0 text-on-surface-variant">
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden fill="none">
            <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner sideOffset={6} className="z-[200] outline-none">
          <SelectPrimitive.Popup className="max-h-[var(--available-height)] min-w-[var(--anchor-width)] overflow-y-auto rounded-xl border border-border bg-surface-container-lowest p-1 text-on-surface shadow-lg outline-none">
            <SelectPrimitive.List>{children}</SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

function SelectItem({
  className,
  children,
  value,
  disabled,
}: {
  className?: string;
  children?: React.ReactNode;
  value: string;
  disabled?: boolean;
}) {
  return (
    <SelectPrimitive.Item
      value={value}
      disabled={disabled}
      className={cn(
        'relative flex min-h-9 w-full cursor-default select-none items-center rounded-md py-2 pl-8 pr-3 text-sm outline-none data-[highlighted]:bg-surface-container data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
    >
      <SelectPrimitive.ItemIndicator className="absolute left-2.5 flex items-center text-primary">
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden fill="none">
          <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </SelectPrimitive.ItemIndicator>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectItem };
