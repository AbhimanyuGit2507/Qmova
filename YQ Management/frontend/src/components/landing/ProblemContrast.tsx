import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, X } from 'lucide-react';
import { LANDING_EASE } from '@/config/qmova-landing-assets';

const REPLACED_TOOLS = [
  { tool: 'Calendar booking link', pain: 'Breaks completely when walk-in visitors show up unannounced.' },
  { tool: 'Clipboard & paper tickets', pain: 'Crowded lobbies, lost names, zero wait-time visibility.' },
  { tool: '$500+ lobby iPad kiosks', pain: 'Expensive hardware, broken mounts, technician lock-in.' },
  { tool: 'Manual WhatsApp replies', pain: 'Frontline staff answering the same slot questions all day.' },
  { tool: 'Separate review & feedback app', pain: 'Unhappy wait-time guests post 1-star public reviews first.' },
];

const QMOVA_FLOW = [
  '24/7 white-label online bookings + geofenced door QR walk-ins on one live board.',
  'Multi-stage service journeys route guests cleanly across desks, rooms, and SLAs.',
  'Zero hardware required — runs on phones, laptops, tablets, and any smart TV browser.',
  'Two-way WhatsApp inbox plus 24/7 AI Care Bot handles questions and bookings automatically.',
  'Smart wait-time threshold routes happy visits to Google Reviews and issues privately.',
];

export default function ProblemContrast() {
  return (
    <section className="qm-contrast-bg py-[72px] md:py-[96px] border-b border-slate-900/[0.06]">
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: LANDING_EASE }}
          className="max-w-[700px] mx-auto mb-12 text-center"
        >
          <span className="qm-eyebrow mb-4">Replace Five Disconnected Tools</span>
          <h2
            className="font-bold text-[clamp(30px,3.8vw,46px)] leading-[1.08] tracking-[-0.036em] text-[#090D16] mb-4"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Stop stitching together{' '}
            <em className="serif-accent text-[1.08em] font-normal">patchwork front-desk software</em>.
          </h2>
          <p className="text-[16px] md:text-[17px] text-[#475569] leading-[1.6]">
            Most teams run five fragile tools that never talk to each other. Qmova replaces the
            entire stack with one calm operating layer.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-5 max-w-[1120px] mx-auto items-stretch">
          {/* Fragmented Stack */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.5, ease: LANDING_EASE }}
            className="rounded-[22px] bg-white/70 border border-slate-900/[0.08] p-7 flex flex-col"
          >
            <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200/80">
              <h3
                className="text-[18px] font-bold text-[#090D16]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                The Fragmented Stack
              </h3>
              <span className="qm-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-rose-50 text-[#BE123C] border border-rose-200/70">
                5 tools · $300+/mo
              </span>
            </div>
            <ul className="list-none flex flex-col gap-3.5 flex-1">
              {REPLACED_TOOLS.map((item) => (
                <li key={item.tool} className="flex items-start gap-3 text-[14px] leading-[1.5]">
                  <span className="mt-0.5 w-5 h-5 rounded-full bg-rose-50 text-[#DC2626] grid place-items-center shrink-0 border border-rose-200/70">
                    <X className="w-3 h-3 stroke-[2.5]" />
                  </span>
                  <span>
                    <strong className="text-[#090D16] font-semibold">{item.tool}:</strong>{' '}
                    <span className="text-[#64748B]">{item.pain}</span>
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Center Bridge Arrow */}
          <div className="hidden lg:flex items-center justify-center" aria-hidden="true">
            <span className="w-10 h-10 rounded-full bg-white border border-slate-900/10 shadow-sm grid place-items-center text-[#1D4ED8]">
              <ArrowRight className="w-4 h-4" />
            </span>
          </div>

          {/* Unified Qmova Flow */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.5, delay: 0.08, ease: LANDING_EASE }}
            className="rounded-[22px] bg-white border border-blue-600/25 p-7 shadow-[0_24px_60px_-24px_rgba(29,78,216,0.22),inset_0_1px_0_#FFFFFF] flex flex-col relative overflow-hidden"
          >
            <div
              className="absolute top-0 inset-x-0 h-[3px]"
              style={{ background: 'linear-gradient(90deg, #1D4ED8 0%, #4338CA 100%)' }}
              aria-hidden="true"
            />
            <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-100">
              <h3
                className="text-[18px] font-bold text-[#090D16]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                One Unified Qmova Flow
              </h3>
              <span className="qm-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
                1 platform · 0% fees
              </span>
            </div>
            <ul className="list-none flex flex-col gap-3.5 flex-1">
              {QMOVA_FLOW.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-[14px] text-[#334155] leading-[1.5]"
                >
                  <span className="mt-0.5 w-5 h-5 rounded-full bg-[#ECFDF5] text-[#059669] grid place-items-center shrink-0 border border-[#A7F3D0]">
                    <Check className="w-3 h-3 stroke-[2.8]" />
                  </span>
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
