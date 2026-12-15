import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { PLAN_FEATURE_CATALOG } from '@yq/shared';
import { detectCountryCode } from '@/lib/country-codes';
import { LANDING_EASE, LANDING_SPRING } from '@/config/qmova-landing-assets';
import {
  BackendPublicPlan,
  FALLBACK_PLANS,
  PublicTier,
  fetchPublicPlans,
  formatLandingAmount,
  mapCountryToCurrency,
  planTier,
  publicTiers,
} from '@/config/qmova-pricing';

const RECOMMENDER: Array<{ tier: PublicTier; label: string }> = [
  { tier: 'basic', label: 'Solo clinic, barber or small shop' },
  { tier: 'growth', label: 'Busy clinic, salon, school or cafe' },
  { tier: 'plus', label: '2 to 3 branches' },
  { tier: 'enterprise', label: 'Hospital, campus or national chain' },
];

const HIDDEN_FEATURES = new Set(['poweredByBadge']);
const featureLabel = new Map(PLAN_FEATURE_CATALOG.map((f) => [f.id as string, f.label]));
const on = (plan: BackendPublicPlan | undefined) =>
  Object.entries(plan?.features ?? {})
    .filter(([k, v]) => v && !HIDDEN_FEATURES.has(k) && featureLabel.has(k))
    .map(([k]) => k);

