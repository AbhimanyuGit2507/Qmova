import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { LANDING_EASE, QMOVALANDING_INDUSTRY_ASSETS } from '@/config/qmova-landing-assets';

export default function IndustryHubGrid() {
  return (
    <section
      id="industries"
      className="qm-industries-bg py-[64px] md:py-[88px] border-y border-[#D6CCBE]/55 relative"
    >
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
          className="max-w-[720px] mx-auto mb-12 text-center"
        >
          <span className="inline-block text-[11.5px] font-bold tracking-[0.08em] uppercase text-[#92400E] mb-2.5">
            Industry Solutions
          </span>
          <h2
            className="font-extrabold text-[clamp(28px,3.6vw,40px)] leading-[1.14] tracking-[-0.03em] text-[#0B1221] mb-3.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Designed for real-world businesses &mdash; not just tech teams.
          </h2>
          <p className="text-[16.5px] text-[#475569] leading-[1.6]">
            Pick your industry to explore ready-made booking flows, walk-in templates, and exact
            features built for your daily workflow.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[22px] max-w-[1080px] mx-auto">
          {QMOVALANDING_INDUSTRY_ASSETS.map((card, index) => (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
              whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              viewport={{ once: true, amount: 0.16 }}
              transition={{ duration: 0.55, delay: (index % 3) * 0.08, ease: LANDING_EASE }}
            >
              <Link
                href={card.href}
                className="group bg-white/88 backdrop-blur-[14px] border border-white/95 rounded-[18px] overflow-hidden shadow-[0_12px_32px_-16px_rgba(68,52,34,0.14),0_0_0_1px_rgba(214,204,190,0.5)] hover:-translate-y-1 hover:shadow-[0_24px_48px_-18px_rgba(68,52,34,0.22),0_0_0_1px_rgba(29,78,216,0.28)] transition-all duration-300 flex flex-col h-full"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-[#E2E8F0]">
                  <Image
                    src={card.imageUrl}
                    alt={card.imageAlt}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 340px"
                    className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                  />
                </div>
                <div className="pt-[18px] px-5 pb-5 flex flex-col flex-1">
                  <h3
                    className="text-[16.5px] font-bold text-[#0B1221] mb-1.5"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {card.title}
                  </h3>
                  <p className="text-[13.5px] text-[#475569] leading-[1.5] mb-3 flex-1">
                    {card.description}
                  </p>
                  <span className="inline-flex items-center gap-[5px] text-[13px] font-semibold text-[#1D4ED8]">
                    {card.ctaLabel} &rarr;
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
