import * as React from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { SETUP_LIMITS } from '@yq/shared';
import { Button, Input, Notice, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils';

export interface CatalogIndustry {
  key: string;
  name: string;
  subTypes: { key: string; name: string; description: string }[];
}

const EXAMPLES = [
  {
    name: 'Clinic',
    text: 'Doctors’ practice with 2 doctors. People book or walk in. First the nurse takes blood pressure, then the doctor sees them. Some need a blood test. After that they collect medicine at our dispensary. They pay at the end.',
  },
  {
    name: 'Hair salon',
    text: 'Hair salon with 3 stylists, bookings only. A cut takes 45 minutes. Colour takes 2 hours and has to sit for 35 minutes before we wash it. We need to know about allergies before they come.',
  },
  {
    name: 'Wedding',
    text: 'A wedding for 200 guests at 20 tables. Guests scan the code on the banner, type their name and see which table they and their family sit at. Everyone gets one meal and two drinks.',
  },
  {
    name: 'Garage',
    text: 'We service and repair cars. Customers book and give their registration number. We check the car, send a quote, and repair it once they agree. Then a test drive, and they collect the car and pay.',
  },
  {
    name: 'Restaurant',
    text: 'Family restaurant with 15 tables. People book a table or walk in, and tell us how many they are and if anyone has a food allergy. They pay at the end.',
  },
];

interface Props {
  words: string;
  onWords: (words: string) => void;
  onAsk: () => void;
  onTemplate: (key: string) => void;
  onBlank: () => void;
  onBack: () => void;
  busy: boolean;
  error?: string;
  catalog: CatalogIndustry[];
  catalogLoading: boolean;
  /** Industry they came from, listed first. */
  industryKey?: string;
}

/** The owner's own words first; a ready-made set-up for anyone who would rather pick. */
export function StartSetup({ words, onWords, onAsk, onTemplate, onBlank, onBack, busy, error, catalog, catalogLoading, industryKey }: Props) {
  const [query, setQuery] = React.useState('');
  const [industry, setIndustry] = React.useState(industryKey ?? '');
  const [tooShort, setTooShort] = React.useState(false);
  const box = React.useRef<HTMLTextAreaElement>(null);

  const wanted = query.trim().toLowerCase();
  const open = industry || catalog[0]?.key;
  const found = wanted
    ? catalog.flatMap((i) => i.subTypes.filter((s) => `${i.name} ${s.name} ${s.description}`.toLowerCase().includes(wanted)))
    : (catalog.find((i) => i.key === open)?.subTypes ?? []);

  const ask = (e: React.FormEvent) => {
    e.preventDefault();
    if (words.trim().length < 12) {
      setTooShort(true);
      box.current?.focus();
      return;
    }
    setTooShort(false);
    onAsk();
  };

  return (
    <div className="flex flex-col gap-10">
      <form onSubmit={ask} className="flex flex-col gap-5" noValidate>
        <header className="flex max-w-2xl flex-col gap-3">
          <h1 className="title-face text-[30px] leading-[1.1] text-[#0E1733] sm:text-[40px]">What happens when a customer visits you?</h1>
          <p className="text-[17px] leading-relaxed text-[#45506E]">
            Tell Copilot the way you would tell someone on their first day. It sets up your services, the steps of a visit and what
            customers read on their phone. You check it before anything is created.
          </p>
        </header>

        <div className="rounded-[24px] bg-[#0E1733] p-2.5 sm:p-3">
          <label htmlFor="onb-words" className="sr-only">
            Describe your business and what happens in a visit
          </label>
          <textarea
            id="onb-words"
            ref={box}
            value={words}
            maxLength={SETUP_LIMITS.message}
            rows={7}
            onChange={(e) => onWords(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ask(e);
            }}
            aria-invalid={tooShort || undefined}
            aria-describedby={tooShort ? 'onb-words-error' : undefined}
            placeholder="We are a small clinic. People book or walk in. First the nurse, then the doctor, and then they collect their medicine…"
            className="block w-full resize-y rounded-[16px] border-0 bg-white p-4 text-[17px] leading-relaxed text-[#0E1733] placeholder:text-[#5F6B8C] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#FFC629]"
          />
          <div className="flex flex-col gap-3 px-1.5 pb-1 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[14.5px] leading-snug text-white/85">Say who you serve, the steps, what it costs and when you are open.</p>
            <Button
              type="submit"
              size="lg"
              loading={busy}
              className="h-12 shrink-0 rounded-full border-0 bg-[#FFC629] px-7 text-[16px] font-semibold text-[#090E20] hover:bg-[#FFD65C]"
            >
              Set it up with Copilot
            </Button>
          </div>
        </div>
        {tooShort && (
          <p id="onb-words-error" role="alert" className="text-[15px] font-medium text-[#B42318]">
            Write a sentence or two about your business first.
          </p>
        )}
        {error && <Notice tone="danger">{error}</Notice>}

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[15px] text-[#45506E]">Start from an example:</span>
          {EXAMPLES.map((e) => (
            <button
              key={e.name}
              type="button"
              onClick={() => {
                onWords(e.text);
                setTooShort(false);
                box.current?.focus();
              }}
              className="min-h-11 cursor-pointer rounded-full border border-[#D5DCEC] bg-white px-4 text-[15px] font-medium text-[#0E1733] transition-colors hover:border-[#0E1733] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#FFC629]"
            >
              {e.name}
            </button>
          ))}
        </div>
      </form>

      <section aria-labelledby="onb-ready" className="flex flex-col gap-4 border-t border-[#D5DCEC] pt-8">
        <div>
          <h2 id="onb-ready" className="title-face text-[22px] text-[#0E1733]">
            Or pick a ready-made set-up
          </h2>
          <p className="mt-1 text-[15.5px] text-[#45506E]">Choose the closest one. You can change everything in it.</p>
        </div>
        {catalogLoading ? (
          <Skeleton className="h-60 rounded-[22px]" />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-[#5F6B8C]" aria-hidden />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, for example dentist" aria-label="Search ready-made set-ups" className="pl-11" />
              </div>
              <select
                value={open}
                onChange={(e) => {
                  setIndustry(e.target.value);
                  setQuery('');
                }}
                aria-label="Kind of business"
                className="h-12 rounded-xl border border-[#D5DCEC] bg-white px-3 text-[16px] text-[#0E1733] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#FFC629]"
              >
                {catalog.map((i) => (
                  <option key={i.key} value={i.key}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>
            {found.length ? (
              <ul className="overflow-hidden rounded-[22px] border border-[#D5DCEC] bg-white">
                {found.slice(0, 12).map((s, i) => (
                  <li key={s.key} className={cn(i > 0 && 'border-t border-[#E9EEF9]')}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onTemplate(s.key)}
                      className="flex min-h-16 w-full cursor-pointer items-center justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-[#FFF7DC] focus-visible:bg-[#FFF7DC] focus-visible:outline-none disabled:opacity-60"
                    >
                      <span>
                        <span className="block text-[16px] font-semibold text-[#0E1733]">{s.name}</span>
                        <span className="block text-[14.5px] leading-snug text-[#45506E]">{s.description}</span>
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-[#14245C]" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[15.5px] text-[#45506E]">Nothing for “{query}”. Describe it to Copilot above instead.</p>
            )}
          </>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D5DCEC] pt-5">
        <Button type="button" variant="ghost" size="lg" onClick={onBack}>
          Back
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={onBlank}>
          Start with an empty set-up
        </Button>
      </div>
    </div>
  );
}
