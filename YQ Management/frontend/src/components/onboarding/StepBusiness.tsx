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
} from 'lucide-react';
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

export interface SubdomainStatus {
  checking: boolean;
  taken: boolean;
  error: boolean;
}

interface Props {
  form: BusinessForm;
  set: (patch: Partial<BusinessForm>) => void;
  catalog: AnyFixMe[];
  catalogLoading: boolean;
  catalogError: boolean;
  onRetryCatalog: () => void;
  /** Joining an existing team: only the personal details are needed. */
  inviteMode: boolean;
  inviteInfo: AnyFixMe;
  derivedSubdomain: string;
  subdomain: SubdomainStatus;
  /** True once the workspace exists; the industry pack can no longer change here. */
  industryLocked: boolean;
  saving: boolean;
  saveError?: string;
  onBack: () => void;
  onSubmit: () => void;
}

/** Step 1: who you are, the business, and its industry pack. */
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
  const domainBase = process.env.NEXT_PUBLIC_DOMAIN_BASE || 'qmova.com';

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
    else if (subdomain.taken) errors.companyName = 'That name is taken. Try adding your town or a number.';
    if (!form.industryKey) errors.industry = 'Pick the closest match. You can change this later.';
    else if (form.industryKey !== 'other' && !form.subTypeKey) errors.subType = 'Pick the type of business.';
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

  const domainHint = form.companyName.trim() ? (
    <span>
      {derivedSubdomain || 'your-business'}.{domainBase}
      {subdomain.checking ? ' (checking...)' : subdomain.error ? ' (could not check, try again)' : subdomain.taken ? '' : ' (available)'}
    </span>
  ) : undefined;

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-on-surface">
          {inviteMode ? 'Join your team' : 'Tell us about your business'}
        </h1>
        <p className="text-sm text-on-surface-variant">
          {inviteMode
            ? `Confirm your details before joining ${inviteInfo?.workspaceName || 'the workspace'}.`
            : 'This takes about two minutes. You can change everything later.'}
        </p>
      </header>

      <div className="flex flex-col gap-4">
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="onb-phone" className="text-sm font-medium text-on-surface">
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
          <Field label="Time zone">
            <NativeSelect value={form.timezone} onChange={(e) => set({ timezone: e.target.value })}>
              {Intl.supportedValuesOf('timeZone').map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      </div>

      {!inviteMode && (
        <section className="flex flex-col gap-3" aria-labelledby="onb-industry-heading">
          <div>
            <h2 id="onb-industry-heading" className="text-base font-semibold text-on-surface">
              Industry pack
            </h2>
            <p className="text-sm text-on-surface-variant">
              We pre-load sensible services, stages and staff views for your kind of business.
            </p>
          </div>

          {industryLocked && (
            <Notice tone="info">
              Your workspace has been created from this pack. To switch industry, use Settings after setup.
            </Notice>
          )}

          {catalogLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-busy="true" aria-label="Loading industries">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-14 rounded-2xl" />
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
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              {industries.map((i) => {
                const Icon = ICONS[i.key] || Building2;
                return (
                  <ChoiceCard
                    key={i.key}
                    type="radio"
                    name="onb-industry"
                    checked={form.industryKey === i.key}
                    disabled={industryLocked}
                    onChange={() => pickIndustry(i.key)}
                    className="items-center p-3"
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-on-surface">
                      <Icon className="size-4 shrink-0 text-primary" />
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
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-medium text-on-surface">Type of business</legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {subTypes.map((s) => (
                  <ChoiceCard
                    key={s.key}
                    type="radio"
                    name="onb-subtype"
                    checked={form.subTypeKey === s.key}
                    disabled={industryLocked}
                    onChange={() => set({ subTypeKey: s.key })}
                  >
                    <p className="text-sm font-semibold text-on-surface">{s.name}</p>
                    {s.description && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-on-surface-variant">{s.description}</p>
                    )}
                  </ChoiceCard>
                ))}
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
      )}

      {saveError && (
        <Notice tone="danger" title="Could not save">
          {saveError}
        </Notice>
      )}

      <StepFooter
        onBack={onBack}
        nextLabel="Continue"
        loading={saving}
        disabled={!inviteMode && subdomain.checking}
      />
    </form>
  );
}
