import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';
import { LANDING_CTA_BG, LANDING_EASE } from '@/config/qmova-landing-assets';

export default function FinalCtaBanner() {
  return (
    <section className="qm-final-cta-bg relative py-[88px] md:py-[112px] px-6 text-center overflow-hidden text-white">
      {/* Bespoke Copyright-Free Obsidian Glass Visual */}
      <div className="absolute inset-0 z-0 pointer-events-none select-none">
        <Image
          src={LANDING_CTA_BG}
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-center opacity-95"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 70% at 50% 45%, rgba(5,8,20,0.42) 0%, rgba(5,8,20,0.72) 100%)',
          }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.5, ease: LANDING_EASE }}
        className="relative z-[2] max-w-[740px] mx-auto"
      >
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.08] border border-white/15 backdrop-blur-md qm-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#93C5FD] mb-6">
          <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
          Ready in 5 minutes
        </div>

        <h2
          className="font-bold text-[clamp(32px,4.5vw,52px)] leading-[1.06] tracking-[-0.038em] mb-4 text-white"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Give every customer a{' '}
          <em
            className="italic font-normal text-[#93C5FD]"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            calmer arrival
          </em>
          .
        </h2>
        <p className="text-[16.5px] text-slate-300 leading-[1.6] max-w-[560px] mx-auto mb-8">
          Keep your existing phone number and website. Run Qmova free alongside your current setup
          for 14 days — no hardware, no credit card.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
          <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.98 }}>
            <Link href="/register" className="qm-btn qm-btn-primary group">
              <span>Start Free — No Card Needed</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-[3px]" />
            </Link>
          </motion.div>
          <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.98 }}>
            <Link href="/book-demo" className="qm-btn qm-btn-glass-dark">
              Book a 15-Min Walkthrough
            </Link>
          </motion.div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12.5px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-[#34D399]" /> 14-day Growth trial
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-[#34D399]" /> Cancel anytime
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-[#34D399]" /> No commission on bookings
          </span>
        </div>
      </motion.div>
    </section>
  );
}
