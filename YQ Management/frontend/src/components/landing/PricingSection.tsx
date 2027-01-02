import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { PLAN_FEATURE_CATALOG } from "@yq/shared";
import { LANDING_SPRING } from "@/config/qmova-landing-assets";
import {
  BackendPublicPlan,
  CURRENCY_TAX_LABELS,
  FALLBACK_PLANS,
  PRICING_CURRENCY_KEY,
  PublicTier,
  REGIONAL_MARKETS,
  fetchPublicPlans,
  formatLandingAmount,
  mapCountryToCurrency,
  planAudience,
  planTier,
  publicTiers,
  resolveFallbackPlansForCurrency,
} from "@/config/qmova-pricing";

const RECOMMENDER: Array<{ tier: PublicTier; label: string }> = [
  { tier: "basic", label: "Solo clinic, barber or small shop" },
  { tier: "growth", label: "Busy clinic, salon, restaurant or workshop" },
  { tier: "plus", label: "2 to 3 branches, or a larger team" },
  { tier: "enterprise", label: "Many branches, own web address or API" },
];

// Not advertised: the badge is not a benefit, separate voice zones are not built,
// and no support response time has been agreed.
const HIDDEN_FEATURES = new Set(["poweredByBadge", "multiZoneVoice", "prioritySla"]);
const featureLabel = new Map(
  PLAN_FEATURE_CATALOG.map((f) => [f.id as string, f.label]),
);
const on = (plan: BackendPublicPlan | undefined) =>
  Object.entries(plan?.features ?? {})
    .filter(([k, v]) => v && !HIDDEN_FEATURES.has(k) && featureLabel.has(k))
    .map(([k]) => k);

/** Limits first, then what this tier adds over the one before it. Read from the plan, never guessed. */
export function planBullets(
  plan: BackendPublicPlan,
  previous?: BackendPublicPlan,
): string[] {
  const l = plan.limits || {};
  const list: string[] = [];
  const locs = l.maxLocations ?? 1;
  const staff = l.maxStaff;
  list.push(
    `${locs > 1 ? `${locs} locations` : "1 location"}, ${
      staff && staff >= 999
        ? "unlimited staff"
        : staff
          ? `up to ${staff} staff`
          : "team access"
    }`,
  );
  if (l.dailyTicketCap)
    list.push(
      `Up to ${l.dailyTicketCap.toLocaleString("en-US")} bookings and walk-ins a day`,
    );
  // Only a real ceiling is worth a line: 999 and up is how the catalog says "no limit".
  if (l.maxServices && l.maxServices < 999)
    list.push(`Up to ${l.maxServices} services`);
  if (l.maxJourneyStages)
    list.push(`Up to ${l.maxJourneyStages} steps in a visit`);
  const had = new Set(on(previous));
  const added = on(plan).filter((k) => !had.has(k));
  if (previous)
    list.push(
      `Everything in ${previous.name.replace(/\s*\(.*\)$/, "")}, plus:`,
    );
  return [...list, ...added.slice(0, 6).map((k) => featureLabel.get(k)!)];
}

