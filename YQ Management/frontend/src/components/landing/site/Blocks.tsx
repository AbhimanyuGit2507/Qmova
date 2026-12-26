import React from "react";
import Link from "next/link";
import { Check, LayoutDashboard, MessageCircle, MessagesSquare, Plus, Sparkles, Star, Tv, CalendarRange, UserCheck, X } from "lucide-react";
import type { DeskViewSpec, LegacyComparisonSpec, MoatCardSpec, ProofStatSpec } from "@/content/industries/types";
import { starField } from "./film";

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
        className="absolute inset-0 -z-10 bg-gradient-to-b from-[rgba(9,14,32,0.92)] via-[rgba(14,23,51,0.7)] to-[rgba(9,14,32,0.9)]"
        aria-hidden="true"
      />
      <div className="qm-container text-center py-[clamp(96px,12vw,180px)]">
        <h2 className="qi-display text-[clamp(32px,4.5vw,66px)] leading-[1.06] mx-auto max-w-[15ch]">{title}</h2>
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

/* ---------- Ultra-Minimal Hairline Proof Strip ---------- */

export function ProofStrip({ items }: { items: ProofStatSpec[] }) {
  return (
    <section className="qh-proof bg-[#090E20] border-t border-white/10 text-white" aria-label="Published benchmarks">
      <div className="h-5 md:h-6" aria-hidden="true" />
      <div className="qm-container">
        <ul className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-8">
          {items.map((item) => (
            <li
              key={item.label}
              className="flex items-baseline gap-3.5 md:border-l first:md:border-l-0 md:border-white/10 first:md:pl-0 md:pl-7"
            >
              <span className="qi-display text-[21px] md:text-[23px] leading-none qi-accent whitespace-nowrap tabular-nums shrink-0">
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

/* ---------- Service Desk & My Desk (Role-Based Workspaces) ---------- */

function DeskCard({ desk, accent, icon }: { desk: DeskViewSpec; accent?: boolean; icon: React.ReactNode }) {
  return (
    <article
      className={`rounded-[24px] p-7 sm:p-9 flex flex-col ${
        accent
          ? "bg-[var(--night-900)] text-white border border-white/12 shadow-[0_30px_60px_-34px_rgba(9,14,32,0.55)]"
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
      <h3 className={`qi-display text-[26px] sm:text-[29px] leading-[1.12] mt-3 ${accent ? "text-white" : "text-[var(--ink)]"}`}>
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
          <div className="rounded-[22px] bg-[var(--night-900)] text-white border border-white/12 p-7 sm:p-8 shadow-[0_28px_56px_-32px_rgba(9,14,32,0.5)]">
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

