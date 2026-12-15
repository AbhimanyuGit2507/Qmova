import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Clock, Globe, Mail, Search, Shield, Sparkles } from 'lucide-react';
import { LANDING_EASE, LANDING_SPRING } from '@/config/qmova-landing-assets';

type CopilotKey = 'clinic' | 'salon' | 'school';

const COPILOT_PRESETS: Record<
  CopilotKey,
  { label: string; input: string; prefix: string; output: string }
> = {
  clinic: {
    label: 'Dental Clinic (3 Doctors)',
    input: '"Dental clinic with 3 doctors, new-patient intake & walk-in emergencies"',
    prefix: 'Live in 26s:',
    output: '3 doctor flows + emergency walk-in QR + WhatsApp AI Care Bot active.',
  },
  salon: {
    label: 'Barbershop (5 Chairs)',
    input: '"Barbershop with 5 stylists, beard add-ons & weekend walk-in chairs"',
    prefix: 'Live in 22s:',
    output: '5 stylist flows + add-on pricing + Instagram link & door QR poster ready.',
  },
  school: {
    label: 'School Open Day',
    input: '"School open day with Admissions, Bursar & Grade 8–12 teacher desks"',
    prefix: 'Live in 31s:',
    output: '3 department queues + parent intake fields + high-surge check-in mode enabled.',
  },
};

