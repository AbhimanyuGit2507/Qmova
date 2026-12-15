import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { ChevronDown, Menu, X } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { QMOVALANDING_INDUSTRY_ASSETS } from '@/config/qmova-landing-assets';

export function QmovaBrandMark({ size = 34 }: { size?: number }) {
  const radius = size <= 30 ? 8 : 10;
  const iconSize = Math.round(size * 0.58);
  return (
    <span
      className="inline-grid place-items-center shrink-0"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 60%, #3730A3 100%)',
        boxShadow: '0 6px 16px -4px rgba(29, 78, 216, 0.55), inset 0 1px 0 rgba(255,255,255,0.35)',
      }}
      aria-hidden="true"
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="11.5" cy="11.5" r="7.5" />
        <path d="M16.5 16.5L21 21" />
        <circle cx="11.5" cy="11.5" r="2.2" fill="#FFFFFF" stroke="none" />
      </svg>
    </span>
  );
}

const DROPDOWN_SUBTITLES: Record<string, string> = {
  healthcare: 'Custom patient intake & QR walk-ins',
  education: 'Admissions, parent days & surge events',
  salons: '0% commission bookings & walk-in chairs',
  restaurants: 'Zero cover-fee tables & door QR waitlists',
  autoRepair: 'Vehicle/device intake & bay drop-offs',
  retailServices: 'Consultations, optical & multi-branch desks',
};

export default function Navbar() {
  const { user, loading } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setScrolled(latest > 18);
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setMobileOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  return (
    <>
      <header
        className={`sticky top-0 z-[60] h-[74px] flex items-center border-b transition-all duration-250 backdrop-blur-[18px] ${
          scrolled
            ? 'bg-white/90 border-slate-300/70 shadow-[0_8px_30px_-14px_rgba(15,23,42,0.12)]'
            : 'bg-[#F6F8FC]/75 border-slate-300/55'
        }`}
      >
        <div className="qm-container flex items-center justify-between gap-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[21px] font-extrabold tracking-[-0.03em] text-[#0B1221]"
            style={{ fontFamily: 'var(--font-display)' }}
            aria-label="Qmova Home"
          >
            <QmovaBrandMark size={34} />
            <span>Qmova</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[14.5px] font-medium text-[#475569]" aria-label="Main navigation">
            <a href="#how-it-works" className="hover:text-[#0B1221] transition-colors">
              How It Works
            </a>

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
                className="inline-flex items-center gap-1 text-[14.5px] font-medium text-[#475569] hover:text-[#0B1221] transition-colors cursor-pointer bg-transparent border-0"
              >
                <span>Industries</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>

              <AnimatePresence>
                {dropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute top-[calc(100%+14px)] left-1/2 -translate-x-1/2 w-[520px] p-3.5 bg-white/95 backdrop-blur-[22px] border border-slate-300/85 rounded-2xl shadow-[0_24px_60px_-16px_rgba(15,23,42,0.18)] grid grid-cols-2 gap-1.5"
                  >
                    {QMOVALANDING_INDUSTRY_ASSETS.map((ind) => (
                      <Link
                        key={ind.id}
                        href={ind.href}
                        onClick={() => setDropdownOpen(false)}
                        className="p-2.5 px-3 rounded-[10px] flex flex-col gap-0.5 hover:bg-[#EFF6FF] transition-colors"
                      >
                        <strong className="text-[13.5px] text-[#0F172A] font-semibold">
                          {ind.title}
                        </strong>
                        <span className="text-[12px] text-[#64748B] leading-[1.4]">
                          {DROPDOWN_SUBTITLES[ind.id]}
                        </span>
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <a href="#compare" className="hover:text-[#0B1221] transition-colors">
              Why Qmova
            </a>
            <a href="#pricing" className="hover:text-[#0B1221] transition-colors">
              Pricing
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-4">
            {!loading && user ? (
              <Link href="/dashboard" className="qm-btn qm-btn-primary qm-btn-sm">
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-[14.5px] font-semibold text-[#334155] hover:text-[#0B1221] transition-colors"
                >
                  Log in
                </Link>
                <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.975 }}>
                  <Link href="/register" className="qm-btn qm-btn-primary qm-btn-sm">
                    Start Free
                  </Link>
                </motion.div>
              </>
            )}
          </div>

          <button
            type="button"
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-[10px] border border-slate-300/75 bg-white/80 text-[#0F172A] cursor-pointer"
            aria-label="Toggle navigation"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="md:hidden fixed top-[74px] left-0 right-0 z-[59] bg-white/98 backdrop-blur-[20px] border-b border-slate-200 px-6 py-5 pb-7 flex flex-col gap-3.5 shadow-[0_24px_50px_rgba(15,23,42,0.14)]"
          >
            <a
              href="#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="text-[16px] font-semibold text-[#0F172A] py-1"
            >
              How It Works
            </a>
            <a
              href="#industries"
              onClick={() => setMobileOpen(false)}
              className="text-[16px] font-semibold text-[#0F172A] py-1"
            >
              Industries
            </a>
            <a
              href="#compare"
              onClick={() => setMobileOpen(false)}
              className="text-[16px] font-semibold text-[#0F172A] py-1"
            >
              Why Qmova
            </a>
            <a
              href="#pricing"
              onClick={() => setMobileOpen(false)}
              className="text-[16px] font-semibold text-[#0F172A] py-1"
            >
              Pricing
            </a>
            {!loading && user ? (
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="qm-btn qm-btn-primary w-full mt-1"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="text-[16px] font-semibold text-[#0F172A] py-1"
                >
                  Log in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="qm-btn qm-btn-primary w-full mt-1"
                >
                  Start Free — Live in 5 Mins
                </Link>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
