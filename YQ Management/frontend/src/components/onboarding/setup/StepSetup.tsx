import * as React from 'react';
import { useMutation } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { FINDER_WORDS, finderWords, manyOf, SETUP_FINDERS, SETUP_LIMITS, type SetupFinder, type SetupPlan } from '@yq/shared';
import { Button, ConfirmDialog, Field, Input, Textarea } from '@/components/ui';
import { NativeSelect } from '@/components/offering/controls';
import { fetchApi } from '@/lib/api';
import { StepFooter } from '../OnboardingStepper';
import type { SetupDraft } from '../onboarding-state';
import { CopilotPanel } from './CopilotPanel';
import { PhonePreview } from './PhonePreview';
import { screensOf } from './preview-screens';
import { ServiceCard } from './ServiceCard';
import { blankPlan, blankService, removeAt, replaceAt, setupProblems } from './setup-edit';
import { StartSetup, type CatalogIndustry } from './StartSetup';

interface Proposal {
  plan: SetupPlan | null;
  reply: string;
  question: string;
  ideas: string[];
  changes: string[];
}

interface Props {
  value: SetupDraft;
  onChange: (patch: Partial<SetupDraft>) => void;
  businessName: string;
  currency: string;
  catalog: CatalogIndustry[];
  catalogLoading: boolean;
  industryKey?: string;
  onBack: () => void;
  onDone: () => void;
}

const blankFinder = (kind: SetupFinder['kind']): SetupFinder => {
  const w = finderWords(kind);
  return { title: '', date: null, kind, findBy: w.findBy, tables: w.spotCount, seats: w.seats ?? 10, replies: false, meals: [] };
};

const NO_TALK = { reply: '', question: '', ideas: [], changes: [], before: null };

