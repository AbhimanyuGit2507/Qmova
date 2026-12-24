import { cn } from '@/lib/utils';

/** Tick the services something is for. */
export function ServicePicker({
  label,
  hint,
  services,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  services: { id: string; name: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-on-surface">{label}</legend>
      {hint && <p className="text-xs text-on-surface-variant">{hint}</p>}
      {services.length === 0 ? (
        <p className="text-sm text-on-surface-variant">You have no services yet.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {services.map((s) => {
            const on = value.includes(s.id);
            return (
              <label
                key={s.id}
                className={cn(
                  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors sm:min-h-9',
                  on
                    ? 'border-primary bg-info-soft text-primary'
                    : 'border-border bg-surface-container-low/50 text-on-surface hover:bg-surface-container',
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => onChange(on ? value.filter((id) => id !== s.id) : [...value, s.id])}
                  className="size-4 accent-primary"
                />
                {s.name}
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
