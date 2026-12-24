import * as React from 'react';
import { Star } from 'lucide-react';
import { Field, Input } from '../ui';
import { tr } from '@/lib/i18n';

export interface Question {
  label?: string;
  name?: string;
  question?: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  description?: string;
  options?: string[];
  min?: number | null;
  max?: number | null;
}

export type Answer = string | string[] | boolean | number | null | undefined;

interface QuestionFieldProps {
  question: Question;
  value: Answer;
  onChange: (next: string | string[] | boolean) => void;
}

const ring = { '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties;
const accent = { accentColor: 'var(--brand, var(--primary))' };
const box =
  'w-full rounded-xl border border-input bg-surface-container-lowest text-base text-on-surface outline-none focus:ring-2 sm:text-sm';
const row =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-container-lowest px-3.5 py-2 text-sm text-on-surface';

const INPUT_TYPES: Record<string, string> = {
  number: 'number',
  date: 'date',
  email: 'email',
  phone: 'tel',
  tel: 'tel',
};

/** One question a business asks a customer, whichever page it is asked on. */
export function QuestionField({ question: q, value, onChange }: QuestionFieldProps) {
  const group = React.useId();
  const label = q.label || q.question || q.name || '';
  const required = Boolean(q.required);
  const text = typeof value === 'string' || typeof value === 'number' ? value : '';
  const star = required && (
    <span className="ml-0.5 text-danger" aria-hidden>
      *
    </span>
  );

  if (q.type === 'checkbox') {
    return (
      <label className={row}>
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
          required={required}
          className="size-5 shrink-0 rounded"
          style={accent}
        />
        <span>
          {label}
          {star}
          {q.description && <span className="block text-xs text-on-surface-variant">{q.description}</span>}
        </span>
      </label>
    );
  }

  if (q.type === 'radio' || q.type === 'multiselect') {
    const many = q.type === 'multiselect';
    const picked = Array.isArray(value) ? value : [];
    return (
      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 text-sm font-medium text-on-surface">
          {label}
          {star}
        </legend>
        {(q.options ?? []).map((opt) => (
          <label key={opt} className={row}>
            <input
              type={many ? 'checkbox' : 'radio'}
              name={group}
              checked={many ? picked.includes(opt) : value === opt}
              onChange={(e) => {
                if (!many) onChange(opt);
                else onChange(e.target.checked ? [...picked, opt] : picked.filter((v) => v !== opt));
              }}
              required={required && !many && !value}
              className="size-4 shrink-0"
              style={accent}
            />
            <span>{opt}</span>
          </label>
        ))}
      </fieldset>
    );
  }

  if (q.type === 'rating') {
    return (
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-on-surface">
          {label}
          {star}
        </legend>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onChange(String(n))}
              aria-label={tr('Rate {star} out of 5', { star: n })}
              aria-pressed={Number(text) === n}
              className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg"
            >
              <Star
                aria-hidden
                className={`size-6 ${n <= Number(text) ? 'fill-amber-400 text-amber-400' : 'text-outline'}`}
              />
            </button>
          ))}
        </div>
      </fieldset>
    );
  }

  return (
    <Field label={label} required={required}>
      {q.type === 'textarea' ? (
        <textarea
          rows={3}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          placeholder={q.placeholder || undefined}
          className={`${box} p-3`}
          style={ring}
        />
      ) : q.type === 'select' || q.type === 'dropdown' ? (
        <select
          value={text}
          onChange={(e) => onChange(e.target.value)}
          className={`${box} min-h-12 px-3`}
          style={ring}
        >
          <option value="">{q.placeholder || tr('Select an option')}</option>
          {(q.options ?? []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      ) : (
        <Input
          type={INPUT_TYPES[q.type ?? ''] ?? 'text'}
          min={q.min ?? undefined}
          max={q.max ?? undefined}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          placeholder={q.placeholder || undefined}
          inputSize="touch"
        />
      )}
    </Field>
  );
}
