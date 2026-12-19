import React, { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import SiteShell from "@/components/landing/SiteShell";
import type { IndustryPack } from "@/content/industries/types";
import { INDUSTRY_PACKS } from "@/content/industries";
import { formatLandingAmount, planTier, type BackendPublicPlan } from "@/config/qmova-pricing";
import { Picture, TrackerPicture } from "./Pictures";
import JourneyStrip from "./JourneyStrip";
import Estimator, { Benchmarks, CurrencySwitch, useVisitorCurrency } from "./Estimator";
import { BeforeAfter, FinalCta, IndustryHero, ObjectionList, OtherIndustries, Replaces, SectionHead } from "./Blocks";

export interface IndustryPageProps {
  pack: IndustryPack;
  plans: BackendPublicPlan[];
  /** Mood variables and the display font, set by the page file. */
  mood: React.CSSProperties;
}

function PlanFit({ pack, plans }: { pack: IndustryPack; plans: BackendPublicPlan[] }) {
  const plan = plans.find((p) => planTier(p) === pack.plan.tier) ?? plans[0];
  if (!plan) return null;
  const sales = pack.plan.talkToSales || pack.plan.tier === "enterprise";
  const l = plan.limits ?? {};
  const facts = [
    l.maxLocations ? `${l.maxLocations} ${l.maxLocations === 1 ? "location" : "locations"}` : null,
    l.maxStaff ? `${l.maxStaff} staff` : null,
    l.dailyTicketCap ? `${l.dailyTicketCap.toLocaleString("en-US")} visits a day` : null,
  ].filter(Boolean) as string[];
  return (
    <div className="qm-container grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-10 lg:gap-16 items-center">
      <SectionHead title="The plan that fits" lede={pack.plan.why} />
      <div className="qi-card qi-card-accent p-7 sm:p-9">
        <p className="text-[14px] font-semibold text-[var(--ink-soft)]">Recommended</p>
        <p className="qh-display text-[40px] leading-none mt-1">{plan.name.replace(/\s*\(.*\)$/, "")}</p>
        {plan.price > 0 && !sales && (
          <p className="mt-3 text-[17px] text-[var(--ink)]">
            <strong>{formatLandingAmount(plan.price, plan.currency)}</strong>{" "}
            <span className="text-[var(--ink-soft)]">a month, billed in {plan.currency}</span>
          </p>
        )}
        {facts.length > 0 && (
          <ul className="mt-5 grid gap-2">
            {facts.map((f) => (
              <li key={f} className="flex items-center gap-3 text-[15px] text-[var(--ink)]">
                <Check className="w-4 h-4 text-[var(--qi-accent-ink)]" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-7 flex flex-col sm:flex-row gap-3">
          {sales ? (
            <Link href="/book-demo" className="qm-btn qm-btn-primary">
              Talk to sales
            </Link>
          ) : (
            <Link href={`/register?plan=${planTier(plan)}`} className="qm-btn qm-btn-primary">
              Start free trial
            </Link>
          )}
          <Link href="/pricing" className="qm-btn qm-btn-glass">
            Compare all plans
          </Link>
        </div>
        <p className="mt-4 text-[13px] text-[var(--ink-mute)]">Every plan starts with 14 days free. No card needed.</p>
      </div>
    </div>
  );
}

function Estimators({ pack }: { pack: IndustryPack }) {
  const [currency, setCurrency] = useVisitorCurrency();
  const [active, setActive] = useState(0);
  const specs = pack.estimators;
  return (
    <section className="qh-section qi-ground-lamp">
      <div className="qm-container">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <SectionHead
            title={specs[active].title}
            lede="Put in your own numbers. Nothing is shown until you do, and nothing you type leaves this page."
          />
          <CurrencySwitch value={currency} onChange={setCurrency} />
        </div>
        {specs.length > 1 && (
          <div role="tablist" aria-label="Estimates" className="mt-8 flex flex-wrap gap-2">
            {specs.map((s, n) => (
              <button
                key={s.title}
                type="button"
                role="tab"
                aria-selected={n === active}
                onClick={() => setActive(n)}
                className="qh-tab border border-[var(--moon-200)] bg-white/70"
              >
                {s.title}
              </button>
            ))}
          </div>
        )}
        <div className="mt-8 max-w-[860px]">
          <Estimator key={specs[active].title} spec={specs[active]} currency={currency} />
        </div>
        <Benchmarks spec={specs} />
      </div>
    </section>
  );
}

export default function IndustryPage({ pack, plans, mood }: IndustryPageProps) {
  const stages = pack.journey.map((s) => s.name);
  const sales = pack.plan.talkToSales;
  return (
    <SiteShell
      clearNav
      title={pack.seo.title}
      description={pack.seo.description}
      keywords={pack.seo.keywords}
      faq={pack.objections.map((o) => ({ question: o.q, answer: o.a }))}
      breadcrumbs={[
        { name: "Home", url: "/" },
        { name: pack.navName, url: `/for/${pack.slug}` },
      ]}
    >
      <div className="qi-page" data-industry={pack.slug} style={mood}>
        <IndustryHero
          {...pack.hero}
          primary={sales ? { href: "/book-demo", label: "Talk to sales" } : { href: "/register", label: "Start free trial" }}
          secondary={sales ? { href: "/register", label: "Start free trial" } : { href: "/book-demo", label: "Book a demo" }}
        />

        {/* 2. A day you will recognise */}
        <section className="qh-sheet qh-section !bg-white">
          <div className="qm-container">
            <SectionHead title="A day you will recognise" />
            <BeforeAfter rows={pack.day} />
          </div>
        </section>

        {/* 3. The visit, step by step */}
        <section className="qh-section qi-ground-tint">
          <div className="qm-container">
            <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.65fr] gap-12 items-center">
              <div>
                <SectionHead
                  title={`The ${pack.noun.visit}, step by step`}
                  lede={`Every ${pack.noun.customer} follows the same path, each desk sees who is next for them, and the ${pack.noun.customer}'s phone shows where they are. These are the steps of the ready-made "${pack.start.template}" setup; rename any of them.`}
                />
                <div className="mt-12">
                  <JourneyStrip stages={pack.journey} ticket={pack.demo.ticket} />
                </div>
              </div>
              <div className="hidden lg:block">
                <TrackerPicture demo={pack.demo} stages={stages} />
              </div>
            </div>
          </div>
        </section>

        {/* 4. The three things that matter here */}
        <section className="qh-section qi-ground-paper">
          <div className="qm-container">
            <SectionHead title="The three things that matter here" />
            <div className="mt-14 grid gap-20 md:gap-24">
              {pack.jobs.map((job, n) => (
                <article key={job.title} className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
                  <div className={n % 2 ? "lg:order-2" : ""}>
                    <h3 className="qh-display qh-h3 max-w-[18ch]">{job.title}</h3>
                    <p className="mt-4 text-[17px] leading-[1.65] text-[var(--ink-soft)] max-w-[52ch]">{job.body}</p>
                    <ul className="mt-6 grid gap-3">
                      {job.points.map((p) => (
                        <li key={p} className="flex gap-3 text-[15.5px] leading-[1.55] text-[var(--ink)]">
                          <Check className="w-4 h-4 mt-1 shrink-0 text-[var(--qi-accent-ink)]" aria-hidden="true" />
                          {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="qh-stage px-5 py-10 sm:px-10 sm:py-14">
                    <Picture k={job.picture} demo={pack.demo} stages={stages} />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 5. What it costs you today */}
        <Estimators pack={pack} />

        {/* 6. Statement band */}
        <section className="qh-section qi-ground-night qi-grain relative">
          <div className="qm-container">
            <p className="qi-display text-[clamp(32px,4.2vw,60px)] leading-[1.1] max-w-[24ch] mx-auto text-center">
              &ldquo;{pack.statement}&rdquo;
            </p>
            <p className="mt-6 text-center text-[14px] text-[var(--sky-300)]">The problem, as owners describe it.</p>
          </div>
        </section>

        {/* 7. Straight answers */}
        <section className="qh-section qi-ground-paper">
          <ObjectionList title="Straight answers" items={pack.objections} />
        </section>

        {/* 8. What it replaces */}
        <section className="qh-section qi-ground-moon">
          <div className="qm-container">
            <SectionHead title="What it replaces" lede="No new hardware. The phones, tablets and TV you already have do the work." />
            <Replaces rows={pack.replaces} />
          </div>
        </section>

        {/* 9. Start this week */}
        <section className="qh-section qi-ground-night qi-grain relative">
          <div className="qm-container">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <h2 className="qh-display qh-h2 max-w-[15ch]">Start this week.</h2>
              <p className="qh-lede lg:max-w-[40ch]">
                Begin from the ready-made &ldquo;{pack.start.template}&rdquo; setup. It already has the steps, forms and messages a
                business like yours needs.
              </p>
            </div>
            <ol className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-x-10 gap-y-10">
              {pack.start.steps.map((s, n) => (
                <li key={s} className="border-t border-white/18 pt-6">
                  <span className="qi-display block text-[64px] leading-none qi-accent" aria-hidden="true">
                    {n + 1}
                  </span>
                  <p className="mt-5 text-[17px] leading-[1.55] text-white max-w-[32ch]">{s}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 10. The plan that fits */}
        <section className="qh-section qi-ground-paper">
          <PlanFit pack={pack} plans={plans} />
        </section>

        {/* 11. Other industries and the final call to action */}
        <OtherIndustries items={INDUSTRY_PACKS} current={pack.slug} />
        <FinalCta
          title={pack.finalCta.title}
          body="Set up one location today from the ready-made setup. Change anything later."
          still={pack.finalCta.still ?? pack.hero.poster}
          primary={sales ? { href: "/book-demo", label: "Talk to sales" } : undefined}
          secondary={sales ? { href: "/register", label: "Start free trial" } : undefined}
        />
      </div>
    </SiteShell>
  );
}