/** Step 2: describe the visit, look at what Copilot made of it, change it, confirm. */
export function StepSetup({ value, onChange, businessName, currency, catalog, catalogLoading, industryKey, onBack, onDone }: Props) {
  const { plan, words, said } = value;
  const [active, setActive] = React.useState(0);
  const [at, setAt] = React.useState(0);
  const [attempted, setAttempted] = React.useState(false);
  const [startingOver, setStartingOver] = React.useState(false);

  const show = (next: SetupPlan, service = 0) => {
    setActive(service);
    setAt(0);
    setAttempted(false);
    onChange({ plan: next });
  };

  const propose = useMutation({
    mutationFn: async (ask: { message: string } | { template: string }): Promise<Proposal> => {
      const res = await fetchApi<Proposal>('/onboarding/setup/propose', {
        method: 'POST',
        body: JSON.stringify({ ...ask, business: businessName.trim() || undefined, ...('message' in ask && plan ? { plan, earlier: said.slice(-6) } : {}) }),
      });
      if (!res) throw new Error('Copilot gave no answer. Try again.');
      return res;
    },
    onSuccess: (res, ask) => {
      onChange({
        plan: res.plan ?? plan,
        reply: res.reply,
        question: res.question,
        ideas: res.ideas,
        changes: res.changes,
        before: plan && res.changes.length ? plan : null,
        said: 'message' in ask ? [...said, ask.message].slice(-8) : [],
      });
      if (!plan) {
        setActive(0);
        setAt(0);
        setAttempted(false);
        window.scrollTo({ top: 0 });
      } else if (res.plan && active >= res.plan.services.length) setActive(0);
    },
  });
  const error = propose.isError ? (propose.error as Error).message || 'That did not work. Try again.' : undefined;

  if (!plan) {
    return (
      <StartSetup
        words={words}
        onWords={(next) => onChange({ words: next })}
        onAsk={() => propose.mutate({ message: words.trim() })}
        onTemplate={(template) => propose.mutate({ template })}
        onBlank={() => show(blankPlan())}
        onBack={onBack}
        busy={propose.isPending}
        error={error ?? (value.reply && !propose.isPending ? [value.reply, value.question].filter(Boolean).join(' ') : undefined)}
        catalog={catalog}
        catalogLoading={catalogLoading}
        industryKey={industryKey}
      />
    );
  }

  const problems = setupProblems(plan);
  const spots = finderWords(plan?.seating?.kind);
  const screens = screensOf(plan, active);
  const edit = (patch: Partial<SetupPlan>) => onChange({ plan: { ...plan, ...patch } });
  const showStage = (service: number, stage: number | null) => {
    setActive(service);
    const index = screensOf(plan, service).findIndex((s) => (stage === null ? s.kind === 'choose' : s.kind === 'stage' && s.index === stage));
    // A step that was just added has no screen yet: it comes before the last ones.
    setAt(index >= 0 ? index : screens.length - (plan.pay === 'end' ? 2 : 1));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (problems.length) {
      setActive(problems[0].service);
      document.getElementById(`onb-service-${problems[0].service}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    onDone();
  };

  return (
    <div className="flex flex-col gap-7">
      <header className="flex max-w-2xl flex-col gap-2">
        <h1 className="title-face text-[30px] leading-[1.1] text-[#0E1733] sm:text-[38px]">Does this look right?</h1>
        <p className="text-[17px] leading-relaxed text-[#45506E]">
          {plan.summary || 'This is how a visit works.'} Change it yourself, or tell Copilot what to change. Nothing is created yet.
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <CopilotPanel
            reply={value.reply}
            question={value.question}
            ideas={value.ideas}
            changes={value.changes}
            canUndo={Boolean(value.before)}
            onUndo={() => {
              if (value.before) show(value.before);
              onChange({ ...NO_TALK, reply: 'Done, that change is undone.' });
            }}
            busy={propose.isPending}
            error={error}
            onAsk={(message) =>
              propose.mutateAsync({ message }).then(
                () => true,
                () => false,
              )
            }
          />

          <form id="onb-setup" onSubmit={submit} noValidate className="flex flex-col gap-5">
            <fieldset disabled={propose.isPending} className="flex min-w-0 flex-col gap-5 disabled:opacity-60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="title-face text-[22px] text-[#0E1733]">Your services</h2>
                <a
                  href="#onb-phone-view"
                  className="flex min-h-11 items-center rounded-full border border-[#0E1733] bg-white px-4 text-[15px] font-semibold text-[#0E1733] lg:hidden"
                >
                  See what customers see
                </a>
              </div>
              {plan.services.map((service, i) => (
                <div key={i} id={`onb-service-${i}`}>
                  <ServiceCard
                    service={service}
                    currency={currency}
                    active={i === active}
                    problems={attempted ? problems.filter((p) => p.service === i).map((p) => p.text) : []}
                    canRemove={plan.services.length > 1}
                    onActive={() => {
                      setActive(i);
                      setAt(0);
                    }}
                    onChange={(next) => edit({ services: replaceAt(plan.services, i, next) })}
                    onRemove={() => {
                      edit({ services: removeAt(plan.services, i) });
                      setActive(0);
                      setAt(0);
                    }}
                    onShowStage={(stage) => showStage(i, stage)}
                  />
                </div>
              ))}
              {plan.services.length < SETUP_LIMITS.services && (
                <Button type="button" variant="outline" size="lg" className="w-fit" onClick={() => edit({ services: [...plan.services, blankService()] })}>
                  <Plus className="size-4" aria-hidden /> Add a service
                </Button>
              )}

              <section aria-labelledby="onb-all" className="flex flex-col gap-4 rounded-[22px] border border-[#D5DCEC] bg-white p-4 sm:p-5">
                <h2 id="onb-all" className="title-face text-[20px] text-[#0E1733]">
                  For every visit
                </h2>
                <Field label="When do customers pay?">
                  <NativeSelect value={plan.pay} onChange={(e) => edit({ pay: e.target.value as SetupPlan['pay'] })}>
                    <option value="end">At the end of the visit</option>
                    <option value="arrival">When they arrive</option>
                    <option value="none">Not through Qmova</option>
                  </NativeSelect>
                </Field>
                <Field label="Welcome on your booking page">
                  <Input
                    value={plan.welcome.title}
                    maxLength={60}
                    placeholder={`Welcome to ${businessName || 'our business'}`}
                    onChange={(e) => edit({ welcome: { ...plan.welcome, title: e.target.value } })}
                  />
                </Field>
                <Field label="Message under it">
                  <Textarea
                    rows={2}
                    value={plan.welcome.message}
                    maxLength={SETUP_LIMITS.text}
                    placeholder="What can we help you with?"
                    onChange={(e) => edit({ welcome: { ...plan.welcome, message: e.target.value } })}
                  />
                </Field>
                <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-[15.5px] text-[#0E1733]">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-5"
                    checked={Boolean(plan.seating)}
                    onChange={(e) => edit({ seating: e.target.checked ? blankFinder('wedding') : null })}
                  />
                  <span>
                    People look up their own place
                    <span className="block text-[14.5px] text-[#45506E]">They scan a code, type their name or number and see their table, room or bus.</span>
                  </span>
                </label>
                {plan.seating && (
                  <div className="grid grid-cols-2 gap-4 rounded-2xl bg-[#F6F8FC] p-4">
                    <Field label="What is it for?" className="col-span-2">
                      <NativeSelect
                        value={plan.seating.kind}
                        onChange={(e) => edit({ seating: { ...blankFinder(e.target.value as SetupFinder['kind']), title: plan.seating!.title, date: plan.seating!.date } })}
                      >
                        {SETUP_FINDERS.map((k) => (
                          <option key={k} value={k}>
                            {FINDER_WORDS[k].label}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                    <Field label="Name" className="col-span-2">
                      <Input
                        value={plan.seating.title}
                        maxLength={120}
                        placeholder={spots.titleExample}
                        onChange={(e) => edit({ seating: { ...plan.seating!, title: e.target.value } })}
                      />
                    </Field>
                    <Field label="Date" className="col-span-2">
                      <Input
                        type="date"
                        value={plan.seating.date ?? ''}
                        onChange={(e) => edit({ seating: { ...plan.seating!, date: e.target.value || null } })}
                      />
                    </Field>
                    <Field label={manyOf(spots.spot)}>
                      <Input
                        type="number"
                        min={0}
                        max={300}
                        value={plan.seating.tables || ''}
                        onChange={(e) => edit({ seating: { ...plan.seating!, tables: Math.min(300, Number(e.target.value) || 0) } })}
                      />
                    </Field>
                    <Field label="Seats in each">
                      <Input
                        type="number"
                        min={1}
                        max={500}
                        value={plan.seating.seats || ''}
                        onChange={(e) => edit({ seating: { ...plan.seating!, seats: Math.min(500, Number(e.target.value) || 0) } })}
                      />
                    </Field>
                    <Field label={`What ${spots.people} type`} className="col-span-2">
                      <NativeSelect value={plan.seating.findBy} onChange={(e) => edit({ seating: { ...plan.seating!, findBy: e.target.value as SetupFinder['findBy'] } })}>
                        <option value="name">Their name</option>
                        <option value="number">{spots.number}</option>
                        <option value="code">A private code</option>
                      </NativeSelect>
                    </Field>
                    {spots.replies && (
                      <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-2.5 text-[15.5px] text-[#0E1733]">
                        <input
                          type="checkbox"
                          className="size-5"
                          checked={plan.seating.replies}
                          onChange={(e) => edit({ seating: { ...plan.seating!, replies: e.target.checked, meals: e.target.checked ? plan.seating!.meals : [] } })}
                        />
                        Ask {spots.people} if they come{plan.seating.meals.length ? `, with a choice of ${plan.seating.meals.length} meals` : ''}
                      </label>
                    )}
                    <p className="col-span-2 text-[14.5px] text-[#45506E]">You add the list of {spots.people} and print the banner once this is created.</p>
                  </div>
                )}
              </section>
            </fieldset>
          </form>
        </div>

        <div className="lg:sticky lg:top-6">
          <PhonePreview plan={plan} service={active} screens={screens} at={at} onAt={setAt} businessName={businessName} currency={currency} />
        </div>
      </div>

      {attempted && problems.length > 0 && (
        <p role="alert" className="text-[15.5px] font-medium text-[#B42318]">
          {problems.length === 1 ? 'One thing still needs your attention.' : `${problems.length} things still need your attention.`} {problems[0].text}
        </p>
      )}
      <StepFooter form="onb-setup" onBack={() => setStartingOver(true)} backLabel="Start over" nextLabel="This is right" disabled={propose.isPending} />

      <ConfirmDialog
        open={startingOver}
        onClose={() => setStartingOver(false)}
        title="Start over?"
        confirmLabel="Start over"
        onConfirm={() => {
          setStartingOver(false);
          propose.reset();
          onChange({ plan: null, said: [], ...NO_TALK });
        }}
      >
        This set-up goes away. What you wrote stays, so you can change it and ask again.
      </ConfirmDialog>
    </div>
  );
}
