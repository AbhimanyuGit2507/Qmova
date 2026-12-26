import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
} from "framer-motion";
import {
  ArrowUpRight,
  Building2,
  Hospital,
  CalendarHeart,
  ChevronDown,
  Landmark,
  Menu,
  Scissors,
  Stethoscope,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { SIGNAL, Wordmark } from "@/components/brand/Wordmark";
import {
  QMOVALANDING_INDUSTRY_ASSETS,
  type IndustryAsset,
} from "@/config/qmova-landing-assets";

/** Logo colours of one page, so the logo matches its palette. */
export interface LogoColors {
  ink: string;
  accent: string;
}

const LOGO_TONES = {
  dark: { ink: "#FFFFFF", accent: SIGNAL },
  light: { ink: "#0E1733", accent: SIGNAL },
} satisfies Record<string, LogoColors>;

/** The Qmova logo, linking home: shared across header, footer and sign-in pages. */
export function QmovaWordmark({
  size = 30,
  tone = "light",
  colors,
}: {
  size?: number;
  tone?: "light" | "dark";
  colors?: LogoColors;
}) {
  return (
    <Link
      href="/"
      className="inline-flex items-center min-h-11 rounded-md"
      aria-label="Qmova home"
    >
      <Wordmark height={size} {...(colors ?? LOGO_TONES[tone])} />
    </Link>
  );
}

const INDUSTRY_ICONS: Record<
  IndustryAsset["id"],
  React.ComponentType<{ className?: string }>
> = {
  healthcare: Stethoscope,
  hospitals: Hospital,
  salons: Scissors,
  events: CalendarHeart,
  banks: Landmark,
  restaurants: UtensilsCrossed,
  autoRepair: Wrench,
  retailServices: Building2,
};

const DROPDOWN_SUBTITLES: Record<IndustryAsset["id"], string> = {
  healthcare: "Patient line, privacy screens, visit steps",
  hospitals: "Outpatients, pharmacy and wall screens",
  salons: "Your booking link, deposits, walk-in chairs",
  restaurants: "Door waitlist and table deposits",
  events: "One code for the door, meals and gifts",
  banks: "Counters, tickets and reports",
  autoRepair: "Job stages and ready messages",
  retailServices: "Hold a place, browse, collect later",
};

const NAV_LINKS = [
  { href: "/#platform", label: "Platform" },
  { href: "/features", label: "Features" },
  { href: "/demo", label: "Demo" },
  { href: "/pricing", label: "Pricing" },
];

/**
 * Site header. With `clear`, it floats over the hero film in white until the
 * visitor scrolls, then turns into the same light bar every other page has.
 */
export default function Navbar({
  clear = false,
  ground,
  logo,
}: {
  clear?: boolean;
  ground?: string;
  /** The page's own logo colours, on its hero and on the scrolled (light) header. */
  logo?: { hero: LogoColors; scrolled: LogoColors };
}) {
  const { user, loading } = useAuth();
  const { pathname } = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, "change", (latest) => {
    setScrolled(latest > 24);
  });

  useEffect(() => {
    const sync = () => setScrolled(window.scrollY > 24);
    sync();
    window.addEventListener("resize", sync, { passive: true });
    return () => window.removeEventListener("resize", sync);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDropdownOpen(false);
        setMobileOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  const onFilm = clear && !scrolled && !mobileOpen;
  const linkClass = (href: string) =>
    `px-3 py-2 rounded-full text-[14.5px] font-medium transition-colors ${
      onFilm
        ? "text-white/80 hover:text-white"
        : pathname === href
          ? "text-[var(--ink)] font-semibold"
          : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
    }`;

  return (
    <>
      <header
        className={`${clear ? "fixed inset-x-0" : "sticky"} top-0 z-[60] h-[72px] flex items-center border-b ${
          onFilm
            ? "qh-nav-clear bg-transparent border-transparent"
            : scrolled || mobileOpen
              ? "bg-[rgba(246,248,252,0.92)] backdrop-blur-xl border-[var(--moon-200)] shadow-[0_10px_30px_-22px_rgba(14,23,51,0.35)]"
              : "bg-[var(--moon-50)] border-transparent"
        }`}
        style={ground && !scrolled && !mobileOpen ? { background: ground } : undefined}
      >
        <div className="qm-container flex items-center justify-between gap-6">
          <QmovaWordmark
            size={28}
            tone={onFilm ? "dark" : "light"}
            colors={scrolled || mobileOpen ? logo?.scrolled : logo?.hero}
          />

          <nav
            className="hidden min-[900px]:flex items-center gap-1"
            aria-label="Main navigation"
          >
            <Link
              href={NAV_LINKS[0].href}
              className={linkClass(NAV_LINKS[0].href)}
            >
              {NAV_LINKS[0].label}
            </Link>

            <div
              ref={dropdownRef}
              className="relative"
              onMouseEnter={() => setDropdownOpen(true)}
              onMouseLeave={() => setDropdownOpen(false)}
            >
              <button
                type="button"
                aria-expanded={dropdownOpen}
                onClick={() => setDropdownOpen((prev) => !prev)}
                className={`${linkClass("")} inline-flex items-center gap-1 cursor-pointer bg-transparent border-0`}
              >
                <span>Industries</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${dropdownOpen ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {dropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute top-[calc(100%+10px)] left-1/2 -translate-x-1/2 w-[560px] p-2.5 bg-white border border-[var(--moon-200)] rounded-[20px] shadow-[0_28px_70px_-18px_rgba(14,23,51,0.35)] grid grid-cols-2 gap-1"
                  >
                    {QMOVALANDING_INDUSTRY_ASSETS.map((ind) => {
                      const Icon = INDUSTRY_ICONS[ind.id];
                      return (
                        <Link
                          key={ind.id}
                          href={ind.href}
                          onClick={() => setDropdownOpen(false)}
                          className="group p-2.5 rounded-xl flex items-start gap-3 hover:bg-[var(--moon-50)] transition-colors"
                        >
                          <span className="mt-0.5 w-9 h-9 rounded-full bg-[var(--signal-100)] text-[var(--night-900)] grid place-items-center shrink-0 group-hover:bg-[var(--signal-500)] transition-colors">
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="flex items-center justify-between gap-1 text-[14px] text-[var(--ink)] font-semibold">
                              <span className="truncate">{ind.title}</span>
                              <ArrowUpRight
                                className="w-3.5 h-3.5 text-[var(--ink-mute)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                aria-hidden="true"
                              />
                            </span>
                            <span className="block text-[12.5px] text-[var(--ink-mute)] leading-[1.35] mt-0.5">
                              {DROPDOWN_SUBTITLES[ind.id]}
                            </span>
                          </span>
                        </Link>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {NAV_LINKS.slice(1).map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={linkClass(l.href)}
                aria-current={pathname === l.href ? "page" : undefined}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="hidden min-[900px]:flex items-center gap-2">
            {!loading && user ? (
              <Link
                href="/dashboard"
                className={`qm-btn qm-btn-sm ${onFilm ? "qh-btn-ghost" : "qm-btn-dark"}`}
                  style={onFilm || !logo ? undefined : ({ "--navy": logo.scrolled.ink } as React.CSSProperties)}
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link href="/login" className={linkClass("/login")}>
                  Log in
                </Link>
                <Link
                  href="/register"
                  className={`qm-btn qm-btn-sm ${onFilm ? "qh-btn-ghost" : "qm-btn-dark"}`}
                  style={onFilm || !logo ? undefined : ({ "--navy": logo.scrolled.ink } as React.CSSProperties)}
                >
                  Start free trial
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className={`min-[900px]:hidden inline-flex items-center justify-center w-11 h-11 rounded-full border cursor-pointer ${
              onFilm
                ? "border-white/35 bg-[rgba(14,23,51,0.3)] text-white"
                : "border-[var(--moon-200)] bg-white text-[var(--ink)]"
            }`}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
          </button>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileOpen(false)}
              className="min-[900px]:hidden fixed inset-0 z-[95] bg-[rgba(9,14,32,0.62)] backdrop-blur-sm border-0 cursor-pointer"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Site navigation"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="min-[900px]:hidden fixed inset-y-0 right-0 z-[100] w-[min(90vw,380px)] flex flex-col text-white border-l border-white/12 shadow-[-24px_0_60px_rgba(5,8,20,0.65)]"
              style={{
                background:
                  "radial-gradient(120% 70% at 90% 0%, #1D2D66 0%, #0E1733 46%, #090E20 100%)",
              }}
            >
              <div className="shrink-0 h-[72px] px-6 flex items-center justify-between border-b border-white/10">
                <div onClick={() => setMobileOpen(false)}>
                  <QmovaWordmark size={28} tone="dark" />
                </div>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center w-11 h-11 rounded-full border border-white/20 bg-white/[0.06] text-white hover:bg-white/14 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-6 flex flex-col gap-6">
                <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
                  {NAV_LINKS.map((l) => {
                    const active = pathname === l.href;
                    return (
                      <Link
                        key={l.href}
                        href={l.href}
                        onClick={() => setMobileOpen(false)}
                        className={`group flex items-center justify-between py-2.5 border-b border-white/[0.08] last:border-b-0 transition-colors ${
                          active
                            ? "text-[#FFE083]"
                            : "text-white hover:text-[#FFE083]"
                        }`}
                      >
                        <span className="qh-display text-[26px] leading-[1.12]">
                          {l.label}
                        </span>
                        <ArrowUpRight
                          className={`w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                            active ? "text-[var(--signal-400)]" : "text-white/45 group-hover:text-[var(--signal-400)]"
                          }`}
                          aria-hidden="true"
                        />
                      </Link>
                    );
                  })}
                </nav>

                <div>
                  <p className="qh-ticket text-[11px] font-semibold uppercase tracking-[0.09em] text-[var(--sky-300)] mb-3">
                    Industries
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {QMOVALANDING_INDUSTRY_ASSETS.map((ind) => {
                      const Icon = INDUSTRY_ICONS[ind.id];
                      const active = pathname === ind.href;
                      return (
                        <Link
                          key={ind.id}
                          href={ind.href}
                          onClick={() => setMobileOpen(false)}
                          className={`group flex items-start gap-3 p-2.5 -mx-2.5 rounded-2xl transition-colors ${
                            active
                              ? "bg-white/10 ring-1 ring-[var(--signal-400)]/45"
                              : "hover:bg-white/[0.06]"
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-9 h-9 rounded-full grid place-items-center shrink-0 border transition-colors ${
                              active
                                ? "bg-[var(--signal-500)] border-[var(--signal-500)] text-[var(--night-950)]"
                                : "bg-white/[0.06] border-white/12 text-[var(--signal-400)] group-hover:bg-[var(--signal-500)] group-hover:text-[var(--night-950)] group-hover:border-[var(--signal-500)]"
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="flex items-center justify-between gap-2 text-[14.5px] font-semibold text-white">
                              <span className="truncate">{ind.title}</span>
                              <ArrowUpRight
                                className="w-3.5 h-3.5 text-white/35 group-hover:text-[var(--signal-400)] shrink-0 transition-colors"
                                aria-hidden="true"
                              />
                            </span>
                            <span className="block text-[12px] leading-[1.35] text-[var(--sky-300)] mt-0.5">
                              {DROPDOWN_SUBTITLES[ind.id]}
                            </span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="shrink-0 px-6 pt-4 pb-6 border-t border-white/10 bg-[rgba(9,14,32,0.72)] backdrop-blur-md flex flex-col gap-2.5">
                {!loading && user ? (
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="qm-btn qm-btn-primary w-full"
                  >
                    Go to dashboard
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/register"
                      onClick={() => setMobileOpen(false)}
                      className="qm-btn qm-btn-primary w-full"
                    >
                      Start free trial
                    </Link>
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="qm-btn qh-btn-ghost w-full"
                    >
                      Log in
                    </Link>
                    <p className="text-center text-[12px] text-[var(--sky-300)] mt-0.5">
                      14 days free. No card needed.
                    </p>
                  </>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
