import * as React from 'react';
import { Search } from 'lucide-react';
import { Button, ChoiceCard, Dialog, DialogTitle, EmptyState, Input, Skeleton } from '@/components/ui';

export interface BlueprintIndustry {
  key: string;
  name: string;
  subTypes: { key: string; name: string; description?: string; flowTemplateKey: string }[];
}

export interface StageTemplate {
  key: string;
  name: string;
  steps: { name: string; type?: string }[];
}

/** The arrival check and the end of a visit are part of every service. */
const stagesOf = (t?: StageTemplate) => (t?.steps ?? []).filter((s) => s.type !== 'CHECK_IN' && s.type !== 'CHECK_OUT');

/** Pick ready-made stages for a kind of business, and leave out the ones not needed. */
export function ApplyTemplateDialog({
  open,
  loading,
  catalog,
  templates,
  suggestedKey,
  replaces,
  applying,
  onApply,
  onClose,
}: {
  open: boolean;
  loading: boolean;
  catalog: BlueprintIndustry[];
  templates: StageTemplate[];
  /** The template for this workspace's own kind of business: listed first and picked. */
  suggestedKey?: string;
  /** The service already has stages, which the chosen ones take the place of. */
  replaces: boolean;
  applying: boolean;
  onApply: (templateKey: string, stages: string[]) => void;
  onClose: () => void;
}) {
  const titleId = React.useId();
  const [query, setQuery] = React.useState('');
  const [chosen, setChosen] = React.useState<string | null>(null);
  const [without, setWithout] = React.useState<string[]>([]);

  const picked = chosen ?? suggestedKey ?? '';
  const template = templates.find((t) => t.key === picked);
  const stages = stagesOf(template).map((s) => s.name).filter((name) => !without.includes(name));

  const typesOf = (key: string) =>
    catalog.flatMap((industry) => industry.subTypes.filter((s) => s.flowTemplateKey === key).map((s) => s.name));
  const q = query.trim().toLowerCase();
  const shown = templates
    .filter((t) => stagesOf(t).length > 0 && [t.name, ...typesOf(t.key)].some((name) => name.toLowerCase().includes(q)))
    .sort((a, b) => Number(b.key === suggestedKey) - Number(a.key === suggestedKey) || a.name.localeCompare(b.name));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      aria-labelledby={titleId}
      className="flex max-h-[85vh] max-w-xl flex-col gap-4"
    >
      <div className="space-y-1">
        <DialogTitle id={titleId}>Use ready-made stages</DialogTitle>
        <p className="text-sm text-on-surface-variant">
          Pick your kind of business and untick what you don&apos;t do. You can rename and reorder stages afterwards.
        </p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-outline" aria-hidden />
        <Input
          type="search"
          aria-label="Search kinds of business"
          placeholder="Dentist, café, car wash…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {loading && <Skeleton className="h-40 w-full" />}
        {!loading && shown.length === 0 && (
          <EmptyState title="Nothing matches that" description="Try another word, or add your own stages." />
        )}
        {shown.map((t) => (
          <div key={t.key}>
            <ChoiceCard
              type="radio"
              name="template"
              checked={picked === t.key}
              onChange={() => {
                setChosen(t.key);
                setWithout([]);
              }}
              className="min-h-0 gap-3 rounded-xl border p-3"
            >
              <span className="block text-sm font-semibold text-on-surface">{t.name}</span>
              <span className="block text-xs text-on-surface-variant">{typesOf(t.key).join(', ')}</span>
            </ChoiceCard>
            {picked === t.key && (
              <ul className="ml-4 border-l border-border py-1 pl-4">
                {stagesOf(t).map((s) => (
                  <li key={s.name}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-on-surface">
                      <input
                        type="checkbox"
                        className="size-5 accent-primary"
                        checked={!without.includes(s.name)}
                        onChange={() =>
                          setWithout((list) =>
                            list.includes(s.name) ? list.filter((n) => n !== s.name) : [...list, s.name],
                          )
                        }
                      />
                      {s.name}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
        {replaces && stages.length > 0 && (
          <p className="w-full text-sm text-on-surface-variant">
            These replace the service&apos;s stages now. Visits already under way keep theirs.
          </p>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => onApply(picked, stages)}
          disabled={stages.length === 0}
          loading={applying}
        >
          {replaces ? 'Replace stages' : 'Add stages'}
        </Button>
      </div>
    </Dialog>
  );
}