export default function TechBento() {
  const [copilotKey, setCopilotKey] = useState<CopilotKey>('clinic');
  const activeCopilot = COPILOT_PRESETS[copilotKey];

  return (
    <section
      id="how-it-works"
      className="qm-tech-bg py-[64px] md:py-[88px] border-t border-slate-300/55 relative"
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
            Powerful Under the Hood &bull; Simple on Screen
          </span>
          <h2
            className="font-extrabold text-[clamp(28px,3.6vw,40px)] leading-[1.14] tracking-[-0.03em] text-[#0B1221] mb-3.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Smart technology that feels{' '}
            <em className="serif-accent">effortless from day one</em>.
          </h2>
          <p className="text-[16.5px] text-[#475569] leading-[1.6]">
            Powerful automation engineered for non-technical teams &mdash; zero coding, zero 50-page
            manuals.
          </p>
        </motion.div>

        <div className="grid grid-cols-12 gap-5 max-w-[1080px] mx-auto">
          {/* CARD 1: Custom White-Label Booking Flows */}
          <motion.div
            initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
            whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.55, ease: LANDING_EASE }}
            className="qm-glass-card col-span-12 md:col-span-6 p-7 flex flex-col justify-between gap-[18px] hover:-translate-y-0.5"
          >
            <div>
              <h3
                className="text-[18.5px] font-bold text-[#0B1221] mb-1.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Custom White-Label Booking Flows
              </h3>
              <p className="text-[14px] text-[#475569] leading-[1.55]">
                Tailor custom intake questions, services, staff routing, and durations to match your
                exact brand &mdash; hosted cleanly on your own logo, colors, and custom domain.
              </p>
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 py-[5px] px-2.5 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-[#1D4ED8] text-[11.5px] font-semibold w-fit mb-2.5">
                <Globe className="w-[13px] h-[13px]" />
                <span>Your Logo &amp; Custom Domain</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 p-3.5 bg-slate-50/90 border border-[#E2E8F0] rounded-xl">
                <span className="inline-flex items-center gap-1.5 py-[7px] px-3 bg-white border border-[#CBD5E1] rounded-lg text-[12.5px] font-semibold text-[#0F172A] shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
                  1. Service
                </span>
                <span className="text-[#94A3B8]">&rarr;</span>
                <span className="inline-flex items-center gap-1.5 py-[7px] px-3 bg-white border border-[#CBD5E1] rounded-lg text-[12.5px] font-semibold text-[#0F172A] shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
                  2. Practitioner
                </span>
                <span className="text-[#94A3B8]">&rarr;</span>
                <span className="inline-flex items-center gap-1.5 py-[7px] px-3 bg-white border border-[#CBD5E1] rounded-lg text-[12.5px] font-semibold text-[#0F172A] shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
                  3. Date &amp; Time
                </span>
              </div>
            </div>
          </motion.div>

          {/* CARD 2: Walk-In QR Standee & WhatsApp Sync */}
          <motion.div
            initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
            whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.55, delay: 0.07, ease: LANDING_EASE }}
            className="qm-glass-card col-span-12 md:col-span-6 p-7 flex flex-col justify-between gap-[18px] hover:-translate-y-0.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_122px] gap-4 items-center">
              <div>
                <h3
                  className="text-[18.5px] font-bold text-[#0B1221] mb-1.5"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Walk-In QR Standee &amp; WhatsApp Sync
                </h3>
                <p className="text-[14px] text-[#475569] leading-[1.55]">
                  Let on-site walk-ins register via QR in 15 seconds, triggering instant ticket
                  confirmations and 5-minute alerts over WhatsApp and Email.
                </p>
                <div className="flex flex-wrap gap-2 mt-3.5">
                  <span className="inline-flex items-center gap-1.5 py-[5px] px-[11px] rounded-lg bg-white border border-[#E2E8F0] text-[12px] font-semibold text-[#334155]">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="#22C55E">
                      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2Z" />
                    </svg>
                    WhatsApp
                  </span>
                  <span className="inline-flex items-center gap-1.5 py-[5px] px-[11px] rounded-lg bg-white border border-[#E2E8F0] text-[12px] font-semibold text-[#334155]">
                    <Mail className="w-[13px] h-[13px] text-[#0284C7]" />
                    Email
                  </span>
                </div>
              </div>

              <svg
                viewBox="0 0 120 130"
                width="118"
                height="128"
                fill="none"
                aria-label="Printable tabletop QR standee"
                className="mx-auto sm:mx-0"
              >
                <path d="M24 114 L98 118 L112 104 L36 100 Z" fill="#CBD5E1" opacity="0.55" />
                <path d="M26 16 L98 20 L88 114 L16 110 Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.6" />
                <path d="M98 20 L108 104 L88 114 Z" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.4" />
                <text x="57" y="34" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0F172A">
                  Scan to Check In
                </text>
                <g transform="translate(34,42)" fill="#0F172A">
                  <rect x="0" y="0" width="14" height="14" rx="2" fill="none" stroke="#0F172A" strokeWidth="3" />
                  <rect x="4" y="4" width="6" height="6" />
                  <rect x="32" y="0" width="14" height="14" rx="2" fill="none" stroke="#0F172A" strokeWidth="3" />
                  <rect x="36" y="4" width="6" height="6" />
                  <rect x="0" y="32" width="14" height="14" rx="2" fill="none" stroke="#0F172A" strokeWidth="3" />
                  <rect x="4" y="36" width="6" height="6" />
                  <rect x="20" y="4" width="6" height="6" />
                  <rect x="20" y="16" width="8" height="8" />
                  <rect x="34" y="20" width="10" height="8" />
                  <rect x="18" y="32" width="10" height="10" />
                  <rect x="34" y="34" width="12" height="12" />
                </g>
              </svg>
            </div>
          </motion.div>

          {/* CARD 3 (FULL WIDTH): Qmova Copilot & 24/7 AI Care Bot */}
          <motion.div
            initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
            whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.55, delay: 0.12, ease: LANDING_EASE }}
            className="qm-glass-card col-span-12 p-7 flex flex-col justify-between gap-[18px]"
            style={{
              background:
                'linear-gradient(135deg, rgba(238, 242, 255, 0.92) 0%, rgba(239, 246, 255, 0.92) 55%, rgba(255, 255, 255, 0.9) 100%)',
              border: '1.5px solid rgba(129, 140, 248, 0.42)',
              boxShadow: '0 16px 40px -18px rgba(67, 56, 202, 0.22), inset 0 1px 0 #FFFFFF',
            }}
          >
            <div>
              <div className="inline-flex items-center gap-[7px] text-[11.5px] font-bold tracking-[0.06em] uppercase text-[#4338CA] mb-1.5">
                <Sparkles className="w-4 h-4" />
                <span>Meet Qmova Copilot &amp; 24/7 AI Care Bot</span>
              </div>
              <h3
                className="text-[18.5px] font-bold text-[#0B1221] mb-1"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Hate setting up software? Tell Qmova what your business does &mdash; and let our AI
                chatbot book customers 24/7.
              </h3>
              <p className="text-[14px] text-[#475569] leading-[1.55]">
                Describe your setup in plain English to generate custom intake flows in seconds,
                while our AI Care Bot answers customer questions and books slots over Web &amp;
                WhatsApp.
              </p>

              <div className="flex flex-wrap gap-2 my-3">
                {(Object.keys(COPILOT_PRESETS) as CopilotKey[]).map((key) => {
                  const active = copilotKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCopilotKey(key)}
                      className={`relative py-1.5 px-3 rounded-full text-[12px] font-semibold border cursor-pointer transition-colors ${
                        active
                          ? 'text-white border-[#4338CA]'
                          : 'border-indigo-300/70 bg-white/75 text-[#334155] hover:border-[#4338CA]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="copilot-prompt-pill"
                          transition={LANDING_SPRING}
                          className="absolute inset-0 rounded-full bg-[#4338CA]"
                        />
                      )}
                      <span className="relative z-10">{COPILOT_PRESETS[key].label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1.15fr] gap-3.5 items-center">
              <div className="py-3 px-4 rounded-xl bg-white/95 border border-indigo-200/90 text-[13px] text-[#0F172A] flex items-center gap-[9px] shadow-[0_4px_14px_-6px_rgba(67,56,202,0.14)] min-h-[54px]">
                <Search className="w-4 h-4 text-[#4338CA] shrink-0" />
                <AnimatePresence mode="wait">
                  <motion.span
                    key={`in-${copilotKey}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                  >
                    {activeCopilot.input}
                  </motion.span>
                </AnimatePresence>
              </div>

              <div className="text-center text-[#4338CA] font-bold text-[18px]">&rarr;</div>

              <div className="py-3 px-4 rounded-xl bg-white/95 border border-[#22C55E]/45 text-[13px] text-[#0F172A] flex items-center gap-[9px] shadow-[0_4px_14px_-6px_rgba(67,56,202,0.14)] min-h-[54px]">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="#22C55E" className="shrink-0">
                  <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2Z" />
                </svg>
                <AnimatePresence mode="wait">
                  <motion.span
                    key={`out-${copilotKey}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                  >
                    <strong>{activeCopilot.prefix}</strong> {activeCopilot.output}
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>

          {/* CARD 4: Synced Appointments & Walk-Ins */}
          <motion.div
            initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
            whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.55, delay: 0.05, ease: LANDING_EASE }}
            className="qm-glass-card col-span-12 md:col-span-6 p-7 flex flex-col justify-between gap-[18px] hover:-translate-y-0.5"
          >
            <div>
              <h3
                className="text-[18.5px] font-bold text-[#0B1221] mb-1.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Synced Appointments &amp; Walk-Ins
              </h3>
              <p className="text-[14px] text-[#475569] leading-[1.55]">
                Both booking modes merged onto one calm live screen &mdash; with smart gap
                optimization and optional Smart TV AI voice lobby callouts.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.1fr] gap-3 bg-slate-50/90 border border-[#E2E8F0] rounded-xl p-3">
              <div>
                <div className="text-[11px] font-bold text-[#334155] mb-2">Synced Timeline</div>
                <div className="flex items-center gap-2 text-[11px] text-[#64748B] mb-[7px] qm-mono">
                  <span>9:00</span>
                  <div className="h-4 rounded-[5px] flex-1 bg-[#BFDBFE]" />
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[#64748B] mb-[7px] qm-mono">
                  <span>9:30</span>
                  <div className="h-4 rounded-[5px] flex-1 bg-[#A7F3D0] max-w-[75%]" />
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[#64748B] qm-mono">
                  <span>10:00</span>
                  <div className="h-4 rounded-[5px] flex-1 bg-[#FDE68A] max-w-[60%]" />
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-[#334155] mb-2">Live Walk-In Flow</div>
                <div className="flex justify-between text-[11.5px] py-[5px] border-b border-[#E2E8F0] text-[#334155]">
                  <strong>Sarah Jenkins</strong>
                  <span>Dr. Nair</span>
                </div>
                <div className="flex justify-between text-[11.5px] py-[5px] border-b border-[#E2E8F0] text-[#334155]">
                  <strong>David Mokoena</strong>
                  <span>Dr. Patel</span>
                </div>
                <div className="flex justify-between text-[11.5px] py-[5px] text-[#334155]">
                  <strong>Chloe Dupont</strong>
                  <span>Dr. Nair</span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* CARD 5: Enterprise Reliability, Reviews & Privacy */}
          <motion.div
            initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
            whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.55, delay: 0.12, ease: LANDING_EASE }}
            className="qm-glass-card col-span-12 md:col-span-6 p-7 flex flex-col justify-between gap-[18px] hover:-translate-y-0.5"
          >
            <div>
              <h3
                className="text-[18.5px] font-bold text-[#0B1221] mb-1.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Enterprise Reliability, Reviews &amp; Privacy
              </h3>
              <p className="text-[14px] text-[#475569] leading-[1.55]">
                Private tenant architecture with automated post-visit Google Reviews collection and
                zero competitor marketplace ads.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-slate-50/95 border border-[#E2E8F0] rounded-xl py-3.5 px-2.5 text-center flex flex-col items-center gap-2">
                <Shield className="w-[22px] h-[22px] text-[#1D4ED8]" />
                <span className="text-[12px] font-semibold text-[#0F172A] leading-[1.25]">
                  Data Encryption
                </span>
              </div>
              <div className="bg-slate-50/95 border border-[#E2E8F0] rounded-xl py-3.5 px-2.5 text-center flex flex-col items-center gap-2">
                <svg width="22" height="22" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.5z" />
                  <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.6c-.9.6-2.1 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H3v2.7A10 10 0 0 0 12 22z" />
                  <path fill="#FBBC05" d="M6.3 13.8a6 6 0 0 1 0-3.6V7.5H3a10 10 0 0 0 0 9l3.3-2.7z" />
                  <path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A10 10 0 0 0 3 7.5l3.3 2.7C7.1 7.8 9.4 6 12 6z" />
                </svg>
                <span className="text-[12px] font-semibold text-[#0F172A] leading-[1.25]">
                  Google Reviews Sync
                </span>
              </div>
              <div className="bg-slate-50/95 border border-[#E2E8F0] rounded-xl py-3.5 px-2.5 text-center flex flex-col items-center gap-2">
                <Clock className="w-[22px] h-[22px] text-[#059669]" />
                <span className="text-[12px] font-semibold text-[#0F172A] leading-[1.25]">
                  99.9% Uptime
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
