import React from 'react';
import { motion } from 'framer-motion';
import { LANDING_EASE } from '@/config/qmova-landing-assets';

const COMPARISON_ROWS = [
  {
    feature: 'Custom Multi-Step Booking Flows',
    basic: 'Basic 1:1 slots only',
    legacy: 'Locked on expensive tiers',
    qmova: '✓ Included from Day 1',
  },
  {
    feature: 'Instant On-Site Walk-In QR',
    basic: 'Not supported',
    legacy: 'Often requires iPad kiosks',
    qmova: '✓ Built-in QR & Mobile Web',
  },
  {
    feature: '100% White-Label & WhatsApp AI Bot',
    basic: 'Limited / Not built-in',
    legacy: 'Expensive enterprise add-on',
    qmova: '✓ Included on Growth+',
  },
  {
    feature: 'Required Lobby Hardware',
    basic: 'None',
    legacy: '$400–$1,000+ iPads & stands',
    qmova: '✓ Zero Hardware Needed',
  },
  {
    feature: 'Typical Monthly Cost',
    basic: '$12–$20 / seat (adds up fast)',
    legacy: '$299–$389 / mo per location',
    qmova: '✓ Fair Local Currency Pricing',
  },
];

export default function ComparisonSection() {
  return (
    <section
      id="compare"
      className="py-[64px] md:py-[88px] relative"
      style={{ background: 'linear-gradient(180deg, #F6F8FC 0%, #EFF3FA 100%)' }}
    >
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
          className="max-w-[720px] mx-auto mb-12 text-center"
        >
          <span className="inline-block text-[11.5px] font-bold tracking-[0.08em] uppercase text-[#1D4ED8] mb-2.5">
            Honest Comparison
          </span>
          <h2
            className="font-extrabold text-[clamp(28px,3.6vw,40px)] leading-[1.14] tracking-[-0.03em] text-[#0B1221] mb-3.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Why pay $300+/month for software built in 2012?
          </h2>
          <p className="text-[16.5px] text-[#475569] leading-[1.6]">
            Legacy queue companies charge a fortune for bulky lobby iPads. Basic calendar links
            can&apos;t handle walk-ins. Qmova delivers the complete modern flow fairly.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, amount: 0.16 }}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
          className="max-w-[1040px] mx-auto overflow-x-auto rounded-[20px] bg-white/84 backdrop-blur-[18px] border border-slate-300/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_12px_32px_-12px_rgba(15,23,42,0.08)]"
        >
          <table className="w-full border-collapse text-left min-w-[680px]">
            <thead>
              <tr>
                <th
                  className="py-4 px-5 border-b border-[#E2E8F0] text-[14px] font-bold text-[#0B1221] bg-[#F8FAFC]/70"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Features
                </th>
                <th
                  className="py-4 px-5 border-b border-[#E2E8F0] text-[14px] font-bold text-[#0B1221] bg-[#F8FAFC]/70"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Basic Calendar Links
                </th>
                <th
                  className="py-4 px-5 border-b border-[#E2E8F0] text-[14px] font-bold text-[#0B1221] bg-[#F8FAFC]/70"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Legacy Queue Tools
                  <span className="block text-[12px] font-medium text-[#64748B]">
                    ($299&ndash;$389/mo)
                  </span>
                </th>
                <th
                  className="py-4 px-5 border-b border-[#E2E8F0] text-[14px] font-bold text-[#0B1221] bg-[#DBEAFE]/55 border-l-[1.5px] border-l-blue-600/22 border-t-[3px] border-t-[#1D4ED8]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Qmova{' '}
                  <span className="inline-block ml-1.5 py-0.5 px-2 rounded-full bg-[#1D4ED8] text-white text-[10px] font-bold tracking-[0.04em] align-middle">
                    BEST VALUE
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.feature} className="group">
                  <td className="py-4 px-5 border-b border-[#E2E8F0] group-last:border-b-0 text-[14px] font-semibold text-[#0F172A]">
                    {row.feature}
                  </td>
                  <td className="py-4 px-5 border-b border-[#E2E8F0] group-last:border-b-0 text-[14px] text-[#475569]">
                    {row.basic}
                  </td>
                  <td className="py-4 px-5 border-b border-[#E2E8F0] group-last:border-b-0 text-[14px] text-[#475569]">
                    {row.legacy}
                  </td>
                  <td className="py-4 px-5 border-b border-[#E2E8F0] group-last:border-b-0 text-[14px] bg-[#EFF6FF]/65 border-l-[1.5px] border-l-blue-600/22 text-[#0B1221] font-semibold">
                    {row.qmova}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      </div>
    </section>
  );
}
