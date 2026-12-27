import React, { useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
} from "framer-motion";
import { QmovaWordmark } from "./Navbar";
import {
  LANDING_EASE,
  QMOVALANDING_INDUSTRY_ASSETS,
} from "@/config/qmova-landing-assets";

const FOOTER_COLUMNS: Array<{
  title: string;
  links: Array<{ href: string; label: string }>;
}> = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/demo", label: "Try the demo" },
      { href: "/pricing", label: "Pricing" },
      { href: "/#platform", label: "Platform" },
      { href: "/changelog", label: "Changelog" },
      { href: "/status", label: "System status" },
    ],
  },
  {
    title: "Industries",
    links: [
      ...QMOVALANDING_INDUSTRY_ASSETS.map((ind) => ({ href: ind.href, label: ind.title })),
      { href: "/for", label: "Every kind of business" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
      { href: "/book-demo", label: "Book a demo" },
      { href: "/blog", label: "Blog" },
      { href: "/help", label: "Help centre" },
      { href: "/docs", label: "Policies and API docs" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
      { href: "/cookies", label: "Cookies" },
      { href: "/security", label: "Security" },
      { href: "/trust", label: "Trust centre" },
      { href: "/refund-policy", label: "Refund policy" },
    ],
  },
];

export default function LandingFooter() {
  const [showStickyCta, setShowStickyCta] = useState(false);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, "change", (latest) => {
    setShowStickyCta(latest > 720);
  });

  return (
    <>
      <footer className="bg-[var(--night-950)] pt-[72px] pb-[100px] md:pb-10 text-[14px] text-[var(--sky-300)]">
        <div className="qm-container">
          <div className="grid grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr] gap-x-8 gap-y-11 mb-14">
            <div className="col-span-2 lg:col-span-1">
              <QmovaWordmark size={30} tone="dark" />
              <p className="mt-5 max-w-[30ch] leading-[1.6]">
                Walk-ins, bookings, journeys, WhatsApp and payments in one calm
                system.
              </p>
            </div>

            {FOOTER_COLUMNS.map((col) => (
              <div key={col.title}>
                <h3 className="text-[14px] font-semibold text-white mb-4">
                  {col.title}
                </h3>
                <ul className="list-none flex flex-col gap-3">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className="hover:text-white transition-colors"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-white/12 flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <span>
              &copy; {new Date().getFullYear()} Qmova. All rights reserved.
            </span>
            <span>Made for the people on both sides of the counter.</span>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {showStickyCta && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ duration: 0.22, ease: LANDING_EASE }}
            className="md:hidden fixed bottom-0 left-0 right-0 z-[55] py-3 px-4 bg-[rgba(246,248,252,0.94)] backdrop-blur-xl border-t border-[var(--moon-200)] shadow-[0_-8px_24px_rgba(14,23,51,0.12)]"
          >
            <Link
              href="/register"
              className="qm-btn qm-btn-primary w-full !h-11"
            >
              Start free trial
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
