import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import SiteShell from "@/components/landing/SiteShell";
import type { IndustryPack } from "@/content/industries/types";
import { INDUSTRY_PACKS } from "@/content/industries";
import { detectCountryCode } from "@/lib/country-codes";
import {
  CURRENCY_TAX_LABELS,
  PRICING_CURRENCY_KEY,
  fetchPublicPlans,
  formatLandingAmount,
  mapCountryToCurrency,
  planTier,
  publicTiers,
  resolveFallbackPlansForCurrency,
  type BackendPublicPlan,
} from "@/config/qmova-pricing";
import { Picture } from "./Pictures";
import Estimator, { Benchmarks, CurrencySwitch, useVisitorCurrency } from "./Estimator";
import { ObjectionList } from "./Blocks";
import { unbroken } from "./scenes/parts";
import { moodLogo, moodStyle, type Face, type Mood } from "./moods";
import { signupHref } from "@/lib/signup-industry";

export interface IndustryPageProps {
  pack: IndustryPack;
  plans: BackendPublicPlan[];
  mood: Mood;
  face: Face;
  /** The product at work in this trade. Each page brings its own. */
  scene: React.ReactNode;
  /** "beside" puts the scene next to the headline, "below" gives it the full width. */
  sceneAt?: "beside" | "below";
}

function Title({ as: Tag = "h2", children, className = "", id }: { as?: "h1" | "h2" | "h3"; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <Tag id={id} className={`iv-title ${className}`}>
      {children}
    </Tag>
  );
}

const LEDE = "text-[17px] leading-[1.62] text-[var(--ink-soft)] max-w-[60ch] text-pretty";

/* ---------- Hero ---------- */

function Hero({ pack, scene, sceneAt, dark }: { pack: IndustryPack; scene: React.ReactNode; sceneAt: "beside" | "below"; dark?: boolean }) {
  const sales = pack.plan.talkToSales;
  const primary = sales ? { href: "/book-demo", label: "Talk to sales" } : { href: signupHref(pack.slug), label: "Start free trial" };
  const secondary = pack.demoLink ? { href: "/demo", label: "Try the demo" } : { href: "/book-demo", label: "Book a demo" };
  const below = sceneAt === "below";
  return (
    <section className="iv-hero" aria-labelledby="page-title">
      {dark && <div className="h-[72px]" aria-hidden="true" />}
      <div
        className={`qm-container pt-9 pb-14 lg:pt-14 lg:pb-20 grid grid-cols-1 gap-y-10 ${
          below ? "lg:gap-y-12" : "lg:grid-cols-[0.86fr_1.14fr] lg:gap-x-14 items-center"
        }`}
      >
        <div className={below ? "grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-x-16 gap-y-6 lg:items-end" : ""}>
          <Title as="h1" id="page-title" className="max-w-[15ch]">
            {unbroken(pack.hero.title)}
          </Title>
          <div>
            <p className={`${below ? "" : "mt-6"} text-[17px] lg:text-[18px] leading-[1.6] max-w-[50ch] text-pretty`}>{pack.hero.lede}</p>
            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <Link href={primary.href} className="qm-btn qm-btn-primary qh-btn-lg">
                {primary.label}
              </Link>
              <Link href={secondary.href} className="qm-btn iv-btn-line qh-btn-lg">
                {secondary.label}
              </Link>
            </div>
            <p className="mt-4 text-[14px] leading-[1.5] opacity-85 max-w-[52ch]">
              {sales ? "" : "14 days free, no card. "}
              {pack.hero.note}
            </p>
          </div>
        </div>
        <div role="group" aria-labelledby="scene-title" className="min-w-0">
          <p id="scene-title" className="mb-4 text-[16px] font-bold">
            {pack.hero.label}
          </p>
          {scene}
          <p className="mt-4 text-[13px] opacity-80">An illustration with example names and times.</p>
        </div>
      </div>
    </section>
  );
}

/* ---------- One day, before and after ---------- */

