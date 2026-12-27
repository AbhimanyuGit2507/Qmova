import * as React from 'react';
import { CalendarCheck2, MapPin, QrCode, Repeat } from 'lucide-react';
import type { Week } from '@yq/shared';
import { Field, Input, Notice } from '@/components/ui';
import { StepFooter } from './OnboardingStepper';
import { HoursQuestion } from './HoursQuestion';
import type { CheckInStyle, LocationForm } from './onboarding-state';

interface Props {
  value: LocationForm;
  onChange: (patch: Partial<LocationForm>) => void;
  hours: Week;
  businessName: string;
  branchCount: number;
  locked: boolean;
  onBack: () => void;
  onSubmit: () => void;
}

const STYLES: Array<{
  id: CheckInStyle;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'both',
    title: 'Walk-ins and bookings',
    desc: 'People take a ticket at the door, or book a time online.',
    icon: Repeat,
  },
  {
    id: 'online',
    title: 'Bookings only',
    desc: 'Customers choose a day and time before they come.',
    icon: CalendarCheck2,
  },
  {
    id: 'walkin',
    title: 'Walk-ins only',
    desc: 'People take a ticket when they arrive.',
    icon: QrCode,
  },
];

/** Step 2: first branch details, and check-in style. */
export function StepLocation({
  value,
  onChange,
  hours,
  businessName,
  branchCount,
  locked,
  onBack,
  onSubmit,
}: Props) {
  const [attempted, setAttempted] = React.useState(false);
  const nameError = attempted && !value.name.trim() ? 'Enter a name for this place.' : undefined;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (!value.name.trim()) return;
    onSubmit();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-7" noValidate>
      <header className="flex flex-col gap-1.5">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#14245C]">
          Step 2 of 5
        </p>
        <h1
          className="title-face text-2xl sm:text-[30px] leading-[1.12] text-[#0E1733]"
        >
          Where do customers come?
        </h1>
        <p className="text-[14.5px] text-[#45506E]">
          Your shop, office or venue. You can add more places later.
        </p>
      </header>

      {locked && (
        <Notice tone="info">
          Your branch has already been created. You can edit addresses and add more branches under Settings, Branches.
        </Notice>
      )}

      <div className="flex flex-col gap-4">
        <Field label="Name of this place" required error={nameError} hint="Shown on customer tickets and booking links.">
          <Input
            value={value.name}
            onChange={(e) => onChange({ name: e.target.value })}
            disabled={locked}
            placeholder={businessName ? `${businessName} — Main` : 'Sandton Clinic — Main'}
          />
        </Field>

        <Field label="Address or area" hint="Optional. Helps customers find you.">
          <div className="relative">
            <MapPin
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5F6B8C]"
              aria-hidden
            />
            <Input
              value={value.address}
              onChange={(e) => onChange({ address: e.target.value })}
              disabled={locked}
              placeholder="12 High Street, Sandton"
              className="pl-9"
            />
          </div>
        </Field>
      </div>

      <HoursQuestion value={hours} onChange={(next) => onChange({ hours: next })} disabled={locked} />

      {/* Check-in style */}
      <section className="flex flex-col gap-3" aria-labelledby="onb-checkin-style">
        <div>
          <h2 id="onb-checkin-style" className="text-[15px] font-semibold text-[#0E1733]">
            How do customers visit you?
          </h2>
          <p className="text-[13px] text-[#45506E]">You can switch this per service later.</p>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {STYLES.map((s) => {
            const active = value.checkInStyle === s.id;
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                disabled={locked}
                onClick={() => onChange({ checkInStyle: s.id })}
                className={`flex cursor-pointer flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all ${
                  active
                    ? 'border-[#090E20] bg-[#FFFCF0] ring-1 ring-[#FFC629]'
                    : 'border-[#D5DCEC] bg-white hover:border-[#0E1733]/35'
                } disabled:opacity-60`}
              >
                <span
                  className={`flex size-8 items-center justify-center rounded-lg ${
                    active ? 'bg-[#090E20] text-[#FFC629]' : 'bg-[#F6F8FC] text-[#45506E]'
                  }`}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                <div>
                  <p className="text-[13.5px] font-semibold text-[#0E1733]">{s.title}</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-[#45506E]">{s.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {branchCount > 1 && !locked && (
        <Notice tone="info">
          Your free trial starts with this one. You add the other branches when you choose a plan that has them.
        </Notice>
      )}

      <StepFooter onBack={onBack} nextLabel="Next" />
    </form>
  );
}

