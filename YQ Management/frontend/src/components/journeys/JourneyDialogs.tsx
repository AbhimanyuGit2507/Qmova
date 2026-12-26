import * as React from 'react';
import { Search } from 'lucide-react';
import type { RecommendedStages, StageCatalogIndustry } from '@/lib/recommended-stages';
import { Badge, Button, ChoiceCard, Dialog, DialogTitle, EmptyState, Input, Skeleton } from '@/components/ui';

export interface StageTemplate {
  key: string;
  name: string;
  businessTypes?: string[];
  steps: { name: string; type?: string }[];
}

/** The arrival check and the end of a visit are part of every service. */
const stagesOf = (t?: StageTemplate) => (t?.steps ?? []).filter((s) => s.type !== 'CHECK_IN' && s.type !== 'CHECK_OUT');

/** So "cafe" finds "Café". */
const searchable = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Pick ready-made stages for a kind of business, and leave out the ones not needed. */
export function ApplyTemplateDialog({
  open,
  loading,
  catalog,
  templates,
  recommended,
  hint,
  replaces,
  applying,
  onApply,
  onClose,
}: {
  open: boolean;
  loading: boolean;
  catalog: StageCatalogIndustry[];
  templates: StageTemplate[];
  /** The stages that fit this service: on top, labelled and picked. */
  recommended: RecommendedStages | null;
  /** Shown when nothing can be recommended: how to get a recommendation. */
  hint?: React.ReactNode;
  /** The service already has stages, which the chosen ones take the place of. */
  replaces: boolean;
  applying: boolean;
  onApply: (templateKey: string, stages: string[]) => void;
  onClose: () => void;
}) {
  const titleId = React.useId();
  const [query, setQuery] = React.useState('');
  const [chosen, setChosen] = React.useState<string | null>(null);
  // Null until the person changes a tick, so each kind starts with its own.
  const [unticked, setUnticked] = React.useState<string[] | null>(null);

  const picked = chosen ?? recommended?.templateKey ?? '';
  const names = stagesOf(templates.find((t) => t.key === picked)).map((s) => s.name);
  const usual = picked === recommended?.templateKey ? names.filter((name) => recommended.stages?.includes(name)) : [];
  const without = unticked ?? (usual.length ? names.filter((name) => !usual.includes(name)) : []);
  const stages = names.filter((name) => !without.includes(name));

  const typesOf = (key: string) =>
    catalog.flatMap((industry) => industry.subTypes.filter((s) => s.flowTemplateKey === key).map((s) => s.name));
  const q = searchable(query.trim());
  const shown = templates
    .filter(
      (t) =>
        stagesOf(t).length > 0 &&
        [t.name, ...typesOf(t.key), ...(t.businessTypes ?? [])].some((name) => searchable(name).includes(q)),
    )
    .sort(
      (a, b) =>
        Number(b.key === recommended?.templateKey) - Number(a.key === recommended?.templateKey) ||
        a.name.localeCompare(b.name),
    );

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
        {!loading && !recommended && hint && (
          <p className="rounded-lg bg-surface-container-low px-3 py-2.5 text-sm text-on-surface-variant">{hint}</p>
        )}
        {!loading && shown.map((t, i) => (
          <React.Fragment key={t.key}>
            {i === 1 && shown[0].key === recommended?.templateKey && (
              <p className="pt-3 text-sm font-semibold text-on-surface">Other kinds of business</p>
            )}
            <ChoiceCard
              type="radio"
              name="template"
              checked={picked === t.key}
              onChange={() => {
                setChosen(t.key);
                setUnticked(null);
              }}
              className="min-h-0 gap-3 rounded-xl border p-3"
            >
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-on-surface">
                {t.name}
                {t.key === recommended?.templateKey && (
                  <Badge tone="success" size="sm">
                    Recommended
                  </Badge>
                )}
              </span>
              <span className="mt-0.5 block text-xs text-on-surface-variant">
                {t.key === recommended?.templateKey ? recommended.reason : typesOf(t.key).join(', ')}
              </span>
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
                          setUnticked(
                            without.includes(s.name) ? without.filter((n) => n !== s.name) : [...without, s.name],
                          )
                        }
                      />
                      {s.name}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </React.Fragment>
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
          disabled={stages.length === 0 || !shown.some((t) => t.key === picked)}
          loading={applying}
        >
          {replaces ? 'Replace stages' : 'Add stages'}
        </Button>
      </div>
    </Dialog>
  );
}
