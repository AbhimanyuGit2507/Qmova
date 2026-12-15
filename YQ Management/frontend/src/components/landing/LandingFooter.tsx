import React, { useState } from 'react';
import Link from 'next/link';
import { useMotionValueEvent, useScroll } from 'framer-motion';
import { QmovaBrandMark } from './Navbar';
import { QMOVALANDING_INDUSTRY_ASSETS } from '@/config/qmova-landing-assets';

const FOOTER_COLUMNS: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  {
    title: 'Product',
    links: [
      { href: '/features', label: 'Features' },
      { href: '/pricing', label: 'Pricing' },
      { href: '/#how-it-works', label: 'How it works' },
      { href: '/changelog', label: 'Changelog' },
      { href: '/status', label: 'System status' },
    ],
  },
  {
    title: 'Industries',
    links: QMOVALANDING_INDUSTRY_ASSETS.map((ind) => ({ href: ind.href, label: ind.title })),
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About' },
      { href: '/contact', label: 'Contact' },
      { href: '/book-demo', label: 'Book a demo' },
      { href: '/docs', label: 'Documentation' },
      { href: '/support', label: 'Help centre' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/privacy', label: 'Privacy' },
      { href: '/terms', label: 'Terms' },
      { href: '/cookies', label: 'Cookies' },
      { href: '/security', label: 'Security' },
      { href: '/refund-policy', label: 'Refund policy' },
    ],
  },
];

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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr] gap-9 mb-10">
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

            {FOOTER_COLUMNS.map((col) => (
              <div key={col.title}>
                <h4
                  className="text-[13.5px] font-bold text-[#0B1221] mb-3.5"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {col.title}
                </h4>
                <ul className="list-none flex flex-col gap-2.5">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="hover:text-[#1D4ED8] transition-colors">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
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
