import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Settings2, X } from 'lucide-react';
import { Button } from '@/components/ui';

/**
 * Side panel that holds the stage / connection editor.
 *
 * Keyboard behaviour: focus moves to the panel heading when it opens or when a
 * different item is selected (`focusKey`), Escape closes it, and focus goes back
 * to where it was when the panel closes.
 */
export function InspectorShell({
  title,
  subtitle,
  focusKey,
  onClose,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  /** Changes whenever a different stage / connection is opened. */
  focusKey: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const headingId = React.useId();
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const reduceMotion = useReducedMotion();

  // Remember what had focus before the panel opened, to give it back on close.
  const returnFocusRef = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => {
    const active = document.activeElement;
    returnFocusRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
    return () => {
      const el = returnFocusRef.current;
      if (el && document.contains(el)) el.focus();
    };
  }, []);

  React.useEffect(() => {
    headingRef.current?.focus();
  }, [focusKey]);

  return (
    <motion.aside
      aria-labelledby={headingId}
      initial={reduceMotion ? false : { opacity: 0, x: 28 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 28 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) {
          e.stopPropagation();
          onClose();
        }
      }}
      className="flex w-full shrink-0 flex-col overflow-y-auto border-l border-border bg-surface lg:w-[420px]"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="rounded-lg bg-primary/10 p-1.5 text-primary" aria-hidden>
            <Settings2 className="size-4" />
          </span>
          <div className="min-w-0">
            <h3
              id={headingId}
              ref={headingRef}
              tabIndex={-1}
              className="text-sm font-bold text-on-surface outline-none"
            >
              {title}
            </h3>
            <p className="truncate text-xs text-on-surface-variant">{subtitle}</p>
          </div>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close panel">
          <X className="size-4" aria-hidden />
        </Button>
      </header>
      <div className="flex-1 p-5">{children}</div>
      {footer && (
        <footer className="sticky bottom-0 border-t border-border bg-surface px-5 py-3">{footer}</footer>
      )}
    </motion.aside>
  );
}
