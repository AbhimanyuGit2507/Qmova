import { useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { detectCountryByTimezone } from "@/lib/country-codes";
import { mapCountryToCurrency } from "@/config/qmova-pricing";
import { ESTIMATORS, formatCount, formatMoney, type Inputs } from "@/lib/estimators";
import type { EstimatorSpec } from "@/content/industries/types";

const CURRENCIES = ["USD", "ZAR", "INR", "GBP"] as const;

const noSubscribe = () => () => {};
function guessCurrency(): string {
  try {
    return mapCountryToCurrency(detectCountryByTimezone());
  } catch {
    return "USD";
  }
}

/** The visitor's currency, guessed from their time zone (no network call). */
export function useVisitorCurrency(): [string, (c: string) => void] {
  const [chosen, setChosen] = useState<string | null>(null);
  // USD on the server; the time-zone guess on the client. No network call.
  const guessed = useSyncExternalStore(noSubscribe, guessCurrency, () => "USD");
  return [chosen ?? guessed, setChosen];
}

function CurrencySwitch({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-[13px] text-[var(--ink-soft)]">
        Currency
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="qi-field !w-auto !h-11 !py-0 pr-8 font-semibold"
      >
        {CURRENCIES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    </div>
  );
}

function Result({ spec, inputs, currency }: { spec: EstimatorSpec; inputs: Inputs; currency: string }) {
  const m = (n: number) => formatMoney(n, currency);
  switch (spec.formula) {
    case "missedVisits": {
      const r = ESTIMATORS.missedVisits(inputs);
      if (!r) return null;
      return (
        <>
          <p className="qi-display text-[clamp(40px,4.6vw,64px)] text-[var(--ink)]">{m(r.lost)}</p>
          <p className="mt-1 text-[15.5px] text-[var(--ink-soft)]">a month in slots that were booked and stayed empty.</p>
          {r.recovered > 0 && (
            <p className="mt-4 text-[15.5px] text-[var(--ink)]">
              If reminders and deposits win back {Math.round(inputs.recoveryPercent ?? 0)}% of those:{" "}
              <strong>{m(r.recovered)} a month</strong>.
            </p>
          )}
        </>
      );
    }
    case "walkAways": {
      const r = ESTIMATORS.walkAways(inputs);
      if (!r) return null;
      return (
        <>
          <p className="qi-display text-[clamp(40px,4.6vw,64px)] text-[var(--ink)]">{m(r.lost)}</p>
          <p className="mt-1 text-[15.5px] text-[var(--ink-soft)]">a month leaves with people who gave up before their turn.</p>
        </>
      );
    }
    case "phoneTime": {
      const r = ESTIMATORS.phoneTime(inputs);
      if (!r) return null;
      return (
        <>
          <p className="qi-display text-[clamp(40px,4.6vw,64px)] text-[var(--ink)]">{formatCount(r.hours)} hours</p>
          <p className="mt-1 text-[15.5px] text-[var(--ink-soft)]">
            a month answering status calls, about <strong className="text-[var(--ink)]">{m(r.cost)}</strong> of someone&rsquo;s time.
          </p>
        </>
      );
    }
    case "doorTime": {
      const r = ESTIMATORS.doorTime(inputs);
      if (!r) return null;
      return (
        <>
          <p className="qi-display text-[clamp(40px,4.6vw,64px)] text-[var(--ink)]">{formatCount(r.listMinutes)} min</p>
          <p className="mt-1 text-[15.5px] text-[var(--ink-soft)]">until the last guest is through the door, checking names on a list.</p>
          <p className="mt-4 text-[15.5px] text-[var(--ink)]">
            At your scan time: <strong>{formatCount(Math.max(r.scanMinutes, 1))} min</strong>.
          </p>
        </>
      );
    }
    case "messages": {
      const r = ESTIMATORS.messages(inputs);
      if (!r) return null;
      return (
        <>
          <p className="qi-display text-[clamp(40px,4.6vw,64px)] text-[var(--ink)]">{formatCount(r.avoided)}</p>
          <p className="mt-1 text-[15.5px] text-[var(--ink-soft)]">WhatsApp messages a month you would not need to send.</p>
        </>
      );
    }
  }
}

/** Example amounts are written in rand; this keeps them believable in other currencies. */
export function exampleAmount(rand: number, currency: string): number {
  if (currency === "ZAR") return rand;
  return Math.max(1, Math.round(currency === "INR" ? rand * 2 : rand / 10));
}

/**
 * A calculator for the visitor's own numbers. It opens with clearly labelled
 * examples, so the result can be read before anything is typed.
 */
export default function Estimator({
  spec,
  currency,
  compact = false,
  hideTitle = false,
}: {
  spec: EstimatorSpec;
  currency: string;
  compact?: boolean;
  /** Set when the section heading already says it. */
  hideTitle?: boolean;
}) {
  const id = useId();
  const empty = useMemo(
    () => Object.fromEntries(spec.fields.map((f) => [f.key, f.slider ? String(f.example) : ""])),
    [spec],
  );
  const examples = useMemo(
    () =>
      Object.fromEntries(
        spec.fields.map((f) => [f.key, String(f.money ? exampleAmount(f.example, currency) : f.example)]),
      ),
    [spec, currency],
  );
  // null until the visitor types, so the examples follow the chosen currency.
  const [typed, setTyped] = useState<Record<string, string> | null>(null);
  const values = typed ?? examples;
  const usingExamples = spec.fields.every((f) => f.slider || values[f.key] === examples[f.key]);
  const change = (key: string, value: string) => setTyped({ ...values, [key]: value });
  const firstInput = useRef<HTMLInputElement>(null);

  const inputs: Inputs = Object.fromEntries(
    spec.fields.map((f) => [f.key, values[f.key] === "" ? null : Number(values[f.key])]),
  );

  const fillExamples = () => setTyped(null);
  const clear = () => {
    setTyped(empty);
    firstInput.current?.focus();
  };

  const result = Result({ spec, inputs, currency });

  return (
    <div className={`qi-card qi-card-accent ${compact ? "p-6" : "p-6 sm:p-8"}`}>
      {!hideTitle && <h3 className="mb-2 text-[19px] font-bold tracking-[-0.015em] text-[var(--ink)]">{spec.title}</h3>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {usingExamples ? (
          <>
            <span className="text-[13px] font-semibold text-[var(--qi-accent-ink)]">Example numbers. Change them to yours.</span>
            <button type="button" onClick={clear} className="qh-link text-[13.5px] min-h-11">
              Clear them
            </button>
          </>
        ) : (
          <button type="button" onClick={fillExamples} className="qh-link text-[13.5px] min-h-11">
            Use example numbers
          </button>
        )}
      </div>

      <div className={`mt-4 grid gap-4 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
        {spec.fields.map((f, i) => {
          const fid = `${id}-${f.key}`;
          return (
            <div key={f.key} className={f.slider ? (compact ? "" : "sm:col-span-2") : ""}>
              <label htmlFor={fid} className="block text-[14px] font-semibold text-[var(--ink)]">
                {f.label}
                {f.slider && <span className="ml-2 font-normal text-[var(--ink-soft)]">{values[f.key]}%</span>}
              </label>
              {f.slider ? (
                <input
                  id={fid}
                  type="range"
                  min={f.min}
                  max={f.max}
                  step={f.step ?? 1}
                  value={values[f.key]}
                  onChange={(e) => change(f.key, e.target.value)}
                  className="qi-range mt-1"
                />
              ) : (
                <div className="mt-1.5 flex items-center gap-2">
                  {f.money && <span className="text-[15px] font-semibold text-[var(--ink-soft)]">{currency}</span>}
                  <input
                    ref={i === 0 ? firstInput : undefined}
                    id={fid}
                    type="number"
                    inputMode="decimal"
                    min={f.min}
                    max={f.max}
                    step={f.step ?? 1}
                    value={values[f.key]}
                    placeholder={`e.g. ${examples[f.key]}`}
                    onChange={(e) => change(f.key, e.target.value)}
                    className="qi-field"
                  />
                  {f.unit && <span className="shrink-0 text-[13.5px] text-[var(--ink-soft)]">{f.unit}</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-6 pt-6 border-t border-[var(--moon-200)] min-h-[128px]" aria-live="polite">
        {result ?? (
          <p className="text-[15px] text-[var(--ink-mute)]">Fill in your numbers to see the estimate.</p>
        )}
      </div>
      <p className="mt-3 text-[12.5px] text-[var(--ink-mute)]">An estimate from the numbers above, not a promise.</p>
    </div>
  );
}

export function Benchmarks({ spec }: { spec: EstimatorSpec[] }) {
  const all = spec
    .flatMap((s) => s.benchmarks)
    .filter((b, n, arr) => arr.findIndex((x) => x.text === b.text) === n);
  if (all.length === 0) return null;
  return (
    <div className="mt-8">
      <p className="text-[14px] font-semibold text-[var(--ink)]">What published research found</p>
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {all.map((b) => (
          <li key={b.text} className="text-[14px] leading-[1.6] text-[var(--ink-soft)] border-l-2 border-[var(--qi-accent-ink)] pl-4">
            {b.text}{" "}
            <a href={b.url} target="_blank" rel="noopener noreferrer" className="qh-link !font-normal">
              {b.source}, {b.year}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export { CurrencySwitch };
