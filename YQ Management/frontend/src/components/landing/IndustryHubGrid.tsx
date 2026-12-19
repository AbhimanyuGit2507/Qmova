import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { LANDING_EASE, QMOVALANDING_INDUSTRY_ASSETS } from '@/config/qmova-landing-assets';

export default function IndustryHubGrid() {
  return (
    <section
      id="industries"
      className="qm-industries-bg py-[72px] md:py-[96px] border-b border-slate-900/[0.06]"
    >
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: LANDING_EASE }}
          className="max-w-[700px] mx-auto mb-12 text-center"
        >
          <span className="qm-eyebrow mb-4">Industry Blueprints</span>
          <h2
            className="font-bold text-[clamp(30px,3.8vw,46px)] leading-[1.08] tracking-[-0.036em] text-[#090D16] mb-4"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Built for real lobbies,{' '}
            <em className="serif-accent text-[1.08em] font-normal">clinics, and counters</em>.
          </h2>
          <p className="text-[16px] md:text-[17px] text-[#475569] leading-[1.6]">
            Start from a tailored blueprint with ready-made intake fields, staff routing, and QR
            walk-in templates — then customize everything.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 max-w-[1160px] mx-auto">
          {QMOVALANDING_INDUSTRY_ASSETS.map((card, index) => (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.14 }}
              transition={{ duration: 0.45, delay: (index % 3) * 0.06, ease: LANDING_EASE }}
            >
              <Link
                href={card.href}
                className="group bg-white border border-slate-900/[0.08] rounded-[20px] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03),0_16px_40px_-20px_rgba(15,23,42,0.12)] hover:-translate-y-1 hover:border-blue-600/30 hover:shadow-[0_24px_52px_-22px_rgba(29,78,216,0.2)] transition-all duration-300 flex flex-col h-full focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                  <Image
                    src={card.imageUrl}
                    alt={card.imageAlt}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 370px"
                    className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/92 backdrop-blur-md border border-slate-900/[0.08] qm-mono text-[10.5px] font-semibold text-[#090D16] shadow-xs">
                    {card.tag}
                  </span>
                </div>
                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <h3
                      className="text-[17px] font-bold tracking-[-0.02em] text-[#090D16]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {card.title}
                    </h3>
                    <ArrowUpRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0 mt-1" />
                  </div>
                  <p className="text-[13.5px] text-[#475569] leading-[1.52] mb-4 flex-1">
                    {card.description}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#1D4ED8]">
                    {card.ctaLabel}
                  </span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
