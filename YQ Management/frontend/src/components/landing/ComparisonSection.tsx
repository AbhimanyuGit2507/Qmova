import React from 'react';
import { motion } from 'framer-motion';
import { Check, Minus, X } from 'lucide-react';
import { LANDING_EASE } from '@/config/qmova-landing-assets';

interface ComparisonRow {
  feature: string;
  basic: string;
  basicState: 'no' | 'partial';
  legacy: string;
  legacyState: 'no' | 'partial';
  qmova: string;
}

const COMPARISON_ROWS: ComparisonRow[] = [
  {
    feature: 'Custom Multi-Step Booking Flows',
    basic: 'Basic 1:1 slots only',
    basicState: 'partial',
    legacy: 'Locked on enterprise tiers',
    legacyState: 'partial',
    qmova: 'Included from Day 1',
  },
  {
    feature: 'Instant Geofenced Walk-In QR',
    basic: 'Not supported',
    basicState: 'no',
    legacy: 'Often requires iPad kiosks',
    legacyState: 'partial',
    qmova: 'Built-in mobile QR + web',
  },
  {
    feature: 'Multi-Stage Journeys & SLA Alerts',
    basic: 'Not supported',
    basicState: 'no',
    legacy: 'Complex add-on modules',
    legacyState: 'partial',
    qmova: 'Native flow orchestrator',
  },
  {
    feature: 'AI Copilot & Bilingual Voice TV',
    basic: 'Not included',
    basicState: 'no',
    legacy: 'Not available',
    legacyState: 'no',
    qmova: '4-scope AI + neural TTS',
  },
  {
    feature: 'White-Label & WhatsApp AI Bot',
    basic: 'Limited branding',
    basicState: 'partial',
    legacy: 'Costly enterprise add-on',
    legacyState: 'partial',
    qmova: 'Included on Growth+',
  },
  {
    feature: 'Deposits, Payments & Commissions',
    basic: 'Basic links, per-seat fees',
    basicState: 'partial',
    legacy: 'Third-party add-ons',
    legacyState: 'partial',
    qmova: 'Stripe & Paystack (0% fee)',
  },
  {
    feature: 'Required Lobby Hardware',
    basic: 'None',
    basicState: 'partial',
    legacy: '$400–$1,000+ iPads & stands',
    legacyState: 'no',
    qmova: 'Zero hardware required',
  },
];

function StatusIcon({ state }: { state: 'no' | 'partial' }) {
  if (state === 'no') {
    return (
      <span className="inline-grid place-items-center w-4 h-4 rounded-full bg-rose-50 text-[#DC2626] shrink-0">
        <X className="w-2.5 h-2.5 stroke-[2.8]" />
      </span>
    );
  }
  return (
    <span className="inline-grid place-items-center w-4 h-4 rounded-full bg-slate-100 text-[#64748B] shrink-0">
      <Minus className="w-2.5 h-2.5 stroke-[2.8]" />
    </span>
  );
}

export default function ComparisonSection() {
  return (
    <section
      id="compare"
      className="py-[72px] md:py-[96px] bg-white border-b border-slate-900/[0.06]"
    >
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: LANDING_EASE }}
          className="max-w-[700px] mx-auto mb-12 text-center"
        >
          <span className="qm-eyebrow mb-4">Honest Comparison</span>
          <h2
            className="font-bold text-[clamp(30px,3.8vw,46px)] leading-[1.08] tracking-[-0.036em] text-[#090D16] mb-4"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Why pay $300+/month for{' '}
            <em className="serif-accent text-[1.08em] font-normal">legacy queue software</em>?
          </h2>
          <p className="text-[16px] md:text-[17px] text-[#475569] leading-[1.6]">
            Legacy vendors charge a fortune for lobby iPads. Basic calendar links break on walk-ins.
            Qmova delivers the complete modern stack fairly.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.14 }}
          transition={{ duration: 0.5, ease: LANDING_EASE }}
          className="max-w-[1080px] mx-auto overflow-x-auto rounded-[22px] bg-white border border-slate-900/[0.09] shadow-[0_16px_44px_-24px_rgba(15,23,42,0.14)]"
        >
          <table className="w-full border-collapse text-left min-w-[720px]">
            <thead>
              <tr>
                <th
                  className="py-4 px-5 border-b border-slate-200 text-[13.5px] font-bold text-[#090D16] bg-[#F8FAFC]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Capability
                </th>
                <th
                  className="py-4 px-5 border-b border-slate-200 text-[13.5px] font-bold text-[#090D16] bg-[#F8FAFC]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Calendar Links
                  <span className="block qm-mono text-[11px] font-medium text-[#64748B] mt-0.5">
                    $12–$20 / seat
                  </span>
                </th>
                <th
                  className="py-4 px-5 border-b border-slate-200 text-[13.5px] font-bold text-[#090D16] bg-[#F8FAFC]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Legacy Queue Tools
                  <span className="block qm-mono text-[11px] font-medium text-[#64748B] mt-0.5">
                    $299–$389 / mo
                  </span>
                </th>
                <th
                  className="py-4 px-5 border-b border-blue-200 text-[13.5px] font-bold text-[#090D16] bg-[#EFF6FF] border-l border-l-blue-200/80 border-t-[3px] border-t-[#1D4ED8]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <span className="inline-flex items-center gap-2">
                    Qmova
                    <span className="qm-mono py-0.5 px-2 rounded-full bg-[#1D4ED8] text-white text-[10px] font-bold tracking-[0.05em]">
                      UNIFIED OS
                    </span>
                  </span>
                  <span className="block qm-mono text-[11px] font-medium text-[#1D4ED8] mt-0.5">
                    Local currency pricing
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.feature} className="group">
                  <td className="py-3.5 px-5 border-b border-slate-100 group-last:border-b-0 text-[13.5px] font-semibold text-[#090D16]">
                    {row.feature}
                  </td>
                  <td className="py-3.5 px-5 border-b border-slate-100 group-last:border-b-0 text-[13.5px] text-[#475569]">
                    <span className="inline-flex items-center gap-2">
                      <StatusIcon state={row.basicState} />
                      <span>{row.basic}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-5 border-b border-slate-100 group-last:border-b-0 text-[13.5px] text-[#475569]">
                    <span className="inline-flex items-center gap-2">
                      <StatusIcon state={row.legacyState} />
                      <span>{row.legacy}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-5 border-b border-blue-100/70 group-last:border-b-0 text-[13.5px] bg-[#EFF6FF]/65 border-l border-l-blue-200/80 text-[#090D16] font-semibold">
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-grid place-items-center w-4 h-4 rounded-full bg-[#059669] text-white shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                      <span>{row.qmova}</span>
                    </span>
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