/** Limits first, then what this tier adds over the one before it. Read from the plan, never guessed. */
export function planBullets(plan: BackendPublicPlan, previous?: BackendPublicPlan): string[] {
  const l = plan.limits || {};
  const list: string[] = [];
  const locs = l.maxLocations ?? 1;
  const staff = l.maxStaff;
  list.push(
    `${locs > 1 ? `${locs} locations` : '1 location'}, ${
      staff && staff >= 999 ? 'unlimited staff' : staff ? `up to ${staff} staff` : 'team access'
    }`,
  );
  if (l.dailyTicketCap) list.push(`Up to ${l.dailyTicketCap.toLocaleString('en-US')} bookings and walk-ins a day`);
  const had = new Set(on(previous));
  const added = on(plan).filter((k) => !had.has(k));
  if (previous) list.push(`Everything in ${previous.name.replace(/\s*\(.*\)$/, '')}, plus:`);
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
  const [recommended, setRecommended] = useState<PublicTier>('growth');
  const [currency, setCurrency] = useState<string | null>(null);
  const [plansByCurrency, setPlansByCurrency] = useState<Record<string, BackendPublicPlan[]>>({});

  const base = initialPlans?.length ? initialPlans : publicTiers(FALLBACK_PLANS);
  const currencies = useMemo(
    () => [...new Set(base.flatMap((p) => p.availableCurrencies ?? [p.currency]).map((c) => c.toUpperCase()))],
    [base],
  );

  // Show the visitor's own currency when the plans are priced in it.
  useEffect(() => {
    if (currencies.length < 2) return;
    let live = true;
    detectCountryCode()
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
      if (tiers.length) setPlansByCurrency((prev) => ({ ...prev, [currency]: tiers }));
    });
    return () => controller.abort();
  }, [currency, plansByCurrency]);

  const activePlans = (currency && plansByCurrency[currency]) || base;

  const annualSavePercent = useMemo(() => {
    const growth = activePlans.find((p) => planTier(p) === 'growth') ?? activePlans[0];
    if (!growth?.price || !growth.annualPrice) return 0;
    const pct = Math.round((1 - growth.annualPrice / (growth.price * 12)) * 100);
    return pct > 0 && pct < 90 ? pct : 0;
  }, [activePlans]);
  const Heading = asPage ? 'h1' : 'h2';

  return (
    <section id="pricing" className={`qm-pricing-bg py-[64px] md:py-[88px] relative ${asPage ? '' : 'border-t border-slate-300/55'}`}>
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
          className="max-w-[720px] mx-auto mb-[30px] text-center"
        >
          <span className="inline-block text-[11.5px] font-bold tracking-[0.08em] uppercase text-[#1D4ED8] mb-2.5">
            Transparent Local Pricing
          </span>
          <Heading
            className="font-extrabold text-[clamp(28px,3.6vw,40px)] leading-[1.14] tracking-[-0.03em] text-[#0B1221] mb-3.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Simple pricing built for your business &mdash;{' '}
            <em className="serif-accent">not Fortune 500 budgets</em>.
          </Heading>
          <p className="text-[16.5px] text-[#475569] leading-[1.6]">
            Every plan starts with a 14-day free trial with Growth features. No card needed.
          </p>
        </motion.div>

        {/* Controls */}
        <div className="flex flex-col items-center gap-3.5 mb-9">
          {/* Monthly vs Annual */}
          <div
            className="inline-flex p-1 bg-white/80 backdrop-blur-md border border-slate-300/85 rounded-full gap-1"
            role="group"
            aria-label="Billing interval"
          >
            {[
              { key: 'monthly', label: 'Monthly', annual: false },
              { key: 'annual', label: 'Annual', annual: true },
            ].map((item) => {
              const active = isAnnual === item.annual;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setIsAnnual(item.annual)}
                  className={`relative py-[7px] px-4 rounded-full border-0 text-[13px] font-semibold cursor-pointer transition-colors ${
                    active ? 'text-[#1D4ED8]' : 'text-[#475569]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="billing-pill"
                      transition={LANDING_SPRING}
                      className="absolute inset-0 bg-white rounded-full shadow-[0_2px_8px_rgba(15,23,42,0.08)]"
                    />
                  )}
                  <span className="relative z-10">
                    {item.label}
                    {item.annual && annualSavePercent > 0 && (
                      <span className="text-[11px] text-[#059669] font-bold ml-1">
                        Save {annualSavePercent}%
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Currency: only when the plans are priced in more than one */}
          {currencies.length > 1 && (
            <div
              className="inline-flex flex-wrap justify-center p-1 bg-white/80 backdrop-blur-md border border-slate-300/85 rounded-full gap-1"
              role="group"
              aria-label="Select currency"
            >
              {currencies.map((code) => {
                const active = (currency ?? activePlans[0]?.currency) === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCurrency(code)}
                    className={`relative py-[7px] px-4 rounded-full border-0 text-[13px] font-semibold cursor-pointer transition-colors ${
                      active ? 'text-[#1D4ED8]' : 'text-[#475569]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="currency-pill"
                        transition={LANDING_SPRING}
                        className="absolute inset-0 bg-white rounded-full shadow-[0_2px_8px_rgba(15,23,42,0.08)]"
                      />
                    )}
                    <span className="relative z-10">{code}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Business-Type Plan Recommender */}
          <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Recommend plan by business size">
            <span className="text-[12.5px] text-[#64748B] font-medium">Pick your business:</span>
            {RECOMMENDER.map((opt) => {
              const active = recommended === opt.tier;
              return (
                <button
                  key={opt.tier}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRecommended(opt.tier)}
                  className={`relative py-[7px] px-3.5 rounded-full border text-[12.5px] font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'text-white border-[#0B1221]'
                      : 'border-slate-300/85 bg-white/75 text-[#475569] hover:border-slate-400'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="biz-chip-pill"
                      transition={LANDING_SPRING}
                      className="absolute inset-0 rounded-full bg-[#0B1221] shadow-[0_6px_16px_-6px_rgba(15,23,42,0.35)]"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic Pricing Grid */}
        <div
          className={`grid grid-cols-1 ${
            activePlans.length >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : 'lg:grid-cols-3'
          } gap-[22px] max-w-[1240px] mx-auto items-stretch`}
        >
          {activePlans.map((plan, index) => {
            const tier = planTier(plan);
            const isPopular = tier === 'growth';
            const isRecommended = recommended === tier;
            const effectiveCurrency = (plan.currency || currency || 'ZAR').toUpperCase();

            // Monthly vs Annual calculation directly from backend minor units
            const monthlyMinor = plan.price || 0;
            const annualTotalMinor = plan.annualPrice || 0;
            const displayMinor =
              isAnnual && annualTotalMinor > 0
                ? Math.round(annualTotalMinor / 12)
                : monthlyMinor;

            const formattedPrice = formatLandingAmount(displayMinor, effectiveCurrency);
            const bullets = planBullets(plan, activePlans[index - 1]);
            const isEnterprise = tier === 'enterprise';

            return (
              <motion.div
                key={plan.id}
                layout
                transition={LANDING_SPRING}
                className={`qm-glass-card py-[30px] px-[26px] flex flex-col relative ${
                  isRecommended
                    ? 'bg-white/98 border-2 border-[#1D4ED8] shadow-[0_26px_60px_-18px_rgba(29,78,216,0.30),0_0_0_4px_rgba(29,78,216,0.14)] -translate-y-1'
                    : isPopular
                      ? 'bg-white/96 border-2 border-[#1D4ED8]/70 shadow-[0_20px_50px_-20px_rgba(29,78,216,0.22)]'
                      : 'bg-white/82'
                }`}
              >
                {(isPopular || isRecommended) && (
                  <span className="absolute -top-3 right-[22px] py-1 px-3 rounded-full bg-[#1D4ED8] text-white text-[10.5px] font-bold tracking-[0.05em] shadow-[0_6px_14px_-4px_rgba(29,78,216,0.5)]">
                    {isRecommended && !isPopular ? 'RECOMMENDED FOR YOU' : 'MOST POPULAR'}
                  </span>
                )}

                <div
                  className="text-[16px] font-bold text-[#0B1221] mb-2"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {plan.name}
                </div>

                <div className="flex items-baseline gap-1 mb-1 min-h-[48px]">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={`${plan.id}-${effectiveCurrency}-${isAnnual}-${displayMinor}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="text-[40px] font-extrabold tracking-[-0.04em] text-[#0B1221] tabular-nums"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {formattedPrice}
                    </motion.span>
                  </AnimatePresence>
                  <span className="text-[14px] text-[#64748B] font-medium">
                    /mo
                  </span>
                </div>

                {isAnnual && annualTotalMinor > 0 ? (
                  <p className="text-[11.5px] text-[#059669] font-semibold mb-3">
                    Billed {formatLandingAmount(annualTotalMinor, effectiveCurrency)} yearly
                  </p>
                ) : (
                  <div className="h-4 mb-2" />
                )}

                <div
                  className={`py-2.5 px-3 rounded-[10px] border text-[12.5px] leading-[1.45] mb-[18px] ${
                    isPopular || isRecommended
                      ? 'bg-[#EFF6FF] border-[#DBEAFE] text-[#1E3A8A]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                  }`}
                >
                  <strong>Best for:</strong> {plan.description}
                </div>

                <ul className="list-none flex flex-col gap-[11px] mb-[26px] flex-1">
                  {bullets.map((feat) => (
                    <li key={feat} className="flex items-start gap-[9px] text-[13.5px] text-[#334155]">
                      <Check className="w-4 h-4 text-[#059669] shrink-0 mt-0.5 stroke-[2.5]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    href={isEnterprise ? '/contact' : `/register?plan=${tier}`}
                    className={`qm-btn w-full ${
                      isEnterprise
                        ? 'qm-btn-dark'
                        : isPopular || isRecommended
                          ? 'qm-btn-primary'
                          : 'qm-btn-glass'
                    }`}
                  >
                    {isEnterprise
                      ? 'Talk to sales'
                      : 'Start 14-day free trial'}
                  </Link>
                </motion.div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
