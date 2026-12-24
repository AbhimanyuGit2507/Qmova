import React, { useEffect, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Bell, Check, LayoutDashboard, MessageCircle, MessagesSquare, Pause, Play, Plus, Sparkles, Star, Tv, CalendarRange, UserCheck, X } from "lucide-react";
import type { DeskViewSpec, HeroCarouselSlide, LegacyComparisonSpec, MoatCardSpec, ProofStatSpec, ServiceJourneySpec } from "@/content/industries/types";
import { FilmToggle, starField, useBackgroundFilm } from "./film";
import JourneyStrip from "./JourneyStrip";

const STARS = starField(70, 29);

const i = (n: number) => ({ "--i": n }) as React.CSSProperties;

/* ---------- Short night hero for inner pages ---------- */

export function PageHero({
  title,
  lede,
  children,
  aside,
}: {
  title: React.ReactNode;
  lede?: React.ReactNode;
  children?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section className="qi-pagehero qi-grain" aria-labelledby="page-title">
      <div className="qi-stars" style={{ backgroundImage: STARS }} aria-hidden="true" />
      <div className={`qm-container ${aside ? "grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-12 items-center" : ""}`}>
        <div>
          <h1 id="page-title" className="qh-display qi-pagehero-title max-w-[17ch] qh-rise" style={i(0)}>
            {title}
          </h1>
          {lede && (
            <p className="qh-lede !text-[var(--sky-300)] mt-5 qh-rise" style={i(1)}>
              {lede}
            </p>
          )}
          {children && (
            <div className="mt-8 qh-rise" style={i(2)}>
              {children}
            </div>
          )}
        </div>
        {aside && <div className="qh-rise" style={i(3)}>{aside}</div>}
      </div>
    </section>
  );
}

/* ---------- Industry hero: film or graded still, headline in the industry face ---------- */

export function IndustryHero({
  lines,
  lede,
  note,
  motif,
  poster,
  film,
  objectPosition,
  alt,
  primary,
  secondary,
}: {
  lines: [string, string, string];
  lede: string;
  note: string;
  motif: { label: string; value: string; detail: string };
  poster?: string;
  film?: string;
  objectPosition: string;
  alt: string;
  primary: { href: string; label: string };
  secondary: { href: string; label: string };
}) {
  const { videoRef, started, playing, toggle } = useBackgroundFilm(film);
  return (
    <section className="qi-hero qi-grain" aria-labelledby="page-title">
      {poster && (
        <Head>
          <link rel="preload" as="image" href={poster} type="image/webp" fetchPriority="high" />
        </Head>
      )}
      <div className="qi-stars" style={{ backgroundImage: STARS }} aria-hidden="true" />
      {poster &&
        (film ? (
          <video
            ref={videoRef}
            className="qi-hero-media"
            style={{ objectPosition }}
            muted
            loop
            playsInline
            preload="none"
            poster={poster}
            aria-hidden="true"
            tabIndex={-1}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt={alt} className="qi-hero-media qi-drift" style={{ objectPosition }} fetchPriority="high" />
        ))}
      <span className="qi-hero-scrim" aria-hidden="true" />

      <div className="qm-container w-full pt-[120px] pb-[84px] md:py-[132px] grid grid-cols-1 md:grid-cols-[1.25fr_0.75fr] gap-10 items-end md:items-center">
        <div>
          <h1 id="page-title" className="qi-display qi-hero-title">
            <span className="qh-rise" style={i(0)}>{lines[0]}</span>
            <span className="qh-rise" style={i(1)}>{lines[1]}</span>
            <span className="qh-rise qi-accent" style={i(2)}>{lines[2]}</span>
          </h1>
          <p className="mt-6 max-w-[46ch] text-[clamp(16px,1.3vw,19.5px)] leading-[1.55] text-[rgba(232,241,247,0.88)] qh-rise" style={i(4)}>
            {lede}
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 qh-rise" style={i(5)}>
            <Link href={primary.href} className="qm-btn qm-btn-primary qh-btn-lg w-full sm:w-auto">
              {primary.label}
            </Link>
            <Link href={secondary.href} className="qm-btn qh-btn-ghost qh-btn-lg w-full sm:w-auto">
              {secondary.label}
            </Link>
          </div>
          <p className="mt-3.5 text-[13.5px] text-white/75 qh-rise" style={i(6)}>
            {note}
          </p>
        </div>
        <div className="hidden md:flex justify-end qh-rise" style={i(7)} aria-hidden="true">
          <div className="rounded-[22px] bg-[rgba(6,20,29,0.72)] backdrop-blur-md border border-white/18 px-6 py-5 min-w-[264px] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.85)]">
            <p className="text-[12.5px] font-medium text-[#BFD4E2]">{motif.label}</p>
            <p className="qi-display mt-1.5 text-[40px] leading-[1.05] qi-accent tracking-[-0.015em]">{motif.value}</p>
            <p className="mt-1.5 text-[14px] text-white/85">{motif.detail}</p>
          </div>
        </div>
      </div>
      {started && <FilmToggle playing={playing} onToggle={toggle} className="right-4 md:right-6 bottom-10" />}
    </section>
  );
}

