import * as React from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { SETUP_LIMITS, STAGE_KINDS, type SetupResult, type SetupStage, type SetupStageKind } from '@yq/shared';
import { Button, Field, Input, Textarea } from '@/components/ui';
import { NativeSelect } from '@/components/offering/controls';
import { cn } from '@/lib/utils';
import { QuestionList } from './QuestionList';
import { blankQuestion, removeAt, replaceAt, STAGE_KIND_NAMES } from './setup-edit';

interface Props {
  stage: SetupStage;
  number: number;
  last: boolean;
  /** Names of the other steps. */
  others: string[];
  open: boolean;
  onToggle: () => void;
  onChange: (stage: SetupStage) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}

const facts = (s: SetupStage) =>
  [
    s.kind === 'collect' ? `${s.count > 1 ? `${s.count} × ` : 'One '}${s.unit || s.name.toLowerCase()}` : STAGE_KIND_NAMES[s.kind],
    `${s.minutes} min`,
    s.who,
    s.where,
    s.optional && 'only if needed',
    s.scan && 'scan their code',
  ]
    .filter(Boolean)
    .join(', ');

/** One step of the visit: a line to read, and everything about it when opened. */
export function StageRow({ stage, number, last, others, open, onToggle, onChange, onMove, onRemove }: Props) {
  const set = (patch: Partial<SetupStage>) => onChange({ ...stage, ...patch });
  const id = React.useId();
  return (
    <li className="relative pl-10">
      {!last && <span aria-hidden className="absolute bottom-0 left-[13px] top-9 w-0.5 bg-[#D5DCEC]" />}
      <span
        aria-hidden
        className={cn(
          'title-face absolute left-0 top-3 flex size-7 items-center justify-center rounded-full text-[13px]',
          stage.optional ? 'border border-dashed border-[#5F6B8C] bg-white text-[#45506E]' : 'bg-[#0E1733] text-[#FFC629]',
        )}
      >
        {number}
      </span>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={id}
        className="flex min-h-12 w-full cursor-pointer items-start justify-between gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-[#F6F8FC] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#FFC629]"
      >
        <span className="min-w-0">
          <span className="block text-[15.5px] font-semibold text-[#0E1733]">{stage.name || 'New step'}</span>
          <span className="block text-[14px] text-[#45506E]">{facts(stage)}</span>
          {!open && stage.customer && <span className="mt-1 block text-[14px] leading-snug text-[#0E1733]">“{stage.customer}”</span>}
        </span>
        <ChevronDown className={cn('mt-1 size-5 shrink-0 text-[#45506E] transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div id={id} className="mb-3 ml-2 flex flex-col gap-4 rounded-2xl bg-[#F6F8FC] p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name of this step">
              <Input value={stage.name} maxLength={SETUP_LIMITS.name} onChange={(e) => set({ name: e.target.value })} placeholder="Blood pressure" />
            </Field>
            <Field label="What happens">
              <NativeSelect
                value={stage.kind}
                onChange={(e) => {
                  const kind = e.target.value as SetupStageKind;
                  set({
                    kind,
                    questions: kind === 'form' && !stage.questions.length ? [blankQuestion()] : stage.questions,
                    items: kind === 'order' && !stage.items.length ? [{ name: '', price: null }] : stage.items,
                  });
                }}
              >
                {STAGE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {STAGE_KIND_NAMES[k]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <Field label="What the customer reads on their phone">
            <Textarea
              rows={2}
              maxLength={SETUP_LIMITS.text}
              value={stage.customer}
              onChange={(e) => set({ customer: e.target.value })}
              placeholder="Please go to the nurse, first door on the left."
            />
          </Field>
          <Field label="What your team reads">
            <Textarea
              rows={2}
              maxLength={SETUP_LIMITS.text}
              value={stage.staff}
              onChange={(e) => set({ staff: e.target.value })}
              placeholder="Measure blood pressure and write it down."
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Minutes">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={1440}
                value={stage.minutes || ''}
                onChange={(e) => set({ minutes: Number(e.target.value) || 0 })}
                onBlur={() => stage.minutes < 1 && set({ minutes: 5 })}
              />
            </Field>
            <Field label="Who does this">
              <Input value={stage.who} maxLength={40} onChange={(e) => set({ who: e.target.value })} placeholder="Nurse" />
            </Field>
            <Field label="Room or desk" className={stage.kind === 'collect' ? '' : 'col-span-2'}>
              <Input value={stage.where} maxLength={80} onChange={(e) => set({ where: e.target.value })} placeholder="Room 2" />
            </Field>
            {stage.kind === 'collect' && (
              <>
                <Field label="How many each">
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    value={stage.count || ''}
                    onChange={(e) => set({ count: Math.min(99, Number(e.target.value) || 0) })}
                    onBlur={() => stage.count < 1 && set({ count: 1 })}
                  />
                </Field>
                <Field label="Of what" className="col-span-2">
                  <Input value={stage.unit} maxLength={40} onChange={(e) => set({ unit: e.target.value })} placeholder="drink" />
                </Field>
              </>
            )}
          </div>
          {stage.kind === 'form' && <QuestionList label={stage.name || 'This step'} value={stage.questions} onChange={(questions) => set({ questions })} />}
          {stage.kind === 'order' && (
            <div className="flex flex-col gap-2">
              {stage.items.map((item, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input
                    value={item.name}
                    maxLength={SETUP_LIMITS.name}
                    aria-label={`Item ${i + 1}`}
                    placeholder="Grilled fish"
                    onChange={(e) => set({ items: replaceAt(stage.items, i, { ...item, name: e.target.value }) })}
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    className="w-28 shrink-0"
                    value={item.price ?? ''}
                    aria-label={`Price of item ${i + 1}`}
                    placeholder="Price"
                    onChange={(e) =>
                      set({ items: replaceAt(stage.items, i, { ...item, price: e.target.value ? Number(e.target.value) : null }) })
                    }
                  />
                  <Button type="button" variant="ghost" size="icon-lg" aria-label={`Take out item ${i + 1}`} onClick={() => set({ items: removeAt(stage.items, i) })}>
                    <X className="size-4" aria-hidden />
                  </Button>
                </div>
              ))}
              {stage.items.length < SETUP_LIMITS.items && (
                <Button type="button" variant="outline" size="lg" className="w-fit" onClick={() => set({ items: [...stage.items, { name: '', price: null }] })}>
                  <Plus className="size-4" aria-hidden /> Add an item
                </Button>
              )}
            </div>
          )}
          {stage.results.length > 0 && (
            <div className="flex flex-col gap-2">
              <h5 className="text-[15px] font-semibold text-[#0E1733]">When it is done, your team chooses</h5>
              {stage.results.map((result, i) => {
                const put = (patch: Partial<SetupResult>) => set({ results: replaceAt(stage.results, i, { ...result, ...patch }) });
                return (
                  <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                    <Input value={result.name} maxLength={40} aria-label={`Result ${i + 1}`} placeholder="Approved" onChange={(e) => put({ name: e.target.value })} />
                    <NativeSelect value={result.to} aria-label={`What comes after ${result.name || `result ${i + 1}`}`} onChange={(e) => put({ to: e.target.value })}>
                      <option value="">Next step</option>
                      {others.filter(Boolean).map((name) => (
                        <option key={name} value={name}>
                          Go to {name}
                        </option>
                      ))}
                      <option value="end">End the visit</option>
                    </NativeSelect>
                    <Button type="button" variant="ghost" size="icon-lg" aria-label={`Take out result ${i + 1}`} onClick={() => set({ results: removeAt(stage.results, i) })}>
                      <X className="size-4" aria-hidden />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
          {stage.kind !== 'form' && stage.kind !== 'wait' && stage.results.length < SETUP_LIMITS.results && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-fit"
              onClick={() =>
                set({
                  results: stage.results.length
                    ? [...stage.results, { name: '', to: '' }]
                    : [
                        { name: 'Yes', to: '' },
                        { name: 'No', to: 'end' },
                      ],
                })
              }
            >
              <Plus className="size-4" aria-hidden /> {stage.results.length ? 'Add a result' : 'Add results, like yes or no'}
            </Button>
          )}
          <div className="flex flex-wrap gap-x-6">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[14.5px] text-[#0E1733]">
              <input type="checkbox" className="size-5" checked={stage.optional} onChange={(e) => set({ optional: e.target.checked })} />
              Not everyone needs this step
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[14.5px] text-[#0E1733]">
              <input type="checkbox" className="size-5" checked={stage.scan} onChange={(e) => set({ scan: e.target.checked })} />
              Your team scans the customer&apos;s code
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="lg" disabled={number === 1} onClick={() => onMove(-1)}>
              <ArrowUp className="size-4" aria-hidden /> Earlier
            </Button>
            <Button type="button" variant="outline" size="lg" disabled={last} onClick={() => onMove(1)}>
              <ArrowDown className="size-4" aria-hidden /> Later
            </Button>
            <Button type="button" variant="destructive-soft" size="lg" onClick={onRemove}>
              <Trash2 className="size-4" aria-hidden /> Take out
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
