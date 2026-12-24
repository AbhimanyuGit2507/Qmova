import * as React from 'react';
import { Switch } from '../ui';

interface SwitchRowProps {
  label: string;
  hint?: React.ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Shown instead of the switch, for example an upgrade button. */
  locked?: React.ReactNode;
  /** Settings that only matter while the switch is on. */
  children?: React.ReactNode;
}

/** One on/off setting: what it does, the switch, and what belongs to it. */
export function SwitchRow({ label, hint, checked, onChange, locked, children }: SwitchRowProps) {
  return (
    <div className="rounded-xl border border-border bg-surface-container-low/50 p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-on-surface">{label}</p>
          {hint && <p className="mt-0.5 text-xs text-on-surface-variant">{hint}</p>}
        </div>
        {locked ?? <Switch aria-label={label} checked={checked} onCheckedChange={onChange} />}
      </div>
      {!locked && checked && children && <div className="mt-4 space-y-4 border-t border-border pt-4">{children}</div>}
    </div>
  );
}
