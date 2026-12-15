import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { LANDING_EASE } from '@/config/qmova-landing-assets';

export default function FinalCtaBanner() {
  return (
    <section className="qm-final-cta-bg relative py-[84px] px-6 text-center overflow-hidden text-white">
      <svg
        className="absolute inset-0 w-full h-full opacity-45 pointer-events-none"
        viewBox="0 0 1440 400"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M-120 340 C 320 120, 780 390, 1560 90"
          stroke="url(#qmDarkSilk)"
          strokeWidth="2"
        />
        <path
          d="M-80 260 C 420 60, 860 330, 1560 190"
          stroke="url(#qmDarkSilk)"
          strokeWidth="1.2"
          opacity="0.6"
        />
        <defs>
          <linearGradient id="qmDarkSilk" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor="#60A5FA" stopOpacity="0" />
            <stop offset="0.5" stopColor="#93C5FD" stopOpacity="0.9" />
            <stop offset="1" stopColor="#818CF8" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <motion.div
        initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
        whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.55, ease: LANDING_EASE }}
        className="relative z-[2] max-w-[720px] mx-auto"
      >
        <h2
          className="font-extrabold text-[clamp(28px,4vw,42px)] leading-[1.14] tracking-[-0.03em] mb-3.5"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Launch your custom booking and walk-in flow in the next 5 minutes.
        </h2>
        <p className="text-[16.5px] text-[#CBD5E1] mb-[30px]">
          Keep your current phone number and website. Test Qmova free alongside your current setup
          today.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.975 }}>
            <Link href="/register" className="qm-btn qm-btn-primary">
              Start Free &mdash; No Card Needed
            </Link>
          </motion.div>
          <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.975 }}>
            <Link href="/book-demo" className="qm-btn qm-btn-glass-dark">
              Book a 15-Min Guided Setup
            </Link>
          </motion.div>
        </div>
      </motion.div>
    </section>
  );
}
