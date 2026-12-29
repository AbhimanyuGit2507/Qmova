import * as React from 'react';
import { Plus, X } from 'lucide-react';
import { SETUP_LIMITS, type SetupQuestion, type SetupQuestionKind } from '@yq/shared';
import { Button, Input } from '@/components/ui';
import { NativeSelect } from '@/components/offering/controls';
import { blankQuestion, removeAt, replaceAt } from './setup-edit';

const KINDS: Record<SetupQuestionKind, string> = {
  text: 'They type an answer',
  choice: 'They pick one',
  many: 'They pick one or more',
  number: 'A number',
  date: 'A date',
};

/** Questions a customer answers, while booking or at a step. */
export function QuestionList({ value, onChange, label }: { value: SetupQuestion[]; onChange: (rows: SetupQuestion[]) => void; label: string }) {
  return (
    <div className="flex flex-col gap-3">
      {value.map((q, i) => {
        const set = (patch: Partial<SetupQuestion>) => onChange(replaceAt(value, i, { ...q, ...patch }));
        const choose = q.kind === 'choice' || q.kind === 'many';
        return (
          <div key={i} className="flex flex-col gap-2 rounded-xl border border-[#D5DCEC] bg-white p-3">
            <div className="flex items-center gap-2">
              <Input
                value={q.ask}
                maxLength={120}
                onChange={(e) => set({ ask: e.target.value })}
                placeholder="Do you have any allergies?"
                aria-label={`${label}, question ${i + 1}`}
              />
              <Button type="button" variant="ghost" size="icon-lg" aria-label={`Take out question ${i + 1}`} onClick={() => onChange(removeAt(value, i))}>
                <X className="size-4" aria-hidden />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <NativeSelect
                aria-label={`How they answer question ${i + 1}`}
                value={q.kind}
                onChange={(e) => {
                  const kind = e.target.value as SetupQuestionKind;
                  const pick = kind === 'choice' || kind === 'many';
                  set({ kind, options: pick ? (q.options.length ? q.options : ['Yes', 'No']) : [] });
                }}
                className="w-auto min-w-52"
              >
                {Object.entries(KINDS).map(([kind, name]) => (
                  <option key={kind} value={kind}>
                    {name}
                  </option>
                ))}
              </NativeSelect>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[14px] text-[#0E1733]">
                <input type="checkbox" checked={q.must} onChange={(e) => set({ must: e.target.checked })} className="size-5" />
                They must answer
              </label>
            </div>
            {choose && (
              <Input
                // Typed as one line, "Small, Medium, Large", and split when they leave the box.
                key={q.options.join('|')}
                defaultValue={q.options.join(', ')}
                onBlur={(e) => {
                  const options = [...new Set(e.target.value.split(',').map((o) => o.trim()).filter(Boolean))].slice(0, SETUP_LIMITS.options);
                  set({ options });
                }}
                aria-label={`Answers to question ${i + 1}, with commas between`}
                placeholder="Small, Medium, Large"
              />
            )}
          </div>
        );
      })}
      {value.length < SETUP_LIMITS.questions && (
        <Button type="button" variant="outline" size="lg" className="w-fit" onClick={() => onChange([...value, blankQuestion()])}>
          <Plus className="size-4" aria-hidden /> Add a question
        </Button>
      )}
    </div>
  );
}
