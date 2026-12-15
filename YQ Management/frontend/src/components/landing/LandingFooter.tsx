import React, { useState } from 'react';
import Link from 'next/link';
import { useMotionValueEvent, useScroll } from 'framer-motion';
import { QmovaBrandMark } from './Navbar';
import { QMOVALANDING_INDUSTRY_ASSETS } from '@/config/qmova-landing-assets';

export default function LandingFooter() {
  const [showStickyCta, setShowStickyCta] = useState(false);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setShowStickyCta(latest > 480);
  });

  return (
    <>
      <footer className="bg-[#F4F6FA] border-t border-[#E2E8F0] pt-[58px] pb-[92px] md:pb-8 text-[13.5px] text-[#64748B]">
        <div className="qm-container">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr] gap-9 mb-10">
            <div>
              <Link
                href="/"
                className="inline-flex items-center gap-2.5 text-[21px] font-extrabold tracking-[-0.03em] text-[#0B1221] mb-3"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <QmovaBrandMark size={30} />
                <span>Qmova</span>
              </Link>
              <p className="max-w-[270px] leading-[1.58]">
                Custom white-label online appointment flows and instant on-site walk-in bookings for
                modern businesses.
              </p>
            </div>

            <div>
              <h4
                className="text-[13.5px] font-bold text-[#0B1221] mb-3.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Product
              </h4>
              <ul className="list-none flex flex-col gap-2.5">
                <li>
                  <a href="#how-it-works" className="hover:text-[#1D4ED8] transition-colors">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-[#1D4ED8] transition-colors">
                    Qmova Copilot &amp; AI Bot
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-[#1D4ED8] transition-colors">
                    Pricing
                  </a>
                </li>
                <li>
                  <a href="#live-sandbox" className="hover:text-[#1D4ED8] transition-colors">
                    Interactive Demo
                  </a>
                </li>
                <li>
                  <Link href="/login" className="hover:text-[#1D4ED8] transition-colors">
                    Log in
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4
                className="text-[13.5px] font-bold text-[#0B1221] mb-3.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Industries
              </h4>
              <ul className="list-none flex flex-col gap-2.5">
                {QMOVALANDING_INDUSTRY_ASSETS.slice(0, 5).map((ind) => (
                  <li key={ind.id}>
                    <Link href={ind.href} className="hover:text-[#1D4ED8] transition-colors">
                      {ind.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4
                className="text-[13.5px] font-bold text-[#0B1221] mb-3.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Resources &amp; Legal
              </h4>
              <ul className="list-none flex flex-col gap-2.5">
                <li>
                  <Link href="/features" className="hover:text-[#1D4ED8] transition-colors">
                    Platform Features
                  </Link>
                </li>
                <li>
                  <Link href="/docs" className="hover:text-[#1D4ED8] transition-colors">
                    Documentation
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-[#1D4ED8] transition-colors">
                    Contact Support
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-[#1D4ED8] transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-[#1D4ED8] transition-colors">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-[22px] border-t border-[#E2E8F0] flex flex-wrap justify-between gap-3 text-[12.5px]">
            <span>&copy; {new Date().getFullYear()} Qmova. All rights reserved.</span>
            <span>Built for modern SMBs &amp; multi-location teams worldwide.</span>
          </div>
        </div>
      </footer>

      {/* Sticky Mobile Bottom CTA Bar (appears after scrolling past hero) */}
      {showStickyCta && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-[55] py-3 px-4 bg-white/92 backdrop-blur-[14px] border-t border-[#E2E8F0] shadow-[0_-8px_24px_rgba(15,23,42,0.08)]">
          <Link href="/register" className="qm-btn qm-btn-primary w-full !h-11">
            Start Free &mdash; No Card Needed
          </Link>
        </div>
      )}
    </>
  );
}
