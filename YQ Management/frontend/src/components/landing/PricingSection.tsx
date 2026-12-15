import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { detectCountryCode } from '@/lib/country-codes';
import { LANDING_EASE, LANDING_SPRING } from '@/config/qmova-landing-assets';
import {
  BackendPublicPlan,
  BusinessRecommenderKey,
  CURRENCY_OPTIONS,
  FALLBACK_PLANS_BY_CURRENCY,
  SupportedLandingCurrency,
  fetchPublicPlansForCurrency,
  formatLandingAmount,
  mapCountryToCurrency,
  mapPlanToRecommenderKey,
} from '@/config/qmova-pricing';

const BIZ_RECOMMENDER_OPTIONS: Array<{ key: BusinessRecommenderKey; label: string }> = [
  { key: 'starter', label: 'Solo Clinic / Barber / Small Shop' },
  { key: 'growth', label: 'Busy Clinic, Salon, School, Cafe' },
  { key: 'enterprise', label: 'Big Hospital, University, Multi-Branch' },
];

function buildFeatureBullets(plan: BackendPublicPlan, tierKey: BusinessRecommenderKey): string[] {
  const limits = plan.limits || {};
  const features = plan.features || {};
  const list: string[] = [];

  const locs = limits.maxLocations;
  const staff = limits.maxStaff;
  const locText = locs && locs > 1 ? `${locs} locations` : '1 location';
  const staffText =
    staff && staff >= 999 ? 'unlimited staff' : staff ? `up to ${staff} staff` : 'team access';
  list.push(`${locText} & ${staffText}`);

  if (limits.dailyTicketCap && limits.dailyTicketCap >= 10000) {
    list.push('High-volume event surge mode');
  } else if (limits.dailyTicketCap) {
    list.push(`Up to ${limits.dailyTicketCap.toLocaleString()} daily bookings & walk-ins`);
  } else {
    list.push('Custom online booking flow & QR walk-ins');
  }

  if (features.whiteLabeling || features.customBranding || tierKey !== 'starter') {
    list.push('White-label logo, colors & custom domain');
  } else {
    list.push('Printable walk-in QR poster');
  }

  if (features.whatsappChatbot || features.whatsappChat || tierKey !== 'starter') {
    list.push('Automated WhatsApp & Email sync');
  }

  if (features.textToSpeech || tierKey === 'enterprise') {
    list.push('Smart TV AI Voice lobby display included');
  } else if (features.reviewAuditing || tierKey === 'growth') {
    list.push('Automated Google Reviews collection');
  }

  return list.slice(0, 5);
}

