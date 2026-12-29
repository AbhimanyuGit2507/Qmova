import { Field, Input, Select, SelectItem } from '@/components/ui';
import type { SeatingList } from './types';

const NONE = 'none';
export interface Answer {
  reply: 'yes' | 'no' | null;
  meal: string | null;
  extraMeals: string[];
  diet: string;
}

/** What somebody said about coming, when they told the team instead of the page. */
export function MealFields({ list, extra, value, onChange }: { list: SeatingList; extra: number; value: Answer; onChange: (next: Answer) => void }) {
  const meal = (label: string, now: string | null, pick: (meal: string | null) => void) => (
    <Field key={label} label={label}>
      <Select value={now || NONE} onValueChange={(v) => pick(!v || v === NONE ? null : v)}>
        <SelectItem value={NONE}>Not chosen</SelectItem>
        {list.meals.map((m) => (
          <SelectItem key={m} value={m}>
            {m}
          </SelectItem>
        ))}
      </Select>
    </Field>
  );
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Are they coming?">
          <Select value={value.reply ?? NONE} onValueChange={(v) => onChange({ ...value, reply: v === 'yes' || v === 'no' ? v : null })}>
            <SelectItem value={NONE}>No answer yet</SelectItem>
            <SelectItem value="yes">Yes</SelectItem>
            <SelectItem value="no">No</SelectItem>
          </Select>
        </Field>
        {value.reply !== 'no' && list.meals.length > 0 && meal('Meal', value.meal, (m) => onChange({ ...value, meal: m }))}
        {value.reply !== 'no' &&
          list.meals.length > 0 &&
          Array.from({ length: Math.min(extra, 10) }, (_, i) =>
            meal(`Meal of person ${i + 2}`, value.extraMeals[i] ?? null, (m) =>
              onChange({ ...value, extraMeals: Array.from({ length: Math.max(value.extraMeals.length, i + 1) }, (_, n) => (n === i ? (m ?? '') : (value.extraMeals[n] ?? ''))) }),
            ),
          )}
      </div>
      {value.reply !== 'no' && (
        <Field label="Allergies" hint="For the kitchen. Guests never see it.">
          <Input maxLength={300} value={value.diet} onChange={(e) => onChange({ ...value, diet: e.target.value })} />
        </Field>
      )}
    </>
  );
}
