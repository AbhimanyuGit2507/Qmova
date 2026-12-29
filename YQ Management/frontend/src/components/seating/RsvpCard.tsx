import { useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui';
import { getLocale, tr } from '@/lib/i18n';

export interface RsvpPerson {
  token: string;
  name: string;
  you: boolean;
  coming: boolean | null;
  extra: number;
  /** How many may come along. */
  most: number;
  meal: string | null;
  extraMeals: string[];
  /** They told us about an allergy; the words are not sent back. */
  diet: boolean;
}
export interface Rsvp {
  by: string | null;
  meals: string[];
  people: RsvpPerson[];
}
export interface RsvpAnswer {
  token: string;
  coming: boolean;
  extra?: number;
  meal?: string | null;
  extraMeals?: string[];
  diet?: string;
}

/** More than this in one group, such as a company, and everyone starts with their own answer. */
const TOGETHER = 6;
const BOX = 'h-12 w-full rounded-xl border border-border bg-card px-3 text-base text-on-surface outline-none focus:border-(--brand) focus:ring-3 focus:ring-(--brand)/25';

export function RsvpCard({ rsvp, onSend, sending, error }: { rsvp: Rsvp; onSend: (people: RsvpAnswer[]) => void; sending: boolean; error: string | null }) {
  const answered = rsvp.people.some((p) => (p.you || rsvp.people.length === 1) && p.coming !== null) || rsvp.people.every((p) => p.coming !== null);
  const [changing, setChanging] = useState(false);
  const [all, setAll] = useState(rsvp.people.length <= TOGETHER || !rsvp.people.some((p) => p.you));
  const [people, setPeople] = useState(() => rsvp.people.map((p) => ({ ...p, note: '' })));
  const [missing, setMissing] = useState<string | null>(null);
  const by = rsvp.by ? new Date(`${rsvp.by}T12:00:00Z`).toLocaleDateString(getLocale() ?? 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : null;

  if (answered && !changing) {
    const coming = rsvp.people.filter((p) => p.coming);
    return (
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold" role="status">
          <Check className="size-5 text-(--brand-ink)" aria-hidden />
          {tr('Thank you. We have your answer.')}
        </h2>
        <ul className="space-y-1">
          {rsvp.people
            .filter((p) => p.coming !== null)
            .map((p) => (
              <li key={p.token} className="flex justify-between gap-3">
                <span>
                  {p.name}
                  {p.coming && p.extra > 0 && <span className="text-on-surface-variant"> +{p.extra}</span>}
                </span>
                <span className="text-right text-on-surface-variant">{p.coming ? [p.meal, ...p.extraMeals].filter(Boolean).join(', ') || tr('Coming') : tr('Not coming')}</span>
              </li>
            ))}
        </ul>
        {!coming.length && <p className="text-on-surface-variant">{tr('Thank you for telling us. We will miss you.')}</p>}
        <p className="text-sm text-on-surface-variant">{by ? tr('You can change it until {date}.', { date: by }) : tr('You can change it here at any time.')}</p>
        <Button
          type="button"
          variant="outline"
          size="touch"
          onClick={() => {
            setPeople(rsvp.people.map((p) => ({ ...p, note: '' })));
            setChanging(true);
          }}
        >
          {tr('Change my answer')}
        </Button>
      </div>
    );
  }

  const set = (token: string, patch: Partial<(typeof people)[number]>) => {
    setMissing(null);
    setPeople(people.map((p) => (p.token === token ? { ...p, ...patch } : p)));
  };
  const shown = all ? people : people.filter((p) => p.you);
  const send = () => {
    const first = shown.find((p) => p.coming === null);
    if (first) {
      setMissing(first.token);
      document.getElementById(`rsvp-${first.token}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    onSend(
      shown.map((p) => ({
        token: p.token,
        coming: p.coming === true,
        ...(p.coming && { extra: p.extra, meal: p.meal, extraMeals: Array.from({ length: p.extra }, (_, i) => p.extraMeals[i] ?? ''), ...(p.note.trim() && { diet: p.note }) }),
      })),
    );
    setChanging(false);
  };
  const menu = (id: string, label: string, value: string | null | undefined, pick: (meal: string) => void) => (
    <div key={id} className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <select id={id} className={BOX} value={value ?? ''} onChange={(e) => pick(e.target.value)}>
        <option value="">{tr('Choose a meal')}</option>
        {rsvp.meals.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div>
        <h2 className="text-xl font-semibold">{tr('Can you come?')}</h2>
        {by && <p className="mt-1 text-on-surface-variant">{tr('Please answer by {date}.', { date: by })}</p>}
      </div>
      {shown.map((p) => (
        <fieldset key={p.token} id={`rsvp-${p.token}`} className="space-y-4 border-t border-border pt-4 first-of-type:border-0 first-of-type:pt-0">
          <legend className="float-left mb-2 w-full text-lg font-semibold">{p.name}</legend>
          <div className="clear-both grid grid-cols-2 gap-2">
            {[true, false].map((yes) => (
              <label
                key={String(yes)}
                className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-center font-medium has-checked:border-(--brand) has-checked:bg-(--brand) has-checked:text-(--brand-fg) has-focus-visible:ring-3 has-focus-visible:ring-(--brand)/35"
              >
                <input type="radio" className="sr-only" name={`coming-${p.token}`} checked={p.coming === yes} onChange={() => set(p.token, { coming: yes })} />
                {yes ? tr('Coming') : tr('Not coming')}
              </label>
            ))}
          </div>
          {missing === p.token && (
            <p role="alert" className="text-danger">
              {tr('Please choose one.')}
            </p>
          )}
          {p.coming && (
            <>
              {p.most > 0 && (
                <div className="space-y-1.5">
                  <label htmlFor={`extra-${p.token}`} className="block font-medium">
                    {tr('How many come with {name}?', { name: p.name })}
                  </label>
                  <select id={`extra-${p.token}`} className={BOX} value={p.extra} onChange={(e) => set(p.token, { extra: Number(e.target.value) })}>
                    {Array.from({ length: p.most + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {rsvp.meals.length > 0 && (
                <>
                  {menu(`meal-${p.token}`, tr('Meal for {name}', { name: p.name }), p.meal, (m) => set(p.token, { meal: m || null }))}
                  {Array.from({ length: p.extra }, (_, i) =>
                    menu(`meal-${p.token}-${i}`, tr('Meal for person {number}', { number: i + 2 }), p.extraMeals[i], (m) =>
                      set(p.token, { extraMeals: Array.from({ length: p.extra }, (_, n) => (n === i ? m : (p.extraMeals[n] ?? ''))) }),
                    ),
                  )}
                </>
              )}
              <div className="space-y-1.5">
                <label htmlFor={`diet-${p.token}`} className="block font-medium">
                  {tr('Allergies or food you cannot eat')}
                </label>
                <input
                  id={`diet-${p.token}`}
                  className={BOX}
                  maxLength={300}
                  value={p.note}
                  onChange={(e) => set(p.token, { note: e.target.value })}
                  placeholder={p.diet ? tr('We have your note. Type to change it.') : ''}
                />
              </div>
            </>
          )}
        </fieldset>
      ))}
      {!all && (
        <Button type="button" variant="outline" size="touch" block onClick={() => setAll(true)}>
          {tr('Also answer for the others')}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <Button type="submit" block loading={sending} className="h-14 rounded-xl text-base">
        {tr('Send my answer')}
      </Button>
    </form>
  );
}
