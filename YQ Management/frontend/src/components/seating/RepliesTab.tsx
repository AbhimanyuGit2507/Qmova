import { useState } from 'react';
import { MessageCircle, Plus, Printer, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Field, Input, Notice, SectionCard, SectionCardBody, SectionCardHeader, Switch } from '@/components/ui';
import { guestMessage, whatsAppLink } from '@/lib/guest-message';
import { mealTotals } from './meals';
import { printKitchen } from './print';
import type { TabProps } from './SeatingEditor';
import { heads, wordsOf } from './types';

const SHOW = 30;

/** Who comes, what they eat, and who still has to answer. */
export function RepliesTab(props: TabProps) {
  const { list, send, busy, host } = props;
  const w = wordsOf(list);
  const [meal, setMeal] = useState('');
  const [most, setMost] = useState(SHOW);
  const save = (body: object) => send('', 'PATCH', body).catch(() => {});
  const addMeal = () => {
    const name = meal.trim();
    if (!name) return;
    if (list.meals.some((m) => m.toLowerCase() === name.toLowerCase())) {
      toast.error(`${name} is on the menu already.`);
      return;
    }
    void save({ meals: [...list.meals, name] }).then(() => setMeal(''));
  };
  const yes = list.guests.filter((g) => g.reply === 'yes');
  const no = list.guests.filter((g) => g.reply === 'no');
  const silent = list.guests.filter((g) => !g.reply);
  const allergic = list.guests.filter((g) => g.diet && g.reply !== 'no');
  const totals = mealTotals(yes, list.meals);
  const chosen = (name: string) => list.guests.some((g) => g.meal === name || g.extraMeals.includes(name));

  if (!list.replies)
    return (
      <SectionCard>
        <SectionCardHeader
          title={`Ask your ${w.people} if they come`}
          description={`They open the same page, find their name and answer for their ${(w.group ?? 'group').toLowerCase()}: who comes, which meal and any allergies. You see every answer here, and the kitchen gets one sheet.`}
        />
        <SectionCardBody>
          {host ? (
            <p className="text-sm text-on-surface-variant">Ask your planner to switch this on.</p>
          ) : (
            <Button type="button" loading={busy} onClick={() => void save({ replies: true })}>
              Ask for answers
            </Button>
          )}
        </SectionCardBody>
      </SectionCard>
    );

  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
      <div className="space-y-5">
        <SectionCard>
          <SectionCardHeader
            title="Answers"
            actions={
              <Button type="button" variant="outline" size="sm" onClick={() => printKitchen(list)}>
                <Printer className="size-4" />
                Print for the kitchen
              </Button>
            }
          />
          <SectionCardBody className="space-y-5">
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[
                ['Coming', heads(yes)],
                ['Not coming', no.length],
                ['No answer yet', silent.length],
              ].map(([label, n]) => (
                <div key={label} className="rounded-xl bg-surface-container-low px-2 py-3">
                  <dd className="text-2xl font-semibold tabular-nums text-on-surface">{n.toLocaleString()}</dd>
                  <dt className="text-sm text-on-surface-variant">{label}</dt>
                </div>
              ))}
            </dl>
            {list.meals.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-on-surface">Meals of those who come</h3>
                <ul className="mt-1 divide-y divide-border">
                  {[...list.meals, ''].map((m) =>
                    m || totals.get('') ? (
                      <li key={m || 'none'} className="flex justify-between py-2 text-sm">
                        <span className={m ? 'text-on-surface' : 'text-on-surface-variant'}>{m || 'Not chosen yet'}</span>
                        <span className="tabular-nums text-on-surface">{totals.get(m)}</span>
                      </li>
                    ) : null,
                  )}
                </ul>
              </div>
            )}
            <div>
              <h3 className="text-sm font-medium text-on-surface">Allergies</h3>
              {allergic.length ? (
                <ul className="mt-1 divide-y divide-border">
                  {allergic.map((g) => (
                    <li key={g.id} className="py-2 text-sm">
                      <span className="font-medium text-on-surface">{g.name}</span>
                      <span className="block text-on-surface-variant">{g.diet}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-on-surface-variant">Nobody told you about one.</p>
              )}
              <p className="mt-2 text-[0.8125rem] text-on-surface-variant">Allergies and phone numbers are erased 30 days after the event.</p>
            </div>
          </SectionCardBody>
        </SectionCard>
      </div>
      <div className="space-y-5">
        {silent.length > 0 && (
          <SectionCard>
            <SectionCardHeader title="No answer yet" description="Tap the message to write to them on WhatsApp. The words and the link are filled in, and you can change them before you send." />
            <SectionCardBody>
              <ul className="divide-y divide-border">
                {silent.slice(0, most).map((g) => {
                  const chat = whatsAppLink(g.phone, guestMessage(list, g));
                  return (
                    <li key={g.id} className="flex min-h-12 items-center justify-between gap-3 py-1.5 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate text-on-surface">{g.name}</span>
                        {g.invitedAt && <span className="block text-xs text-on-surface-variant">Written to on {new Date(g.invitedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</span>}
                      </span>
                      {chat ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-11 shrink-0"
                          nativeButton={false}
                          render={<a href={chat} target="_blank" rel="noreferrer" onClick={() => void send('/guests/change', 'POST', { ids: [g.id], invited: true }).catch(() => {})} />}
                        >
                          <MessageCircle className="size-4" />
                          {g.invitedAt ? 'Remind' : 'Invite'}
                        </Button>
                      ) : (
                        <span className="shrink-0 text-on-surface-variant">{g.phone ? 'Check the phone number' : 'No phone number'}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {silent.length > most && (
                <Button type="button" variant="ghost" className="mt-2" onClick={() => setMost(most + 200)}>
                  Show more ({silent.length - most} left)
                </Button>
              )}
            </SectionCardBody>
          </SectionCard>
        )}
        {!host && (
          <SectionCard>
            <SectionCardHeader title="What you ask" />
            <SectionCardBody className="space-y-5">
              <Field label="Answer by" hint="After this day the page shows only where they sit.">
                <Input type="date" value={list.replyBy ?? ''} max={list.eventDate ?? undefined} onChange={(e) => (e.target.value === '' || e.target.value > '2000') && void save({ replyBy: e.target.value || null })} />
              </Field>
              <div className="space-y-2">
                <Field label="Meals to choose from" hint="Leave this empty when everyone eats the same.">
                  <div className="flex gap-2">
                    <Input
                      maxLength={60}
                      value={meal}
                      placeholder="Chicken curry"
                      onChange={(e) => setMeal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        addMeal();
                      }}
                    />
                    <Button type="button" variant="outline" onClick={addMeal} disabled={!meal.trim() || list.meals.length >= 12}>
                      <Plus className="size-4" />
                      Add
                    </Button>
                  </div>
                </Field>
                <ul className="flex flex-wrap gap-2">
                  {list.meals.map((m) => (
                    <li key={m} className="flex items-center rounded-lg border border-border bg-card pl-3 text-sm text-on-surface">
                      {m}
                      <button
                        type="button"
                        aria-label={`Remove ${m}`}
                        className="flex size-11 cursor-pointer items-center justify-center text-on-surface-variant hover:text-danger"
                        onClick={() => (chosen(m) ? toast.error(`Somebody chose ${m}. Change their meal first.`) : void save({ meals: list.meals.filter((x) => x !== m) }))}
                      >
                        <X className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 border-t border-border pt-4">
                <span>
                  <span className="block text-sm font-medium text-on-surface">Keep the {w.spots} secret until the day before</span>
                  <span className="block text-[0.8125rem] text-on-surface-variant">So you can move people while the answers come in.</span>
                </span>
                <Switch checked={list.tablesLater} onCheckedChange={(v) => void save({ tablesLater: v })} aria-label={`Keep the ${w.spots} secret until the day before`} />
              </label>
              {list.tablesLater && !list.eventDate && <Notice tone="warning">Give the event a day under Settings. Without one, the {w.spots} are shown at once.</Notice>}
              <Button type="button" variant="ghost" size="sm" className="-ml-3 text-danger" onClick={() => void save({ replies: false })}>
                Stop asking
              </Button>
            </SectionCardBody>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