export default function PricingSection({
  initialPlans,
}: {
  initialPlans?: BackendPublicPlan[];
}) {
  const [isAnnual, setIsAnnual] = useState(false);
  const [currency, setCurrency] = useState<SupportedLandingCurrency>('USD');
  const [recommendedBiz, setRecommendedBiz] = useState<BusinessRecommenderKey>('growth');
  const [plansCache, setPlansCache] = useState<Partial<Record<SupportedLandingCurrency, BackendPublicPlan[]>>>(() =>
    initialPlans && initialPlans.length > 0 ? { USD: initialPlans } : {}
  );
  const [loadingCurrency, setLoadingCurrency] = useState<SupportedLandingCurrency | null>(null);

  // Auto-detect user's region once on mount and fetch matching backend plans
  useEffect(() => {
    let active = true;
    detectCountryCode()
      .then((country) => {
        if (!active) return;
        const detected = mapCountryToCurrency(country?.country);
        setCurrency(detected);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Fetch dynamic currency-specific plans from backend `/public/plans?currency=...`
  useEffect(() => {
    if (plansCache[currency]) return;
    const controller = new AbortController();

    (async () => {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      setLoadingCurrency(currency);
      try {
        const fetched = await fetchPublicPlansForCurrency(currency, controller.signal);
        if (fetched && fetched.length > 0) {
          setPlansCache((prev) => ({ ...prev, [currency]: fetched }));
        }
      } finally {
        setLoadingCurrency((cur) => (cur === currency ? null : cur));
      }
    })();

    return () => controller.abort();
  }, [currency, plansCache]);

  const activePlans = useMemo(() => {
    const raw = plansCache[currency] ?? FALLBACK_PLANS_BY_CURRENCY[currency];
    // Exclude free trial-only entries so commercial tiers display cleanly
    const commercial = raw.filter(
      (p) => (p.type || '').toUpperCase() !== 'TRIAL' && !p.name.toLowerCase().includes('trial')
    );
    return (commercial.length > 0 ? commercial : raw).slice(0, 4);
  }, [plansCache, currency]);

  // Compute real annual discount percentage from the primary Growth plan
  const annualSavePercent = useMemo(() => {
    const growth = activePlans.find((p) => (p.type || '').toUpperCase() === 'GROWTH') ?? activePlans[1];
    if (!growth || !growth.price || !growth.annualPrice) return 20;
    const pct = Math.round((1 - growth.annualPrice / (growth.price * 12)) * 100);
    return pct > 0 && pct < 90 ? pct : 20;
  }, [activePlans]);

  return (
    <section id="pricing" className="qm-pricing-bg py-[64px] md:py-[88px] border-t border-slate-300/55 relative">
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
          <h2
            className="font-extrabold text-[clamp(28px,3.6vw,40px)] leading-[1.14] tracking-[-0.03em] text-[#0B1221] mb-3.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Simple pricing built for your business &mdash;{' '}
            <em className="serif-accent">not Fortune 500 budgets</em>.
          </h2>
          <p className="text-[16.5px] text-[#475569] leading-[1.6]">
            Start with a 14-day full Growth trial &mdash; zero credit card required. Fair
            currency-localized plans built for real SMBs and multi-location teams.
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
                    {item.annual && (
                      <span className="text-[11px] text-[#059669] font-bold ml-1">
                        Save {annualSavePercent}%
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Localized Geo-Currency Switcher */}
          <div
            className="inline-flex flex-wrap justify-center p-1 bg-white/80 backdrop-blur-md border border-slate-300/85 rounded-full gap-1"
            role="group"
            aria-label="Select currency"
          >
            {CURRENCY_OPTIONS.map((opt) => {
              const active = currency === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setCurrency(opt.code)}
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
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Business-Type Plan Recommender */}
          <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Recommend plan by business size">
            <span className="text-[12.5px] text-[#64748B] font-medium">Pick your business:</span>
            {BIZ_RECOMMENDER_OPTIONS.map((opt) => {
              const active = recommendedBiz === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRecommendedBiz(opt.key)}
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
            activePlans.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          } gap-[22px] max-w-[1140px] mx-auto items-stretch transition-opacity duration-200 ${
            loadingCurrency ? 'opacity-75' : 'opacity-100'
          }`}
        >
          {activePlans.map((plan, index) => {
            const tierKey = mapPlanToRecommenderKey(plan, index, activePlans.length);
            const isPopular = (plan.type || '').toUpperCase() === 'GROWTH' || plan.name.toLowerCase().includes('growth');
            const isRecommended = recommendedBiz === tierKey;
            const effectiveCurrency = (plan.currency || currency).toUpperCase();

            // Monthly vs Annual calculation directly from backend minor units
            const monthlyMinor = plan.price || 0;
            const annualTotalMinor = plan.annualPrice || 0;
            const displayMinor =
              isAnnual && annualTotalMinor > 0
                ? Math.round(annualTotalMinor / 12)
                : monthlyMinor;

            const formattedPrice = formatLandingAmount(displayMinor, effectiveCurrency);
            const bullets = buildFeatureBullets(plan, tierKey);
            const isEnterprise = tierKey === 'enterprise';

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
                    {monthlyMinor === 0 ? '/mo forever' : '/mo'}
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
                    href={isEnterprise ? '/contact' : `/register?plan=${encodeURIComponent(plan.id)}`}
                    className={`qm-btn w-full ${
                      isEnterprise
                        ? 'qm-btn-dark'
                        : isPopular || isRecommended
                          ? 'qm-btn-primary'
                          : 'qm-btn-glass'
                    }`}
                  >
                    {isEnterprise
                      ? 'Contact Sales / Guided Setup'
                      : monthlyMinor === 0
                        ? 'Start Free Forever'
                        : 'Start 14-Day Free Trial'}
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