/* ---------- Section heading ---------- */

export function SectionHead({
  title,
  lede,
  center = false,
  className = "",
}: {
  title: React.ReactNode;
  lede?: React.ReactNode;
  center?: boolean;
  className?: string;
}) {
  return (
    <div className={`${center ? "text-center mx-auto" : ""} ${className}`}>
      <h2 className={`qh-display qh-h2 max-w-[20ch] ${center ? "mx-auto" : ""}`}>{title}</h2>
      {lede && <p className={`qh-lede mt-5 ${center ? "mx-auto" : ""}`}>{lede}</p>}
    </div>
  );
}

/* ---------- A day you will recognise ---------- */

export function BeforeAfter({ rows }: { rows: { time: string; before: string; after: string }[] }) {
  return (
    <div className="mt-12">
      <div className="hidden md:grid grid-cols-[120px_1fr_1fr] gap-8 pb-3 border-b border-[var(--moon-200)] text-[13.5px] font-semibold text-[var(--ink-mute)]">
        <span />
        <span>How it goes now</span>
        <span className="text-[var(--ink)]">With Qmova</span>
      </div>
      <ol>
        {rows.map((r) => (
          <li
            key={r.time}
            className="grid grid-cols-1 md:grid-cols-[120px_1fr_1fr] gap-x-8 gap-y-3 py-7 border-b border-[var(--moon-200)]"
          >
            <span className="qh-ticket text-[22px] font-semibold text-[var(--ink)]">{r.time}</span>
            <p className="text-[16px] leading-[1.6] text-[var(--ink-soft)]">
              <span className="md:hidden block text-[12.5px] font-semibold text-[var(--ink-mute)] mb-1">How it goes now</span>
              {r.before}
            </p>
            <p className="text-[16px] leading-[1.6] text-[var(--ink)] md:border-l-2 md:border-[var(--qi-accent-ink)] md:pl-6">
              <span className="md:hidden block text-[12.5px] font-semibold text-[var(--qi-accent-ink)] mb-1">With Qmova</span>
              {r.after}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------- Straight answers ---------- */

export function ObjectionList({
  title,
  items,
  aside,
}: {
  title: string;
  items: { q: string; a: string }[];
  aside?: React.ReactNode;
}) {
  return (
    <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.7fr_1.3fr] gap-10 lg:gap-16 items-start">
      <div className="lg:sticky lg:top-28">
        <h2 className="qh-display qh-h2 max-w-[11ch]">{title}</h2>
        <p className="qh-lede mt-5">
          {aside ?? (
            <>
              Something else on your mind?{" "}
              <Link href="/contact" className="qh-link">
                Ask us
              </Link>
            </>
          )}
        </p>
      </div>
      <div className="qh-faq border-t border-[var(--moon-200)]">
        {items.map((f, n) => (
          <details key={f.q} open={n === 0} className="group border-b border-[var(--moon-200)]">
            <summary className="flex items-center justify-between gap-6 py-5 md:py-6 text-[17px] md:text-[18.5px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
              {f.q}
              <span className="qh-faq-icon shrink-0 w-11 h-11 rounded-full bg-[var(--moon-50)] grid place-items-center transition-transform duration-200">
                <Plus className="w-4 h-4" aria-hidden="true" />
              </span>
            </summary>
            <p className="pb-6 pr-12 text-[15.5px] leading-[1.65] text-[var(--ink-soft)] max-w-[62ch]">{f.a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}

/* ---------- What it replaces ---------- */

export function Replaces({ rows }: { rows: { old: string; with: string }[] }) {
  return (
    <ul className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-3">
      {rows.map((r) => (
        <li key={r.old} className="qi-card flex items-center gap-4 px-5 py-4">
          <span className="flex-1 text-[15px] text-[var(--ink-mute)] line-through decoration-[var(--moon-200)]">{r.old}</span>
          <ArrowRight className="w-4 h-4 shrink-0 text-[var(--qi-accent-ink)]" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-semibold text-[var(--ink)]">{r.with}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Final call to action over a still ---------- */

export function FinalCta({
  title,
  body,
  still,
  primary = { href: "/register", label: "Start free trial" },
  secondary = { href: "/book-demo", label: "Book a demo" },
}: {
  title: string;
  body: string;
  still?: string;
  primary?: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <section className="relative isolate overflow-hidden text-white qi-ground-night qi-grain">
      {still && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={still} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-10 w-full h-full object-cover opacity-55" />
      )}
      <span
        className="absolute inset-0 -z-10 bg-gradient-to-b from-[rgba(6,20,29,0.92)] via-[rgba(10,30,43,0.7)] to-[rgba(6,20,29,0.9)]"
        aria-hidden="true"
      />
      <div className="qm-container text-center py-[clamp(96px,12vw,180px)]">
        <h2 className="qi-display text-[clamp(40px,5.6vw,84px)] leading-none mx-auto max-w-[15ch]">{title}</h2>
        <p className="mt-5 mx-auto max-w-[46ch] text-[clamp(16px,1.25vw,19px)] leading-[1.55] text-white/85">{body}</p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link href={primary.href} className="qm-btn qm-btn-primary qh-btn-lg w-full sm:w-auto">
            {primary.label}
          </Link>
          <Link href={secondary.href} className="qm-btn qh-btn-ghost qh-btn-lg w-full sm:w-auto">
            {secondary.label}
          </Link>
        </div>
        <p className="mt-3.5 text-[13.5px] text-white/70">14 days free. No card needed.</p>
      </div>
    </section>
  );
}

/* ---------- Cross-fading Hero Carousel with Typewriter Benefit Line ---------- */

export function HeroCarousel({
  eyebrow,
  headline,
  accent,
  subline,
  note,
  slides,
  primary,
  secondary,
}: {
  eyebrow?: string;
  headline: [string, string];
  accent: string;
  subline: string;
  note: string;
  slides: HeroCarouselSlide[];
  primary: { href: string; label: string };
  secondary: { href: string; label: string };
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const active = slides[index] ?? slides[0];

  useEffect(() => {
    if (paused || slides.length < 2) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [paused, slides.length, index]);

  return (
    <section
      className="relative isolate overflow-clip text-white"
      style={{
        background:
          "radial-gradient(60% 70% at 78% 42%, rgba(40,92,118,0.28) 0%, rgba(10,30,43,0.18) 52%, transparent 100%), linear-gradient(180deg, #071822 0%, #06141D 100%)",
      }}
      aria-labelledby="page-title"
    >
      {slides[0] && (
        <Head>
          <link rel="preload" as="image" href={slides[0].image} type="image/webp" fetchPriority="high" />
        </Head>
      )}

      {/* Subtle ambient starfield at very low opacity */}
      <div className="qi-stars opacity-35" style={{ backgroundImage: STARS }} aria-hidden="true" />

      {/* Fixed navbar spacer outside .qm-container so cascade rules never collapse it */}
      <div className="h-[88px] lg:h-[96px]" aria-hidden="true" />

      <div className="qm-container pt-8 pb-16 lg:pt-12 lg:pb-20 grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-10 lg:gap-14 items-center">
        {/* Left: Calm, unobstructed editorial typography */}
        <div className="max-w-[580px]">
          {eyebrow && (
            <p className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] qi-accent mb-5 qh-rise" style={i(0)}>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--marigold-500)]" aria-hidden="true" />
              {eyebrow}
            </p>
          )}
          <h1
            id="page-title"
            className="qi-display text-[clamp(36px,3.9vw,58px)] leading-[1.05] tracking-[-0.024em] text-white"
          >
            <span className="block qh-rise" style={i(1)}>{headline[0]}</span>
            <span className="block qh-rise" style={i(2)}>{headline[1]}</span>
            <span className="block qh-rise qi-accent" style={i(3)}>{accent}</span>
          </h1>

          {/* Smooth single-line benefit rotation */}
          <div className="relative mt-5 min-h-[2.8rem] sm:min-h-[1.85rem]" aria-live="polite" aria-atomic="true">
            {slides.map((s, idx) => (
              <p
                key={s.benefit}
                aria-hidden={idx !== index}
                className={`absolute inset-x-0 top-0 text-[clamp(15.5px,1.2vw,18px)] font-medium leading-[1.45] text-[#D7E6F0] transition-all duration-700 ease-out motion-reduce:transition-none ${
                  idx === index ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1.5 pointer-events-none"
                }`}
              >
                {s.benefit}
              </p>
            ))}
          </div>

          {subline && (
            <p className="mt-3 max-w-[44ch] text-[15px] leading-[1.58] text-white/68 qh-rise" style={i(4)}>
              {subline}
            </p>
          )}

          <div className="mt-8 flex flex-col sm:flex-row gap-3 qh-rise" style={i(5)}>
            <Link href={primary.href} className="qm-btn qm-btn-primary qh-btn-lg w-full sm:w-auto">
              {primary.label}
            </Link>
            <Link href={secondary.href} className="qm-btn qh-btn-ghost qh-btn-lg w-full sm:w-auto">
              {secondary.label}
            </Link>
          </div>
          <p className="mt-4 text-[13px] text-white/75 qh-rise" style={i(6)}>
            {note}
          </p>
        </div>

        {/* Right: Clean framed real-world photography showcase */}
        <div className="w-full">
          <div className="relative overflow-hidden rounded-[24px] border border-white/14 bg-[#0A1E2B] aspect-[16/11] shadow-[0_36px_80px_-34px_rgba(0,0,0,0.85)]">
            {slides.map((s, idx) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={s.image}
                src={s.image}
                alt={idx === index ? s.alt : ""}
                aria-hidden={idx !== index}
                fetchPriority={idx === 0 ? "high" : "auto"}
                className={`absolute inset-0 w-full h-full object-cover transition-all duration-[900ms] ease-out motion-reduce:transition-none ${
                  idx === index ? "opacity-100 scale-100" : "opacity-0 scale-[1.03]"
                }`}
                style={{ objectPosition: s.objectPosition ?? "50% 35%" }}
              />
            ))}
            {/* Whisper-light bottom vignette solely for the corner pill */}
            <span
              className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[rgba(6,20,29,0.7)] to-transparent"
              aria-hidden="true"
            />
            <div className="absolute inset-x-3.5 bottom-3.5 flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 max-w-[calc(100%-64px)] text-[12px] font-medium text-white bg-[rgba(6,20,29,0.76)] backdrop-blur-md border border-white/15 rounded-full px-3.5 py-1.5 whitespace-nowrap overflow-hidden">
                <span className="w-1.5 h-1.5 shrink-0 rounded-full bg-[var(--marigold-500)]" aria-hidden="true" />
                <span className="font-semibold shrink-0">{active.motif.value}</span>
                <span aria-hidden="true" className="text-white/40 hidden sm:inline">·</span>
                <span className="text-white/80 truncate hidden sm:inline">{active.motif.detail}</span>
              </p>
              <span className="shrink-0 text-[11px] font-medium tracking-[0.04em] text-white/85 bg-[rgba(6,20,29,0.65)] backdrop-blur-md border border-white/12 rounded-full px-2.5 py-1 tabular-nums">
                {String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
              </span>
            </div>
          </div>

          {/* Minimal controls neatly outside below the frame */}
          <div className="mt-4 flex items-center justify-between px-1" role="group" aria-label="Hero highlights">
            <div className="flex items-center -ml-2">
              {slides.map((s, idx) => (
                <button
                  key={s.benefit}
                  type="button"
                  onClick={() => setIndex(idx)}
                  aria-label={`Show highlight ${idx + 1}: ${s.benefit}`}
                  aria-pressed={idx === index}
                  className="group grid h-11 min-w-11 place-items-center px-1"
                >
                  <span
                    className={`block h-1 rounded-full transition-all duration-300 ${
                      idx === index ? "w-9 bg-[var(--marigold-500)]" : "w-4 bg-white/45 group-hover:bg-white/70"
                    }`}
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Play highlights" : "Pause highlights"}
              className="inline-flex h-11 items-center gap-1.5 px-2 text-[13px] font-medium text-white/80 hover:text-white transition-colors"
            >
              {paused ? <Play className="w-3 h-3" aria-hidden="true" /> : <Pause className="w-3 h-3" aria-hidden="true" />}
              {paused ? "Play" : "Pause"}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom breathing spacer outside .qm-container so cascade rules never collapse it */}
      <div className="h-12 lg:h-16" aria-hidden="true" />
    </section>
  );
}

/* ---------- Ultra-Minimal Hairline Proof Strip ---------- */

export function ProofStrip({ items }: { items: ProofStatSpec[] }) {
  return (
    <section className="qh-proof bg-[#06141D] border-t border-white/10 text-white" aria-label="Published benchmarks">
      <div className="h-5 md:h-6" aria-hidden="true" />
      <div className="qm-container">
        <ul className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-8">
          {items.map((item) => (
            <li
              key={item.label}
              className="flex items-baseline gap-3.5 md:border-l first:md:border-l-0 md:border-white/10 first:md:pl-0 md:pl-7"
            >
              <span className="qi-display text-[26px] md:text-[28px] leading-none qi-accent whitespace-nowrap tabular-nums shrink-0">
                {item.stat}
              </span>
              <span className="text-[13px] leading-[1.45] text-white/70">
                {item.label}{" "}
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white/75 hover:text-white underline underline-offset-2 whitespace-nowrap transition-colors"
                >
                  {item.source}
                </a>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="h-5 md:h-6" aria-hidden="true" />
    </section>
  );
}

/* ---------- Interactive Service-Specific Patient Journeys ---------- */

export function ServiceJourneys({
  title,
  lede,
  services,
  customer,
}: {
  title: string;
  lede: string;
  services: ServiceJourneySpec[];
  /** What this industry calls the person waiting. */
  customer: string;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const current = services[activeIdx] ?? services[0];

  return (
    <section className="qh-section qi-ground-tint">
      <div className="qm-container">
        <SectionHead title={title} lede={lede} />

        {/* Service selector tabs */}
        <div role="tablist" aria-label="Example booked services" className="mt-9 flex flex-wrap gap-2.5">
          {services.map((svc, idx) => (
            <button
              key={svc.name}
              type="button"
              role="tab"
              aria-selected={idx === activeIdx}
              onClick={() => setActiveIdx(idx)}
              className={`rounded-full px-5 py-2.5 text-[14.5px] font-semibold border transition-colors ${
                idx === activeIdx
                  ? "bg-[var(--night-900)] text-white border-[var(--night-900)]"
                  : "bg-white/80 text-[var(--ink)] border-[var(--moon-200)] hover:bg-white"
              }`}
            >
              {svc.name}
            </button>
          ))}
        </div>

        <div className="mt-8 rounded-[24px] bg-white border border-[var(--moon-200)] p-6 sm:p-9 shadow-[0_24px_48px_-32px_rgba(6,20,29,0.2)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-6 border-b border-[var(--moon-200)]">
            <div>
              <h3 className="qi-display text-[28px] leading-tight text-[var(--ink)]">{current.name}</h3>
              <p className="mt-1 text-[15px] text-[var(--ink-soft)]">{current.subtitle}</p>
            </div>
            <span className="self-start sm:self-auto qh-ticket rounded-full bg-[var(--moon-50)] border border-[var(--moon-200)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--ink)]">
              Example ticket: {current.ticket}
            </span>
          </div>

          <div className="mt-6">
            <JourneyStrip key={current.name} stages={current.stages} ticket={current.ticket} />
          </div>

          {/* Exact live phone alerts sent at each step */}
          <div className="mt-10 pt-7 border-t border-[var(--moon-200)]">
            <p className="inline-flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[var(--qi-accent-ink)] mb-4">
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              What the {customer}&apos;s phone says at each step
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {current.stages.map((st, idx) => (
                <li key={`${current.name}-${st.name}`} className="rounded-[14px] bg-[var(--moon-50)] border border-[var(--moon-200)]/80 px-4 py-3.5">
                  <p className="text-[12px] font-semibold text-[var(--ink-mute)]">
                    Step {idx + 1} · {st.name} ({st.who})
                  </p>
                  <p className="mt-1 text-[14px] leading-[1.45] text-[var(--ink)]">&ldquo;{st.phoneAlert}&rdquo;</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Service Desk & My Desk (Role-Based Workspaces) ---------- */

function DeskCard({ desk, accent, icon }: { desk: DeskViewSpec; accent?: boolean; icon: React.ReactNode }) {
  return (
    <article
      className={`rounded-[24px] p-7 sm:p-9 flex flex-col ${
        accent
          ? "bg-[var(--night-900)] text-white border border-white/12 shadow-[0_30px_60px_-34px_rgba(6,20,29,0.55)]"
          : "qi-card qi-card-accent"
      }`}
    >
      <div className="flex items-center justify-between gap-4">
        <span
          className={`inline-flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[0.08em] ${
            accent ? "qi-accent" : "text-[var(--qi-accent-ink)]"
          }`}
        >
          {icon}
          {desk.badge}
        </span>
      </div>
      <h3 className={`qi-display text-[32px] sm:text-[36px] leading-[1.08] mt-3 ${accent ? "text-white" : "text-[var(--ink)]"}`}>
        {desk.title}
      </h3>
      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Built for">
        {desk.roles.map((r) => (
          <li
            key={r}
            className={`text-[12.5px] font-medium px-3 py-1 rounded-full ${
              accent ? "bg-white/10 text-white/90 border border-white/12" : "bg-[var(--moon-50)] text-[var(--ink)] border border-[var(--moon-200)]"
            }`}
          >
            {r}
          </li>
        ))}
      </ul>
      <p className={`mt-5 text-[16px] leading-[1.6] ${accent ? "text-white/80" : "text-[var(--ink-soft)]"}`}>{desk.summary}</p>
      <ul className={`mt-6 pt-6 border-t grid gap-3 ${accent ? "border-white/12" : "border-[var(--moon-200)]"}`}>
        {desk.features.map((f) => (
          <li key={f} className={`flex gap-3 text-[15px] leading-[1.5] ${accent ? "text-white/92" : "text-[var(--ink)]"}`}>
            <Check className={`w-4 h-4 mt-1 shrink-0 ${accent ? "qi-accent" : "text-[var(--qi-accent-ink)]"}`} aria-hidden="true" />
            {f}
          </li>
        ))}
      </ul>
    </article>
  );
}

export function TeamDesks({
  title,
  lede,
  serviceDesk,
  myDesk,
}: {
  title: string;
  lede: string;
  serviceDesk: DeskViewSpec;
  myDesk: DeskViewSpec;
}) {
  return (
    <section className="qh-section qi-ground-paper">
      <div className="qm-container">
        <SectionHead title={title} lede={lede} />
        <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          <DeskCard desk={serviceDesk} icon={<LayoutDashboard className="w-4 h-4" aria-hidden="true" />} />
          <DeskCard desk={myDesk} accent icon={<UserCheck className="w-4 h-4" aria-hidden="true" />} />
        </div>
      </div>
    </section>
  );
}

/* ---------- Platform Moats Strip (WhatsApp AI, AI TV, Copilot, GBP Reviews) ---------- */

const MOAT_ICON: Record<MoatCardSpec["icon"], React.ReactNode> = {
  whatsapp: <MessageCircle className="w-5 h-5" aria-hidden="true" />,
  tv: <Tv className="w-5 h-5" aria-hidden="true" />,
  copilot: <Sparkles className="w-5 h-5" aria-hidden="true" />,
  reviews: <Star className="w-5 h-5" aria-hidden="true" />,
  chat: <MessagesSquare className="w-5 h-5" aria-hidden="true" />,
  booking: <CalendarRange className="w-5 h-5" aria-hidden="true" />,
};

export function PlatformMoats({ title, lede, items }: { title: string; lede: string; items: MoatCardSpec[] }) {
  return (
    <section className="qh-section qi-ground-night qi-grain relative">
      <div className="qm-container">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <h2 className="qh-display qh-h2 max-w-[17ch] text-white">{title}</h2>
          <p className="qh-lede lg:max-w-[44ch]">{lede}</p>
        </div>
        <ul className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {items.map((m) => (
            <li
              key={m.title}
              className="rounded-[22px] bg-white/[0.045] border border-white/12 p-6 flex flex-col justify-between gap-4 hover:bg-white/[0.07] transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="w-10 h-10 rounded-full bg-white/10 grid place-items-center qi-accent">{MOAT_ICON[m.icon]}</span>
                  {m.stat && <span className="text-[12.5px] font-semibold qi-accent whitespace-nowrap">{m.stat}</span>}
                </div>
                <h3 className="mt-5 text-[18px] font-semibold leading-[1.3] text-white">{m.title}</h3>
                <p className="mt-2.5 text-[14.5px] leading-[1.6] text-white/76">{m.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- Legacy Queue Platforms vs Qmova ---------- */

export function LegacyVsQmova({ spec }: { spec: LegacyComparisonSpec }) {
  return (
    <section className="qh-section qi-ground-moon">
      <div className="qm-container">
        <SectionHead title={spec.title} lede={spec.lede} />
        <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          <div className="rounded-[22px] bg-white/65 border border-[var(--moon-200)] p-7 sm:p-8">
            <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-mute)]">{spec.legacyTitle}</p>
            <ul className="mt-6 grid gap-4">
              {spec.legacyPoints.map((pt) => (
                <li key={pt} className="flex gap-3 text-[15.5px] leading-[1.55] text-[var(--ink-soft)]">
                  <X className="w-4 h-4 mt-1 shrink-0 text-[#B45353]" aria-hidden="true" />
                  {pt}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-[22px] bg-[var(--night-900)] text-white border border-white/12 p-7 sm:p-8 shadow-[0_28px_56px_-32px_rgba(6,20,29,0.5)]">
            <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] qi-accent">With Qmova</p>
            <ul className="mt-6 grid gap-4">
              {spec.qmovaPoints.map((pt) => (
                <li key={pt} className="flex gap-3 text-[15.5px] leading-[1.55] text-white/92">
                  <Check className="w-4 h-4 mt-1 shrink-0 qi-accent" aria-hidden="true" />
                  {pt}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Other industries rail ---------- */

export function OtherIndustries({
  items,
  current,
}: {
  items: { slug: string; navName: string; card: string }[];
  current?: string;
}) {
  const list = items.filter((x) => x.slug !== current);
  return (
    <section className="qh-section qi-ground-moon">
      <div className="qm-container">
        <h2 className="qh-display qh-h3">Other places people wait</h2>
        <ul className="mt-8 -mx-6 px-6 sm:mx-0 sm:px-0 flex sm:grid sm:grid-cols-3 lg:grid-cols-7 gap-3 overflow-x-auto sm:overflow-visible snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {list.map((x) => (
            <li key={x.slug} className="shrink-0 w-[62%] sm:w-auto snap-start">
              <Link href={`/for/${x.slug}`} className="group relative block overflow-hidden rounded-[18px] aspect-[4/5] bg-[var(--night-800)] text-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.card} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none" />
                <span className="absolute inset-0 bg-gradient-to-t from-[rgba(6,20,29,0.95)] via-[rgba(6,20,29,0.35)] to-transparent" aria-hidden="true" />
                <span className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-2">
                  <span className="qh-display text-[20px] leading-[1.08]">{x.navName}</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
