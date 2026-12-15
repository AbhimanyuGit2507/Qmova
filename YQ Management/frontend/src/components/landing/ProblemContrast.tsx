import React from 'react';
import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { LANDING_EASE } from '@/config/qmova-landing-assets';

const OLD_WAY = [
  'Staff stuck replying to endless booking calls and WhatsApp messages all day.',
  'Crowded front desks with messy paper clipboards and walk-ins leaving early.',
  'Customers arrive without giving key details — forcing repetitive intake questions.',
  'Paying $300+/month for bulky legacy kiosks or losing 20% to marketplace commissions.',
];

const QMOVA_WAY = [
  'Customers book online 24/7 through your custom white-label link or WhatsApp AI bot.',
  'On-site walk-ins scan a reception QR code to check in online in 15 seconds.',
  'Custom intake steps collect visit reason, practitioner, party size, or ID upfront.',
  'Zero hardware, zero commissions, and frontline staff learn it in under 5 minutes.',
];

export default function ProblemContrast() {
  return (
    <section className="qm-contrast-bg py-[64px] md:py-[88px] relative">
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
          className="max-w-[720px] mx-auto mb-12 text-center"
        >
          <span className="inline-block text-[11.5px] font-bold tracking-[0.08em] uppercase text-[#1D4ED8] mb-2.5">
            Old Way vs The Qmova Way
          </span>
          <h2
            className="font-extrabold text-[clamp(28px,3.6vw,40px)] leading-[1.14] tracking-[-0.03em] text-[#0B1221] mb-3.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Stop juggling phone calls, paper clipboards, and rigid calendar links.
          </h2>
          <p className="text-[16.5px] text-[#475569] leading-[1.6]">
            Most tools only handle half your business. Basic calendar links break when walk-ins
            arrive &mdash; and legacy queue systems cost a fortune.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-[1040px] mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
            whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.55, ease: LANDING_EASE }}
            className="p-8 rounded-[20px] bg-white/56 border border-slate-300/80"
          >
            <h3
              className="text-[19px] font-bold text-[#0B1221] mb-[18px]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              The Old Way
            </h3>
            <ul className="list-none flex flex-col gap-3.5">
              {OLD_WAY.map((item) => (
                <li key={item} className="flex items-start gap-[11px] text-[14.5px] text-[#334155] leading-[1.5]">
                  <X className="w-[18px] h-[18px] text-[#DC2626] shrink-0 mt-0.5 stroke-[2.4]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
            whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.55, delay: 0.08, ease: LANDING_EASE }}
            className="p-8 rounded-[20px] bg-white/90 border-[1.5px] border-blue-600/35 shadow-[0_20px_50px_-20px_rgba(29,78,216,0.18),inset_0_1px_0_#FFFFFF]"
          >
            <h3
              className="text-[19px] font-bold text-[#0B1221] mb-[18px]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              The Qmova Way
            </h3>
            <ul className="list-none flex flex-col gap-3.5">
              {QMOVA_WAY.map((item) => (
                <li key={item} className="flex items-start gap-[11px] text-[14.5px] text-[#334155] leading-[1.5]">
                  <Check className="w-[18px] h-[18px] text-[#059669] shrink-0 mt-0.5 stroke-[2.6]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