export default function PricingSection({
  initialPlans,
  asPage = false,
}: {
  initialPlans?: BackendPublicPlan[];
  /** On /pricing the heading is the page's h1. */
  asPage?: boolean;
}) {
  const [isAnnual, setIsAnnual] = useState(false);
  const [recommended, setRecommended] = useState<PublicTier>("growth");
  const [currency, setCurrency] = useState<string | null>(null);
  const [plansByCurrency, setPlansByCurrency] = useState<
    Record<string, BackendPublicPlan[]>
  >({});

  const base = initialPlans?.length
    ? initialPlans
    : publicTiers(FALLBACK_PLANS);
  const currencies = useMemo(
    () => [
      ...new Set(
        base
          .flatMap((p) => p.availableCurrencies ?? [p.currency])
          .map((c) => c.toUpperCase()),
      ),
    ],
    [base],
  );

  // Respect a visitor's manual region choice first, otherwise auto-detect by location.
  useEffect(() => {
    if (currencies.length < 2) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(PRICING_CURRENCY_KEY)?.toUpperCase() || null;
    } catch {
      saved = null;
    }
    if (saved && currencies.includes(saved)) {
      const id = window.setTimeout(() => setCurrency(saved), 0);
      return () => window.clearTimeout(id);
    }
    let live = true;
    // The list of countries is large, so it is fetched after the page shows.
    import("@/lib/country-codes")
      .then((m) => m.detectCountryCode())
      .then((c) => {
        const want = mapCountryToCurrency(c?.country);
        if (live && currencies.includes(want)) setCurrency(want);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [currencies]);

  useEffect(() => {
    if (!currency || plansByCurrency[currency]) return;
    const controller = new AbortController();
    fetchPublicPlans(currency, controller.signal).then((plans) => {
      const tiers = publicTiers(plans ?? []);
      const resolved = tiers.length ? tiers : publicTiers(resolveFallbackPlansForCurrency(currency));
      setPlansByCurrency((prev) => ({ ...prev, [currency]: resolved }));
    });
    return () => controller.abort();
  }, [currency, plansByCurrency]);

  const handleSelectCurrency = (code: string) => {
    setCurrency(code);
    try {
      localStorage.setItem(PRICING_CURRENCY_KEY, code);
    } catch {
      // ignore storage errors
    }
  };

  const activeCurrency = currency ?? base[0]?.currency ?? "ZAR";
  const activePlans =
    (currency && plansByCurrency[currency]) ||
    (currency ? publicTiers(resolveFallbackPlansForCurrency(currency)) : base);
  const taxNote = CURRENCY_TAX_LABELS[activeCurrency.toUpperCase()] ?? "Prices exclude applicable taxes.";

  const annualSavePercent = useMemo(() => {
    const growth =
      activePlans.find((p) => planTier(p) === "growth") ?? activePlans[0];
    if (!growth?.price || !growth.annualPrice) return 0;
    const pct = Math.round(
      (1 - growth.annualPrice / (growth.price * 12)) * 100,
    );
    return pct > 0 && pct < 90 ? pct : 0;
  }, [activePlans]);
  const Heading = asPage ? "h1" : "h2";

  return (
    <section
      id="pricing"
      className={`qh-section relative scroll-mt-[72px] ${asPage ? "pt-[64px]" : ""}`}
    >
      <div className="qm-container">
        <div className="max-w-[760px] mx-auto text-center">
          <Heading className="qh-display qh-h2">
            Pricing sized for the business you run.
          </Heading>
          <p className="qh-lede mt-5 mx-auto">
            Every workspace starts with 14 days of the Growth plan, free,
            for up to 50 visits a day at one location. No card upfront, and you
            can stop any time.
          </p>
        </div>

        {/* Controls */}
        <div className="mt-9 flex flex-col items-center gap-4 mb-11">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div
              className="inline-flex p-1 bg-white border border-[var(--moon-200)] rounded-full gap-1"
              role="group"
              aria-label="Billing interval"
            >
              {[
                { key: "monthly", label: "Monthly", annual: false },
                { key: "annual", label: "Yearly", annual: true },
              ].map((item) => {
                const active = isAnnual === item.annual;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setIsAnnual(item.annual)}
                    className={`relative h-10 px-5 rounded-full border-0 text-[13.5px] font-semibold cursor-pointer transition-colors ${
                      active ? "text-white" : "text-[var(--ink-soft)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="billing-pill"
                        transition={LANDING_SPRING}
                        className="absolute inset-0 bg-[var(--night-900)] rounded-full"
                      />
                    )}
                    <span className="relative z-10">
                      {item.label}
                      {item.annual && annualSavePercent > 0 && (
                        <span className="ml-2 text-[11.5px] font-bold bg-[var(--signal-500)] text-[var(--night-950)] px-2 py-0.5 rounded-full">
                          Save {annualSavePercent}%
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {currencies.length > 1 && (
              <div
                className="inline-flex flex-wrap justify-center p-1 bg-white border border-[var(--moon-200)] rounded-full gap-1"
                role="group"
                aria-label="Select currency"
              >
                {currencies.map((code) => {
                  const active = activeCurrency.toUpperCase() === code;
                  const market = REGIONAL_MARKETS.find((m) => m.currency === code);
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={active}
                      aria-label={market ? `${market.regionLabel} (${code})` : code}
                      onClick={() => handleSelectCurrency(code)}
                      className={`relative h-10 px-4 rounded-full border-0 text-[12.5px] font-semibold cursor-pointer transition-colors ${
                        active
                          ? "text-[var(--night-950)]"
                          : "text-[var(--ink-mute)]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="currency-pill"
                          transition={LANDING_SPRING}
                          className="absolute inset-0 bg-[var(--signal-100)] rounded-full"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        <span className="qm-mono">{code}</span>
                        {market && <span className="hidden sm:inline text-[11px] font-medium">{market.countryHint}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div
            className="flex flex-wrap items-center justify-center gap-2"
            role="group"
            aria-label="Recommend a plan for my business"
          >
            <span className="text-[13.5px] text-[var(--ink-mute)] font-medium">
              Find my plan:
            </span>
            {RECOMMENDER.map((opt) => {
              const active = recommended === opt.tier;
              return (
                <button
                  key={opt.tier}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRecommended(opt.tier)}
                  className={`h-10 px-4 rounded-full border text-[13px] font-semibold cursor-pointer transition-colors ${
                    active
                      ? "bg-[var(--signal-100)] border-[var(--signal-500)] text-[var(--night-950)]"
                      : "border-[var(--moon-200)] bg-white text-[var(--ink-soft)] hover:border-[var(--ink-mute)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Plans */}
        <div
          className={`grid grid-cols-1 ${
            activePlans.length >= 4
              ? "md:grid-cols-2 xl:grid-cols-4"
              : "lg:grid-cols-3"
          } gap-4 max-w-[1220px] mx-auto items-stretch`}
        >
          {activePlans.map((plan, index) => {
            const tier = planTier(plan);
            const isPopular = tier === "growth";
            const isRecommended = recommended === tier;
            const effectiveCurrency = (
              plan.currency ||
              currency ||
              "ZAR"
            ).toUpperCase();

            const monthlyMinor = plan.price || 0;
            const annualTotalMinor = plan.annualPrice || 0;
            const displayMinor =
              isAnnual && annualTotalMinor > 0
                ? Math.round(annualTotalMinor / 12)
                : monthlyMinor;

            const formattedPrice = formatLandingAmount(
              displayMinor,
              effectiveCurrency,
            );
            const bullets = planBullets(plan, activePlans[index - 1]);
            const isEnterprise = tier === "enterprise";

            return (
              <div
                key={plan.id}
                className={`rounded-[24px] p-7 flex flex-col relative transition-colors duration-200 ${
                  isRecommended
                    ? "bg-[var(--night-900)] text-white border border-[var(--night-900)] shadow-[0_30px_60px_-30px_rgba(14,23,51,0.7)]"
                    : "bg-white text-[var(--ink)] border border-[var(--moon-200)]"
                }`}
              >
                <div className="h-7">
                  {(isPopular || isRecommended) && (
                    <span
                      className={`inline-block py-1 px-3 rounded-full text-[11.5px] font-bold ${
                        isRecommended
                          ? "bg-[var(--signal-500)] text-[var(--night-950)]"
                          : "bg-[var(--signal-100)] text-[var(--night-900)]"
                      }`}
                    >
                      {isRecommended && !isPopular
                        ? "Fits you"
                        : "Suggested"}
                    </span>
                  )}
                </div>
                <p className="mt-3 text-[17px] font-bold tracking-[-0.01em]">
                  {plan.name.replace(/\s*\(.*\)$/, "")}
                  {plan.name.match(/\((.*)\)/)?.[1] && (
                    <span
                      className={`ml-2 text-[12px] font-medium ${isRecommended ? "text-[var(--sky-300)]" : "text-[var(--ink-mute)]"}`}
                    >
                      {plan.name.match(/\((.*)\)/)?.[1]}
                    </span>
                  )}
                </p>

                <div className="mt-4 flex items-baseline gap-1.5 min-h-[58px]">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={`${plan.id}-${effectiveCurrency}-${isAnnual}-${displayMinor}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="qh-display text-[43px] leading-none tabular-nums"
                    >
                      {formattedPrice}
                    </motion.span>
                  </AnimatePresence>
                  <span
                    className={`text-[14px] font-medium ${isRecommended ? "text-[var(--sky-300)]" : "text-[var(--ink-mute)]"}`}
                  >
                    a month
                  </span>
                </div>

                <p
                  className={`mt-1.5 min-h-[20px] text-[12.5px] font-semibold ${isRecommended ? "text-[var(--signal-400)]" : "text-[#14245C]"}`}
                >
                  {isAnnual && annualTotalMinor > 0
                    ? `Billed ${formatLandingAmount(annualTotalMinor, effectiveCurrency)} a year`
                    : ""}
                </p>

                <p
                  className={`mt-3 text-[14px] leading-[1.5] ${isRecommended ? "text-[var(--sky-300)]" : "text-[var(--ink-soft)]"}`}
                >
                  {planAudience(plan)}
                </p>

                <ul
                  className={`list-none flex flex-col gap-2.5 mt-6 pt-6 mb-8 flex-1 border-t ${isRecommended ? "border-white/15" : "border-[var(--moon-200)]"}`}
                >
                  {bullets.map((feat) => (
                    <li
                      key={feat}
                      className={`flex items-start gap-2.5 text-[14px] leading-[1.45] ${isRecommended ? "text-white/90" : "text-[var(--ink-soft)]"}`}
                    >
                      <Check
                        className={`w-4 h-4 shrink-0 mt-0.5 stroke-[2.6] ${isRecommended ? "text-[var(--signal-400)]" : "text-[#14245C]"}`}
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={isEnterprise ? "/contact" : `/register?plan=${tier}`}
                  className={`qm-btn w-full ${
                    isRecommended
                      ? "qm-btn-primary"
                      : isEnterprise
                        ? "qm-btn-dark"
                        : "qm-btn-glass"
                  }`}
                >
                  {isEnterprise ? "Talk to sales" : "Start free trial"}
                </Link>
              </div>
            );
          })}
        </div>

        <p className="mt-7 text-center text-[13px] text-[var(--ink-mute)]">
          {taxNote} Switch currency above any time to compare regions.
        </p>
      </div>
    </section>
  );
}
