import * as React from 'react';
import {
  Activity,
  Briefcase,
  Building2,
  Landmark,
  Pizza,
  Scissors,
  Sparkles,
  Truck,
  Users,
  CalendarDays,
  BedDouble,
  Dumbbell,
  Car,
  GraduationCap,
  Scale,
  ShoppingBag,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { timeZoneOptions } from '@/lib/branch-time';
import { ChoiceCard, Field, Input, Notice, Skeleton, Button } from '@/components/ui';
import { NativeSelect } from '@/components/offering/controls';
import { countryCodes } from '@/lib/country-codes';
import { StepFooter } from './OnboardingStepper';
import type { BusinessForm } from './onboarding-state';

const COUNTRIES = countryCodes
  .map((c) => ({ country: c.country, code: c.code, name: c.name, label: `${c.name} (${c.code})` }))
  .sort((a, b) => a.name.localeCompare(b.name));

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  healthcare: Activity,
  food_and_beverage: Pizza,
  government_and_civic: Briefcase,
  events_and_invitations: CalendarDays,
  beauty_and_wellness: Scissors,
  hospitality_and_accommodation: BedDouble,
  finance_and_insurance: Landmark,
  fitness_and_recreation: Dumbbell,
  automotive_and_mechanical: Car,
  logistics_and_supply_chain: Truck,
  education_and_training: GraduationCap,
  legal_and_professional: Scale,
  retail_and_commerce: ShoppingBag,
  corporate_and_hr: Users,
  other: Sparkles,
};

const BRANCH_OPTIONS = [
  { value: 1, label: '1 branch', sub: 'Single site' },
  { value: 2, label: '2–3 branches', sub: 'Small group' },
  { value: 4, label: '4–5 branches', sub: 'Growing chain' },
  { value: 6, label: '6+ branches', sub: 'Multi-site' },
];

export interface SubdomainStatus {
  checking: boolean;
  taken: boolean;
  /** A free address close to the one that is taken. */
  suggestion: string | null;
  error: boolean;
}

interface Props {
  form: BusinessForm;
  set: (patch: Partial<BusinessForm>) => void;
  catalog: AnyFixMe[];
  catalogLoading: boolean;
  catalogError: boolean;
  onRetryCatalog: () => void;
  inviteMode: boolean;
  inviteInfo: AnyFixMe;
  derivedSubdomain: string;
  subdomain: SubdomainStatus;
  industryLocked: boolean;
  saving: boolean;
  saveError?: string;
  onBack: () => void;
  onSubmit: () => void;
}

