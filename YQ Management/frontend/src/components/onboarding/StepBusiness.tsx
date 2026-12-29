import * as React from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { timeZoneOptions } from '@/lib/branch-time';
import { Field, Input, Notice } from '@/components/ui';
import { NativeSelect } from '@/components/offering/controls';
import { countryCodes } from '@/lib/country-codes';
import { StepFooter } from './OnboardingStepper';
import type { BusinessForm } from './onboarding-state';

const COUNTRIES = countryCodes
  .map((c) => ({ country: c.country, code: c.code, name: c.name, label: `${c.name} (${c.code})` }))
  .sort((a, b) => a.name.localeCompare(b.name));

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
  inviteMode: boolean;
  inviteInfo: AnyFixMe;
  derivedSubdomain: string;
  subdomain: SubdomainStatus;
  saving: boolean;
  saveError?: string;
  onBack: () => void;
  onSubmit: () => void;
}

/** Step 1: the owner and the business. Services come next. */
export function StepBusiness({
  form,
  set,
  inviteMode,
  inviteInfo,
  derivedSubdomain,
  subdomain,
  saving,
  saveError,
  onBack,
  onSubmit,
}: Props) {
  const [attempted, setAttempted] = React.useState(false);
  const domainBase = process.env.NEXT_PUBLIC_DOMAIN_BASE || 'qmova.yqbuddy.com';

  const errors: Record<string, string> = {};
  if (!form.fullName.trim()) errors.fullName = 'Enter your name.';
  if (!inviteMode) {
    if (!form.companyName.trim()) errors.companyName = 'Enter your business name.';
    else if (subdomain.taken && !subdomain.suggestion) errors.companyName = 'That name is taken. Try adding your town or a number.';
  }
  const shown = attempted ? errors : {};

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (Object.keys(errors).length > 0) return;
    if (!inviteMode && (subdomain.checking || subdomain.error)) return;
    onSubmit();
  };

  const given = subdomain.taken && !subdomain.checking ? subdomain.suggestion : null;
  const domainHint = form.companyName.trim() ? (
    <span className="inline-flex max-w-full items-center gap-1.5 text-[14px] text-[#45506E]">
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
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700">
          <CheckCircle2 className="size-3" aria-hidden /> available
        </span>
      )}
    </span>
  ) : undefined;

  return (
    <form onSubmit={submit} className="flex flex-col gap-7" noValidate>
      <header className="flex flex-col gap-3">
        <h1 className="title-face text-[30px] leading-[1.1] text-[#0E1733] sm:text-[38px]">
          {inviteMode ? 'Join your team' : 'First, who are you?'}
        </h1>
        <p className="text-[17px] leading-relaxed text-[#45506E]">
          {inviteMode
            ? `Check your details before you join ${inviteInfo?.workspaceName || 'the workspace'}.`
            : 'Customers see your business name on their ticket and on your booking page.'}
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
            <label htmlFor="onb-phone" className="text-[15px] font-medium text-[#0E1733]">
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
