import React from 'react';
import { motion } from 'framer-motion';
import { LANDING_EASE } from '@/config/qmova-landing-assets';

const TRUST_ITEMS = [
  {
    title: 'Battle-Tested Under Full-Day Surge Traffic',
    body: 'Stress-tested across live, full-day school and institutional events without slowing down.',
  },
  {
    title: 'Zero App Downloads via Web & WhatsApp',
    body: 'Customers book or check in instantly inside their phone browser or WhatsApp chat.',
  },
  {
    title: 'Zero Hardware or iPad Costs',
    body: 'Skip $500 lobby kiosks and plastic buzzers. Print a QR poster and run on any device.',
  },
  {
    title: 'Built for Local & Global Businesses',
    body: 'Security-hardened cloud architecture with fair pricing adapted to your local currency.',
  },
];

export default function TrustStrip() {
  return (
    <section
      className="border-y border-slate-300/65 py-[34px]"
      style={{
        background:
          'linear-gradient(180deg, rgba(244, 247, 252, 0.9) 0%, rgba(238, 243, 250, 0.95) 100%)',
      }}
    >
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 18, filter: 'blur(4px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
        >
          {TRUST_ITEMS.map((item, idx) => (
            <div
              key={item.title}
              className={`pr-0 lg:pr-[18px] pb-4 lg:pb-0 border-b sm:border-b-0 border-slate-300/70 last:border-b-0 ${
                idx < 3 ? 'lg:border-r lg:border-slate-300/70' : ''
              } ${idx % 2 === 0 ? 'sm:border-r sm:border-slate-300/70 sm:pr-[18px] lg:border-r' : 'sm:border-r-0 lg:border-r'} ${
                idx === 3 ? 'lg:border-r-0 lg:pr-0' : ''
              }`}
            >
              <h4
                className="text-[14.5px] font-bold text-[#0B1221] mb-[5px] leading-[1.3]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {item.title}
              </h4>
              <p className="text-[13px] text-[#64748B] leading-[1.48]">{item.body}</p>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
