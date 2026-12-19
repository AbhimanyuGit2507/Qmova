import React from "react";
import Head from "next/head";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import { FilmToggle, starField, useBackgroundFilm } from "./film";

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
          <div className="rounded-[22px] bg-[rgba(10,30,43,0.62)] backdrop-blur-md border border-white/15 px-6 py-5 min-w-[260px] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.8)]">
            <p className="text-[12.5px] text-[var(--sky-300)]">{motif.label}</p>
            <p className="qi-display mt-1 text-[38px] leading-[1.05] qi-accent">{motif.value}</p>
            <p className="mt-1 text-[14px] text-white/80">{motif.detail}</p>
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
        <ul className="mt-8 -mx-6 px-6 sm:mx-0 sm:px-0 flex sm:grid sm:grid-cols-3 lg:grid-cols-6 gap-3 overflow-x-auto sm:overflow-visible snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {list.map((x) => (
            <li key={x.slug} className="shrink-0 w-[62%] sm:w-auto snap-start">
              <Link href={`/for/${x.slug}`} className="group relative block overflow-hidden rounded-[18px] aspect-[4/5] bg-[var(--night-800)] text-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.card} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none" />
                <span className="absolute inset-0 bg-gradient-to-t from-[rgba(6,20,29,0.95)] via-[rgba(6,20,29,0.35)] to-transparent" aria-hidden="true" />
                <span className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-2">
                  <span className="qh-display text-[21px] leading-[1.08]">{x.navName}</span>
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