/** Step 1: owner, business, industry, exact sub-type, and branch count. */
export function StepBusiness({
  form,
  set,
  catalog,
  catalogLoading,
  catalogError,
  onRetryCatalog,
  inviteMode,
  inviteInfo,
  derivedSubdomain,
  subdomain,
  industryLocked,
  saving,
  saveError,
  onBack,
  onSubmit,
}: Props) {
  const [attempted, setAttempted] = React.useState(false);
  const domainBase = process.env.NEXT_PUBLIC_DOMAIN_BASE || 'qmova.yqbuddy.com';

  const industries = React.useMemo(() => {
    const list = [...catalog];
    if (!list.some((i) => i.key === 'other')) {
      list.push({ key: 'other', name: 'Other', description: 'A different kind of business', subTypes: [] });
    }
    return list;
  }, [catalog]);
  const industry = industries.find((i) => i.key === form.industryKey);
  const subTypes: AnyFixMe[] = industry?.subTypes ?? [];

  const errors: Record<string, string> = {};
  if (!form.fullName.trim()) errors.fullName = 'Enter your name.';
  if (!inviteMode) {
    if (!form.companyName.trim()) errors.companyName = 'Enter your business name.';
    else if (subdomain.taken && !subdomain.suggestion) errors.companyName = 'That name is taken. Try adding your town or a number.';
    if (!form.industryKey) errors.industry = 'Pick the closest match. You can change this later.';
    else if (form.industryKey !== 'other' && !form.subTypeKey) errors.subType = 'Pick your exact business type.';
  }
  const shown = attempted ? errors : {};

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (Object.keys(errors).length > 0) return;
    if (!inviteMode && (subdomain.checking || subdomain.error)) return;
    onSubmit();
  };

  const pickIndustry = (key: string) => {
    if (industryLocked) return;
    set({ industryKey: key, subTypeKey: key === 'other' ? 'other' : '' });
  };

  const given = subdomain.taken && !subdomain.checking ? subdomain.suggestion : null;
  const domainHint = form.companyName.trim() ? (
    <span className="inline-flex max-w-full items-center gap-1.5 font-mono text-[11.5px] text-[#45506E]">
      <span className="truncate">
        {given || derivedSubdomain || 'your-business'}.{domainBase}
      </span>
      {subdomain.checking ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-[#5F6B8C]">
          <Loader2 className="size-3 animate-spin" aria-hidden /> checking
        </span>
      ) : subdomain.error ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-amber-700">
          <AlertCircle className="size-3" aria-hidden /> retry check
        </span>
      ) : subdomain.taken && !given ? null : (
        <span className="inline-flex shrink-0 items-center gap-1 font-sans font-semibold text-emerald-700">
          <CheckCircle2 className="size-3" aria-hidden /> available
        </span>
      )}
    </span>
  ) : undefined;

  return (
    <form onSubmit={submit} className="flex flex-col gap-7" noValidate>
      <header className="flex flex-col gap-1.5">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#14245C]">
          {inviteMode ? 'Team Invitation' : 'Step 1 of 5'}
        </p>
        <h1
          className="title-face text-2xl sm:text-[30px] leading-[1.12] text-[#0E1733]"
        >
          {inviteMode ? 'Join your team' : 'Tell us about your business'}
        </h1>
        <p className="text-[14.5px] text-[#45506E]">
          {inviteMode
            ? `Confirm your details before joining ${inviteInfo?.workspaceName || 'the workspace'}.`
            : 'We use this to set up your services, screens and booking page.'}
        </p>
      </header>

      <div className="flex flex-col gap-4">
        <div className={inviteMode ? '' : 'grid grid-cols-1 gap-4 sm:grid-cols-2'}>
          <Field label="Your name" required error={shown.fullName}>
            <Input
              value={form.fullName}
              onChange={(e) => set({ fullName: e.target.value })}
              placeholder="Jane Doe"
              autoComplete="name"
            />
          </Field>

          {!inviteMode && (
            <Field label="Business name" required error={shown.companyName} hint={domainHint}>
              <Input
                value={form.companyName}
                onChange={(e) => set({ companyName: e.target.value })}
                placeholder="Acme Dental"
                autoComplete="organization"
              />
            </Field>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="onb-phone" className="text-sm font-medium text-[#0E1733]">
              Phone number
            </label>
            <div className="flex gap-2">
              <NativeSelect
                aria-label="Country"
                value={form.countryIso}
                onChange={(e) => {
                  const c = COUNTRIES.find((x) => x.country === e.target.value);
                  set({ countryIso: e.target.value, ...(c ? { countryCode: c.code } : {}) });
                }}
                className="w-28 shrink-0 px-2"
              >
                {COUNTRIES.map((c, i) => (
                  <option key={`${c.country}-${i}`} value={c.country}>
                    {c.country} {c.code}
                  </option>
                ))}
              </NativeSelect>
              <Input
                id="onb-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => set({ phone: e.target.value })}
                placeholder="71 234 5678"
                autoComplete="tel-national"
              />
            </div>
          </div>
          <Field label="Time zone" hint="Your opening hours and bookings follow this clock.">
            <NativeSelect value={form.timezone} onChange={(e) => set({ timezone: e.target.value })}>
              {timeZoneOptions(form.timezone).map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      </div>

      {!inviteMode && (
        <>
          <section className="flex flex-col gap-3" aria-labelledby="onb-industry-heading">
            <div>
              <h2 id="onb-industry-heading" className="text-[15px] font-semibold text-[#0E1733]">
                What kind of business is it?
              </h2>
              <p className="text-[13px] text-[#45506E]">
                Pick the closest one. We add ready-made services and screens for it.
              </p>
            </div>

            {industryLocked && (
              <Notice tone="info">
                Your workspace is already set up for this kind of business.
              </Notice>
            )}

            {catalogLoading ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" aria-busy="true" aria-label="Loading industries">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 rounded-xl" />
                ))}
              </div>
            ) : catalogError ? (
              <Notice
                tone="danger"
                title="Could not load the industries"
                action={
                  <Button type="button" size="sm" variant="outline" onClick={onRetryCatalog}>
                    Try again
                  </Button>
                }
              />
            ) : (
              <div
                role="radiogroup"
                aria-labelledby="onb-industry-heading"
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
              >
                {industries.map((i) => {
                  const Icon = ICONS[i.key] || Building2;
                  const active = form.industryKey === i.key;
                  return (
                    <ChoiceCard
                      key={i.key}
                      type="radio"
                      name="onb-industry"
                      checked={active}
                      disabled={industryLocked}
                      onChange={() => pickIndustry(i.key)}
                      className={`items-center rounded-xl p-3 transition-all ${
                        active
                          ? 'border-[#090E20] bg-[#FFFCF0] ring-1 ring-[#FFC629]'
                          : 'border-[#D5DCEC] bg-white hover:border-[#0E1733]/35'
                      }`}
                    >
                      <span className="flex items-center gap-2 text-[13.5px] font-medium text-[#0E1733]">
                        <Icon className={`size-4 shrink-0 ${active ? 'text-[#14245C]' : 'text-[#5F6B8C]'}`} />
                        <span className="truncate">{String(i.name).split(' &')[0].split(' and')[0]}</span>
                      </span>
                    </ChoiceCard>
                  );
                })}
              </div>
            )}
            {shown.industry && (
              <p role="alert" className="text-xs font-medium text-danger">
                {shown.industry}
              </p>
            )}

            {form.industryKey && form.industryKey !== 'other' && subTypes.length > 0 && (
              <fieldset className="mt-1 flex flex-col gap-2.5">
                <legend className="mb-1 text-[14px] font-semibold text-[#0E1733]">
                  Which one is closest? <span className="text-destructive" aria-hidden>*</span>
                  <span className="sr-only">(required)</span>
                </legend>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {subTypes.map((s) => {
                    const active = form.subTypeKey === s.key;
                    return (
                      <ChoiceCard
                        key={s.key}
                        type="radio"
                        name="onb-subtype"
                        checked={active}
                        disabled={industryLocked}
                        onChange={() => set({ subTypeKey: s.key })}
                        className={`rounded-xl p-3.5 transition-all ${
                          active
                            ? 'border-[#090E20] bg-[#FFFCF0] ring-1 ring-[#FFC629]'
                            : 'border-[#D5DCEC] bg-white hover:border-[#0E1733]/35'
                        }`}
                      >
                        <p className="text-sm font-semibold text-[#0E1733]">{s.name}</p>
                        {s.description && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-[#45506E]">{s.description}</p>
                        )}
                      </ChoiceCard>
                    );
                  })}
                </div>
                {shown.subType && (
                  <p role="alert" className="text-xs font-medium text-danger">
                    {shown.subType}
                  </p>
                )}
              </fieldset>
            )}

            {form.industryKey === 'other' && (
              <Field label="What kind of business is it?" hint="Optional. For example: driving school, music academy.">
                <Input
                  value={form.customSubType}
                  onChange={(e) => set({ customSubType: e.target.value })}
                  disabled={industryLocked}
                  placeholder="Driving school"
                />
              </Field>
            )}
          </section>

          {/* Branch count selector */}
          <section className="flex flex-col gap-2.5" aria-labelledby="onb-branches-heading">
            <div>
              <h2 id="onb-branches-heading" className="text-[15px] font-semibold text-[#0E1733]">
                How many branches or locations?
              </h2>
              <p className="text-[13px] text-[#45506E]">
                Helps us recommend the right plan. You can add or remove branches anytime.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {BRANCH_OPTIONS.map((opt) => {
                const selected =
                  opt.value === 1
                    ? form.branchCount <= 1
                    : opt.value === 2
                      ? form.branchCount >= 2 && form.branchCount <= 3
                      : opt.value === 4
                        ? form.branchCount >= 4 && form.branchCount <= 5
                        : form.branchCount >= 6;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={industryLocked}
                    onClick={() => set({ branchCount: opt.value })}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-[#090E20] bg-[#FFFCF0] ring-1 ring-[#FFC629]'
                        : 'border-[#D5DCEC] bg-white hover:border-[#0E1733]/35'
                    } disabled:opacity-60`}
                  >
                    <p className="text-[13.5px] font-semibold text-[#0E1733]">{opt.label}</p>
                    <p className="text-[11.5px] text-[#5F6B8C]">{opt.sub}</p>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {saveError && (
        <Notice tone="danger" title="Could not save">
          {saveError}
        </Notice>
      )}

      <StepFooter
        onBack={onBack}
        nextLabel={inviteMode ? 'Continue' : 'Next'}
        loading={saving}
        disabled={!inviteMode && subdomain.checking}
      />
    </form>
  );
}