function Day({ day }: { day: IndustryPack["day"] }) {
  return (
    <section className="iv-section bg-white">
      <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-10 lg:gap-16">
        <div>
          <Title>{day.title}</Title>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={day.photo}
            alt={day.alt}
            width={1400}
            height={875}
            loading="lazy"
            decoding="async"
            className="mt-8 w-full rounded-[20px] object-cover aspect-[16/10] lg:aspect-[4/5]"
            style={{ objectPosition: day.objectPosition }}
          />
        </div>
        <ol className="self-end">
          {day.rows.map((r) => (
            <li key={r.time} className="py-8 first:pt-0 last:pb-0 border-b last:border-0 border-[color-mix(in_srgb,var(--iv-ink)_16%,white)]">
              <h3 className="iv-title">{r.time}</h3>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 text-[16.5px] leading-[1.6]">
                <p className="text-[var(--ink-soft)]">
                  <span className="block text-[14px] font-semibold text-[var(--ink-mute)]">Today</span>
                  {r.before}
                </p>
                <p className="font-medium">
                  <span className="block text-[14px] font-semibold text-[var(--qi-accent-ink)]">With Qmova</span>
                  {r.after}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------- Three things it does ---------- */

function Job({ job, pack, wide }: { job: IndustryPack["jobs"]["items"][number]; pack: IndustryPack; wide: boolean }) {
  const stages = pack.journey.map((s) => s.name);
  return (
    <article className={wide ? "lg:col-span-2 grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-8 lg:gap-16 items-center" : "flex flex-col gap-8"}>
      <div className={wide ? "" : "lg:order-2"}>
        <Title as="h3">{job.title}</Title>
        <p className={`mt-3 ${LEDE}`}>{job.body}</p>
        <ul className="mt-5 grid gap-2.5">
          {job.points.map((p) => (
            <li key={p} className="flex gap-3 text-[15.5px] leading-[1.55]">
              <Check className="w-4 h-4 mt-1 shrink-0 text-[var(--qi-accent-ink)]" aria-hidden="true" />
              {p}
            </li>
          ))}
        </ul>
      </div>
      <div className={`iv-stage px-4 py-10 sm:px-10 sm:py-14 ${wide ? "" : "lg:order-1 lg:min-h-[500px] grid items-center"}`}>
        <Picture k={job.picture} demo={pack.demo} stages={stages} />
      </div>
    </article>
  );
}

/* ---------- Who it is for, each with the steps of one visit ---------- */

function Kinds({ kinds }: { kinds: IndustryPack["kinds"] }) {
  return (
    <section className="iv-section bg-white">
      <div className="qm-container grid grid-cols-1 lg:grid-cols-[1.35fr_0.65fr] gap-x-16 gap-y-10">
        <div className="lg:col-span-2">
          <Title className="max-w-[20ch]">{kinds.title}</Title>
          <p className={`mt-4 ${LEDE}`}>{kinds.lede}</p>
        </div>
        <ul className="order-2 lg:order-none border-t border-[color-mix(in_srgb,var(--iv-ink)_16%,white)]">
          {kinds.items.map((k) => (
            <li key={k.name} className="py-6 border-b border-[color-mix(in_srgb,var(--iv-ink)_16%,white)]">
              <h3 className="iv-title">{k.name}</h3>
              <p className="mt-1.5 text-[16px] leading-[1.5] text-[var(--ink-soft)]">{k.note}</p>
              <ol className="mt-4 flex flex-wrap items-center gap-y-2" aria-label={`Steps for ${k.name}`}>
                {k.steps.map((s, n) => (
                  <li key={s} className="flex items-center">
                    {n > 0 && <span className="w-3 sm:w-6 h-[2px] bg-[var(--qi-accent-ink)]" aria-hidden="true" />}
                    <span className="rounded-full bg-[var(--iv-tint)] border border-[color-mix(in_srgb,var(--iv-ink)_18%,white)] px-3.5 py-1.5 text-[14.5px] font-semibold whitespace-nowrap">
                      {s}
                    </span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={kinds.photo}
            alt={kinds.alt}
            width={1400}
            height={875}
            loading="lazy"
            decoding="async"
            className="w-full rounded-[20px] object-cover aspect-[16/10] lg:aspect-[3/5] lg:sticky lg:top-28"
            style={{ objectPosition: kinds.objectPosition }}
          />
        </div>
      </div>
    </section>
  );
}

/* ---------- Estimate ---------- */

function Estimate({ specs }: { specs: IndustryPack["estimators"] }) {
  const [currency, setCurrency] = useVisitorCurrency();
  const [active, setActive] = useState(0);
  const spec = specs[active];
  const money = spec.fields.some((f) => f.money);
  return (
    <section className="iv-section bg-[var(--iv-tint)]">
      <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-10 lg:gap-16 items-start">
        <div>
          <Title className="max-w-[14ch]">{spec.title}</Title>
          <p className={`mt-4 ${LEDE}`}>Put in your own numbers. What you type stays on this page.</p>
          {specs.length > 1 && (
            <div role="group" aria-label="Choose an estimate" className="mt-6 flex flex-wrap gap-2">
              {specs.map((s, n) => (
                <button
                  key={s.title}
                  type="button"
                  aria-pressed={n === active}
                  onClick={() => setActive(n)}
                  className="min-h-11 px-4 rounded-full border border-[color-mix(in_srgb,var(--iv-ink)_25%,white)] bg-white text-[14.5px] font-semibold cursor-pointer aria-[pressed=true]:bg-[var(--iv-ink)] aria-[pressed=true]:text-white"
                >
                  {s.title}
                </button>
              ))}
            </div>
          )}
          {money && (
            <div className="mt-6">
              <CurrencySwitch value={currency} onChange={setCurrency} />
            </div>
          )}
          <div className="[&_ul]:!grid-cols-1">
            <Benchmarks spec={[spec]} />
          </div>
        </div>
        <Estimator key={spec.title} spec={spec} currency={currency} hideTitle />
      </div>
    </section>
  );
}

/* ---------- Also included, and what it does not do ---------- */

function Extras({ pack }: { pack: IndustryPack }) {
  return (
    <section className="iv-section bg-white">
      <div className="qm-container grid grid-cols-1 lg:grid-cols-[1.4fr_0.6fr] gap-12 lg:gap-20 items-start">
        <div>
          <Title>Also included</Title>
          <dl className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-7">
            {pack.extras.map((e) => (
              <div key={e.title}>
                <dt className="text-[17px] font-bold">{e.title}</dt>
                <dd className="mt-1 text-[15.5px] leading-[1.55] text-[var(--ink-soft)]">
                  {e.body}
                  {e.plan && <span className="block mt-1 text-[14px] font-semibold text-[var(--qi-accent-ink)]">From the {e.plan} plan</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="border-t-4 border-[var(--iv-ink)] pt-6">
          <h2 className="text-[20px] font-bold tracking-[-0.01em]">What it doesn&rsquo;t do</h2>
          <ul className="mt-4 grid gap-3">
            {pack.limits.map((l) => (
              <li key={l} className="flex gap-3 text-[15.5px] leading-[1.55] text-[var(--ink-soft)]">
                <X className="w-4 h-4 mt-1 shrink-0" aria-hidden="true" />
                {l}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ---------- How to start, beside the plan ---------- */

function usePlan(pack: IndustryPack, plans: BackendPublicPlan[]) {
  const [regionalPlans, setRegionalPlans] = useState<BackendPublicPlan[] | null>(null);

  useEffect(() => {
    let live = true;
    const loadForCurrency = (code: string) => {
      const controller = new AbortController();
      fetchPublicPlans(code, controller.signal).then((res) => {
        if (!live) return;
        const tiers = publicTiers(res ?? []);
        setRegionalPlans(tiers.length ? tiers : publicTiers(resolveFallbackPlansForCurrency(code)));
      });
    };

    let saved: string | null = null;
    try {
      saved = localStorage.getItem(PRICING_CURRENCY_KEY)?.toUpperCase() || null;
    } catch {
      saved = null;
    }
    if (saved) {
      loadForCurrency(saved);
    } else {
      detectCountryCode()
        .then((c) => {
          if (live) loadForCurrency(mapCountryToCurrency(c?.country));
        })
        .catch(() => {});
    }
    return () => {
      live = false;
    };
  }, []);

  const activePlans = regionalPlans ?? plans;
  return activePlans.find((p) => planTier(p) === pack.plan.tier) ?? activePlans[0];
}

function StartAndPlan({ pack, plans }: { pack: IndustryPack; plans: BackendPublicPlan[] }) {
  const plan = usePlan(pack, plans);
  const sales = pack.plan.talkToSales || pack.plan.tier === "enterprise";
  const l = plan?.limits ?? {};
  const facts = [
    l.maxLocations ? `${l.maxLocations} ${l.maxLocations === 1 ? "location" : "locations"}` : null,
    l.maxServices && l.maxServices < 999 ? `${l.maxServices} services` : null,
    l.maxStaff ? `${l.maxStaff} staff` : null,
    l.dailyTicketCap ? `${l.dailyTicketCap.toLocaleString("en-US")} visits a day` : null,
  ].filter(Boolean) as string[];
  const taxNote = plan ? (CURRENCY_TAX_LABELS[plan.currency.toUpperCase()] ?? "") : "";
  return (
    <section className="iv-section bg-[var(--iv-tint)]">
      <div className="qm-container grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-start">
        <div>
          <Title>How you start</Title>
          <p className={`mt-4 ${LEDE}`}>Begin from the ready-made &ldquo;{pack.start.template}&rdquo; setup. The steps and messages are in it already.</p>
          <ol className="mt-8 grid gap-6">
            {pack.start.steps.map((s, n) => (
              <li key={s} className="grid grid-cols-[44px_1fr] items-start">
                <span className="iv-title font-[family-name:var(--iv-face)] text-[34px] leading-none text-[var(--qi-accent-ink)]" aria-hidden="true">
                  {n + 1}
                </span>
                <p className="pt-1 text-[17px] leading-[1.55]">{s}</p>
              </li>
            ))}
          </ol>
        </div>
        {plan && (
          <div className="bg-white rounded-[20px] p-7 sm:p-9">
            <p className="text-[15px] font-semibold text-[var(--ink-soft)]">The plan that usually fits</p>
            <h3 className="iv-title mt-1 !text-[38px]">{plan.name.replace(/\s*\(.*\)$/, "")}</h3>
            {plan.price > 0 && !sales && (
              <p className="mt-2 text-[17px]">
                <strong>{formatLandingAmount(plan.price, plan.currency)}</strong>{" "}
                <span className="text-[var(--ink-soft)]">a month ({plan.currency})</span>
                {taxNote && <span className="block text-[13px] text-[var(--ink-mute)]">{taxNote}</span>}
              </p>
            )}
            <p className="mt-4 text-[16px] leading-[1.55]">{pack.plan.why}</p>
            {facts.length > 0 && (
              <ul className="mt-5 grid sm:grid-cols-2 gap-2">
                {facts.map((f) => (
                  <li key={f} className="flex items-center gap-3 text-[15px]">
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
                <Link href={signupHref(pack.slug, planTier(plan))} className="qm-btn qm-btn-primary">
                  Start free trial
                </Link>
              )}
              <Link href="/pricing" className="qm-btn iv-btn-line">
                Compare all plans
              </Link>
            </div>
            <p className="mt-4 text-[13.5px] text-[var(--ink-mute)]">The trial is 14 days, up to 50 visits a day. No card needed.</p>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------- Further reading and the other industries ---------- */

function More({ pack }: { pack: IndustryPack }) {
  return (
    <nav aria-label="More about Qmova" className="bg-white pb-[clamp(64px,7vw,104px)]">
      <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.7fr_1.3fr] gap-x-16 gap-y-10">
        {pack.guides && (
          <>
            <h2 className="text-[20px] font-bold tracking-[-0.01em]">Guides worth reading first</h2>
            <ul className="grid gap-1">
              {pack.guides.map((g) => (
                <li key={g.href}>
                  <Link href={g.href} className="qh-link inline-flex items-center min-h-11 text-[17px]">
                    {g.title}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <h2 className="text-[20px] font-bold tracking-[-0.01em]">Qmova for other businesses</h2>
        <ul className="flex flex-wrap gap-x-7 gap-y-1">
          {INDUSTRY_PACKS.filter((p) => p.slug !== pack.slug).map((p) => (
            <li key={p.slug}>
              <Link href={`/for/${p.slug}`} className="qh-link inline-flex items-center min-h-11 text-[16px]">
                {p.navName}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/for" className="qh-link inline-flex items-center min-h-11 text-[16px]">
              Every kind of business
            </Link>
          </li>
        </ul>
      </div>
    </nav>
  );
}

/* ---------- Last word, on the page's own ground ---------- */

function Ending({ pack }: { pack: IndustryPack }) {
  const sales = pack.plan.talkToSales;
  return (
    <section className="iv-hero grid grid-cols-1 lg:grid-cols-2">
      <div className="px-6 py-16 lg:py-28 lg:pr-16 lg:pl-[max(24px,calc((100vw-1220px)/2+24px))]">
        <Title className="max-w-[14ch]">{pack.finalCta.title}</Title>
        <p className="mt-5 text-[17px] lg:text-[18px] leading-[1.6] max-w-[44ch]">{pack.finalCta.body}</p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <Link href={sales ? "/book-demo" : signupHref(pack.slug)} className="qm-btn qm-btn-primary qh-btn-lg">
            {sales ? "Talk to sales" : "Start free trial"}
          </Link>
          <Link href={sales ? signupHref(pack.slug) : "/book-demo"} className="qm-btn iv-btn-line qh-btn-lg">
            {sales ? "Start free trial" : "Book a demo"}
          </Link>
        </div>
        <p className="mt-4 text-[14px] opacity-85">14 days free. No card needed.</p>
      </div>
      <div className="relative min-h-[260px] sm:min-h-[340px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pack.finalCta.still} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover" />
      </div>
    </section>
  );
}

export default function IndustryPage({ pack, plans, mood, face, scene, sceneAt = "beside" }: IndustryPageProps) {
  return (
    <SiteShell
      clearNav={mood.dark}
      navGround={mood.dark ? undefined : mood.ground}
      logo={moodLogo(mood)}
      title={pack.seo.title}
      description={pack.seo.description}
      keywords={pack.seo.keywords}
      image={`/media/og/${pack.slug}.jpg`}
      imageAlt={pack.hero.title}
      offers={plans}
      faq={pack.questions.map((o) => ({ question: o.q, answer: o.a }))}
      breadcrumbs={[
        { name: "Home", url: "/" },
        { name: "Industries", url: "/for" },
        { name: pack.navName, url: `/for/${pack.slug}` },
      ]}
    >
      <div className="iv-page" data-industry={pack.slug} style={moodStyle(mood, face)}>
        <Hero pack={pack} scene={scene} sceneAt={sceneAt} dark={mood.dark} />
        <Day day={pack.day} />
        <section className="iv-section bg-[var(--iv-tint)]">
          <div className="qm-container">
            <Title className="max-w-[20ch]">{pack.jobs.title}</Title>
            <p className={`mt-4 ${LEDE}`}>{pack.jobs.lede}</p>
            <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-16 lg:gap-y-20">
              {pack.jobs.items.map((job, n) => (
                <Job key={job.title} job={job} pack={pack} wide={n === 0} />
              ))}
            </div>
          </div>
        </section>
        <Kinds kinds={pack.kinds} />
        <Estimate specs={pack.estimators} />
        <Extras pack={pack} />
        <StartAndPlan pack={pack} plans={plans} />
        <section className="iv-section iv-faq bg-white">
          <ObjectionList title="Questions people ask" items={pack.questions} />
        </section>
        <More pack={pack} />
        <Ending pack={pack} />
      </div>
    </SiteShell>
  );
}
