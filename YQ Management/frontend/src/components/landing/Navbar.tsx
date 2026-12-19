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
import {
  QMOVALANDING_INDUSTRY_ASSETS,
  type IndustryAsset,
} from "@/config/qmova-landing-assets";

/** The Qmova logo, linking home: shared across header, footer and sign-in pages. */
export function QmovaWordmark({
  size = 34,
  tone = "light",
}: {
  size?: number;
  tone?: "light" | "dark";
}) {
  const height = Math.round(size * 0.62);
  return (
    <Link
      href="/"
      className="inline-flex items-center rounded-md"
      aria-label="Qmova home"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={
          tone === "dark" ? "/qmova-dark-logo.webp" : "/qmova-light-logo.webp"
        }
        alt="Qmova"
        width={Math.round((height * 800) / 127)}
        height={height}
        style={{ height, width: "auto" }}
      />
    </Link>
  );
}

const INDUSTRY_ICONS: Record<
  IndustryAsset["id"],
  React.ComponentType<{ className?: string }>
> = {
  healthcare: Stethoscope,
  salons: Scissors,
  events: CalendarHeart,
  banks: Landmark,
  restaurants: UtensilsCrossed,
  autoRepair: Wrench,
  retailServices: Building2,
};

const DROPDOWN_SUBTITLES: Record<IndustryAsset["id"], string> = {
  healthcare: "Patient line, privacy screens, visit steps",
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
  { href: "/pricing", label: "Pricing" },
];

/**
 * Site header. With `clear`, it floats over the hero film in white until the
 * visitor scrolls, then turns into the same light bar every other page has.
 */
export default function Navbar({ clear = false }: { clear?: boolean }) {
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
        className={`${clear ? "fixed inset-x-0" : "sticky"} top-0 z-[60] h-[72px] flex items-center transition-[background-color,border-color,box-shadow] duration-200 border-b ${
          onFilm
            ? "qh-nav-clear bg-transparent border-transparent"
            : scrolled || mobileOpen
              ? "bg-[rgba(243,246,248,0.9)] backdrop-blur-xl border-[var(--moon-200)] shadow-[0_10px_30px_-22px_rgba(10,30,43,0.35)]"
              : "bg-[var(--moon-50)] border-transparent"
        }`}
      >
        <div className="qm-container flex items-center justify-between gap-6">
          <QmovaWordmark size={32} tone={onFilm ? "dark" : "light"} />

          <nav
            className="hidden md:flex items-center gap-1"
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
                    className="absolute top-[calc(100%+10px)] left-1/2 -translate-x-1/2 w-[560px] p-2.5 bg-white border border-[var(--moon-200)] rounded-[20px] shadow-[0_28px_70px_-18px_rgba(10,30,43,0.35)] grid grid-cols-2 gap-1"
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
                          <span className="mt-0.5 w-9 h-9 rounded-full bg-[var(--lamp-100)] text-[var(--night-900)] grid place-items-center shrink-0 group-hover:bg-[var(--marigold-500)] transition-colors">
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

          <div className="hidden md:flex items-center gap-2">
            {!loading && user ? (
              <Link
                href="/dashboard"
                className="qm-btn qm-btn-primary qm-btn-sm"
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
                  className={`qm-btn qm-btn-sm ${onFilm ? "qh-btn-ghost" : "qm-btn-primary"}`}
                >
                  Start free trial
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className={`md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full border cursor-pointer ${
              onFilm
                ? "border-white/35 bg-[rgba(10,30,43,0.3)] text-white"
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
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="md:hidden fixed top-[72px] left-0 right-0 z-[59] bg-[var(--moon-50)] border-b border-[var(--moon-200)] px-6 py-5 pb-7 flex flex-col gap-2 max-h-[calc(100dvh-72px)] overflow-y-auto shadow-[0_24px_50px_rgba(10,30,43,0.2)]"
          >
            {NAV_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMobileOpen(false)}
                className="text-[17px] font-semibold text-[var(--ink)] py-2.5"
              >
                {l.label}
              </Link>
            ))}
            <p className="text-[13px] font-semibold text-[var(--ink-mute)] pt-4 mt-1 border-t border-[var(--moon-200)]">
              Industries
            </p>
            <div className="grid grid-cols-1">
              {QMOVALANDING_INDUSTRY_ASSETS.map((ind) => {
                const Icon = INDUSTRY_ICONS[ind.id];
                return (
                  <Link
                    key={ind.id}
                    href={ind.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 text-[15px] text-[var(--ink-soft)] py-2.5"
                  >
                    <Icon className="w-4 h-4 text-[var(--marigold-600)]" />
                    <span>{ind.title}</span>
                  </Link>
                );
              })}
            </div>
            <div className="pt-4 mt-1 border-t border-[var(--moon-200)] flex flex-col gap-2.5">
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
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="qm-btn qm-btn-glass w-full"
                  >
                    Log in
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="qm-btn qm-btn-primary w-full"
                  >
                    Start free trial
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
