import * as React from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { ANSWER_TYPES, hasChoices, questionProblem, type SavedQuestion } from '@/lib/question-sets';
import { ChoicesInput } from '../forms/ChoicesInput';
import { QuestionField, type Answer } from '../forms/QuestionField';
import { NativeSelect } from '../journeys/parts';
import { Button, Field, Input } from '../ui';

interface QuestionsEditorProps {
  questions: SavedQuestion[];
  onChange: (next: SavedQuestion[]) => void;
  /** Ready-made questions to offer, already without the ones in the list. */
  suggestions?: Omit<SavedQuestion, 'id'>[];
  /** Point out questions that cannot be saved yet. */
  showProblems?: boolean;
  empty: string;
}

let made = 0;
const newId = () => `q_${Date.now()}_${made++}`;

/** Lets an owner write the questions customers answer, with a preview of what customers see. */
export function QuestionsEditor({ questions, onChange, suggestions = [], showProblems, empty }: QuestionsEditorProps) {
  const [answers, setAnswers] = React.useState<Record<string, Answer>>({});
  const update = (index: number, patch: Partial<SavedQuestion>) =>
    onChange(questions.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...questions];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };
  const ready = questions.filter((q) => !questionProblem(q));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-3">
        {questions.length === 0 && (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-on-surface-variant">{empty}</p>
        )}

        {questions.map((q, index) => {
          const problem = showProblems ? questionProblem(q) : null;
          return (
            <div key={q.id} className="space-y-3 rounded-xl border border-border bg-surface-container-low/50 p-4">
              <div className="flex items-start gap-2">
                <Field
                  label={`Question ${index + 1}`}
                  className="min-w-0 flex-1"
                  error={problem && !q.label.trim() ? problem : undefined}
                >
                  <Input value={q.label} onChange={(e) => update(index, { label: e.target.value })} />
                </Field>
                <div className="mt-6 flex shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    aria-label={`Move question ${index + 1} up`}
                  >
                    <ChevronUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === questions.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label={`Move question ${index + 1} down`}
                  >
                    <ChevronDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onChange(questions.filter((_, i) => i !== index))}
                    aria-label={`Remove question ${index + 1}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Answer">
                  <NativeSelect value={q.type} onChange={(e) => update(index, { type: e.target.value })}>
                    {!ANSWER_TYPES.some((t) => t.id === q.type) && (
                      <option value={q.type}>{hasChoices(q.type) ? 'Pick one' : 'A few words'}</option>
                    )}
                    {ANSWER_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                {hasChoices(q.type) && (
                  <Field
                    label="Choices, with commas between"
                    error={problem && q.label.trim() ? problem : undefined}
                  >
                    <ChoicesInput
                      choices={q.options}
                      onChoices={(options) => update(index, { options })}
                      placeholder="Yes, No"
                    />
                  </Field>
                )}
              </div>
              <label className="inline-flex min-h-6 cursor-pointer items-center gap-2 text-sm text-on-surface">
                <input
                  type="checkbox"
                  checked={Boolean(q.required)}
                  onChange={(e) => update(index, { required: e.target.checked })}
                  className="size-4 accent-primary"
                />
                Customers must answer this
              </label>
            </div>
          );
        })}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange([...questions, { id: newId(), label: '', type: 'text', required: false }])}
          >
            <Plus className="size-4" />
            Add a question
          </Button>
        </div>

        {suggestions.length > 0 && (
          <div className="space-y-2 pt-2">
            <p className="text-xs text-on-surface-variant">Often asked by businesses like yours:</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <Button
                  key={s.label}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-8 whitespace-normal py-1.5 text-left"
                  onClick={() => onChange([...questions, { ...s, id: newId() }])}
                >
                  <Plus className="size-4 shrink-0" />
                  {s.label}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>

      {ready.length > 0 && (
        <aside aria-label="What customers see" className="h-fit space-y-4 rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-on-surface-variant">What customers see</p>
          {ready.map((q) => (
            <QuestionField
              key={q.id}
              question={q}
              value={answers[q.id]}
              onChange={(next) => setAnswers((prev) => ({ ...prev, [q.id]: next }))}
            />
          ))}
        </aside>
      )}
    </div>
  );
}
