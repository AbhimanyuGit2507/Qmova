import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CreditCard,
  GitBranch,
  Globe,
  KeyRound,
  Lock,
  MapPin,
  MessageSquare,
  QrCode,
  ShieldCheck,
  Sparkles,
  Star,
  Volume2,
  Webhook,
} from 'lucide-react';
import { LANDING_EASE, LANDING_SPRING } from '@/config/qmova-landing-assets';

type CopilotScope = 'onboarding' | 'operations' | 'analytics' | 'journey';
type TvThemeKey = 'obsidian' | 'midnight' | 'daylight';

const COPILOT_SCOPES: Record<
  CopilotScope,
  {
    label: string;
    prompt: string;
    badge: string;
    headline: string;
    detail: string;
    chips: string[];
  }
> = {
  onboarding: {
    label: 'Onboarding',
    prompt: '"Dental clinic with 3 doctors, emergency walk-in QR & patient intake"',
    badge: 'Workspace draft ready · 26s',
    headline: 'Generated 3 practitioner flows + emergency lane',
    detail: 'Intake questions, opening hours, QR standee, and WhatsApp confirmations pre-configured.',
    chips: ['3 Doctors', 'Intake Form', 'QR Standee', 'WhatsApp Bot'],
  },
  operations: {
    label: 'Operations',
    prompt: '"Move Dr. Patel’s afternoon checkups to Room 4 and pause walk-ins after 4pm"',
    badge: 'Staged change · Approve once',
    headline: 'Resource routing & schedule cutoff staged safely',
    detail: 'Reviews conflicts before applying updates to live queues, staff desks, and WhatsApp templates.',
    chips: ['Room 4 Swap', 'Cutoff 16:00', 'Draft Approval'],
  },
  analytics: {
    label: 'Analytics',
    prompt: '"Why did average wait time spike yesterday between 10am and 12pm?"',
    badge: 'Latency + Review scan',
    headline: 'Lab handoff averaged 19m (2.4× normal SLA)',
    detail: 'Semantic search across feedback flagged 7 mentions of "blood test delay" after 10:15 AM.',
    chips: ['Stage Latency', 'KPI Digest', 'Semantic Search'],
  },
  journey: {
    label: 'Journey',
    prompt: '"Insert a Triage step before General Consult with a 10-minute SLA alert"',
    badge: 'Flow blueprint updated',
    headline: 'Triage → Doctor → Lab → Pharmacy wired live',
    detail: 'Automatic handoff rules route tickets smoothly and notify reception if any stage exceeds SLA.',
    chips: ['4 Stages', '10m SLA', 'Auto Handoff'],
  },
};

const JOURNEY_STAGES = [
  { step: '01', name: 'QR Check-In', sla: '15s', active: false },
  { step: '02', name: 'Triage', sla: '5m SLA', active: true },
  { step: '03', name: 'Consultation', sla: '12m avg', active: false },
  { step: '04', name: 'Lab & Checkout', sla: '8m avg', active: false },
];

const TV_THEMES: Record<
  TvThemeKey,
  { label: string; bg: string; card: string; ink: string; muted: string; accent: string; border: string }
> = {
  obsidian: {
    label: 'Obsidian',
    bg: 'bg-[#090D16]',
    card: 'bg-white/[0.06]',
    ink: 'text-white',
    muted: 'text-slate-400',
    accent: 'text-[#60A5FA]',
    border: 'border-white/10',
  },
  midnight: {
    label: 'Midnight',
    bg: 'bg-[#0B1936]',
    card: 'bg-white/[0.08]',
    ink: 'text-white',
    muted: 'text-blue-200/75',
    accent: 'text-[#93C5FD]',
    border: 'border-blue-300/15',
  },
  daylight: {
    label: 'Daylight',
    bg: 'bg-[#F8FAFC]',
    card: 'bg-white',
    ink: 'text-[#090D16]',
    muted: 'text-[#64748B]',
    accent: 'text-[#1D4ED8]',
    border: 'border-slate-200',
  },
};

export default function TechBento() {
  const [scope, setScope] = useState<CopilotScope>('onboarding');
  const [tvTheme, setTvTheme] = useState<TvThemeKey>('obsidian');
  const activeScope = COPILOT_SCOPES[scope];
  const tv = TV_THEMES[tvTheme];

  return (
    <section
      id="how-it-works"
      className="qm-tech-bg py-[72px] md:py-[96px] border-b border-slate-900/[0.06] scroll-mt-16"
    >
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: LANDING_EASE }}
          className="max-w-[740px] mx-auto mb-12 text-center"
        >
          <span className="qm-eyebrow mb-4">Platform Architecture</span>
          <h2
            className="font-bold text-[clamp(30px,3.8vw,46px)] leading-[1.08] tracking-[-0.036em] text-[#090D16] mb-4"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Deep operational power.{' '}
            <em className="serif-accent text-[1.08em] font-normal">Effortless on every screen</em>.
          </h2>
          <p className="text-[16px] md:text-[17px] text-[#475569] leading-[1.6]">
            Engineered like modern enterprise infrastructure, yet simple enough for frontline staff
            to run in under five minutes.
          </p>
        </motion.div>

        <div className="grid grid-cols-12 gap-5 max-w-[1160px] mx-auto">
          {/* 1. FULL WIDTH: GEMINI 4-SCOPE AI COPILOT */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.5, ease: LANDING_EASE }}
            className="col-span-12 rounded-[24px] p-6 sm:p-8 relative overflow-hidden border border-indigo-200/80 shadow-[0_24px_60px_-28px_rgba(67,56,202,0.22),inset_0_1px_0_#FFFFFF]"
            style={{
              background:
                'linear-gradient(135deg, rgba(238,242,255,0.85) 0%, rgba(255,255,255,0.96) 52%, rgba(239,246,255,0.9) 100%)',
            }}
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6">
              <div className="max-w-[560px]">
                <div className="inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#4338CA] qm-mono mb-2.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Qmova AI Copilot &bull; 4 Live Scopes</span>
                </div>
                <h3
                  className="text-[22px] sm:text-[26px] font-bold tracking-[-0.03em] text-[#090D16] mb-2"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Run setup, routing, journeys, and analytics in plain English.
                </h3>
                <p className="text-[14.5px] text-[#475569] leading-[1.55]">
                  Powered by Gemini with safe draft-and-approve guardrails so AI never mutates live
                  operations without your confirmation.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Copilot scopes">
                {(Object.keys(COPILOT_SCOPES) as CopilotScope[]).map((key) => {
                  const active = scope === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setScope(key)}
                      className={`relative px-3.5 py-2 rounded-full text-[12.5px] font-semibold cursor-pointer border transition-colors ${
                        active
                          ? 'text-white border-[#4338CA]'
                          : 'text-[#334155] bg-white/80 border-indigo-200/90 hover:border-[#4338CA]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="copilot-scope-pill"
                          transition={LANDING_SPRING}
                          className="absolute inset-0 rounded-full bg-[#4338CA] shadow-[0_6px_16px_-6px_rgba(67,56,202,0.55)]"
                        />
                      )}
                      <span className="relative z-10">{COPILOT_SCOPES[key].label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1.2fr] gap-4 items-stretch">
              <div className="rounded-2xl bg-white border border-indigo-200/80 p-4 sm:p-5 shadow-[0_4px_18px_-8px_rgba(67,56,202,0.14)] flex flex-col justify-between">
                <span className="qm-mono text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#64748B] mb-2">
                  Manager Prompt
                </span>
                <AnimatePresence mode="wait">
                  <motion.p
                    key={`p-${scope}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className="text-[14.5px] font-medium text-[#090D16] leading-[1.5]"
                  >
                    {activeScope.prompt}
                  </motion.p>
                </AnimatePresence>
              </div>

              <div className="hidden lg:flex items-center justify-center text-[#4338CA]" aria-hidden="true">
                <span className="w-9 h-9 rounded-full bg-white border border-indigo-200 grid place-items-center shadow-sm">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>

              <div className="rounded-2xl bg-white border border-emerald-300/60 p-4 sm:p-5 shadow-[0_8px_24px_-12px_rgba(16,185,129,0.2)] flex flex-col justify-between gap-2.5">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`r-${scope}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-2"
                  >
                    <span className="inline-flex items-center gap-1.5 qm-mono text-[10.5px] font-semibold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                      {activeScope.badge}
                    </span>
                    <div className="text-[15px] font-bold text-[#090D16] leading-snug">
                      {activeScope.headline}
                    </div>
                    <p className="text-[13px] text-[#475569] leading-[1.5]">{activeScope.detail}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {activeScope.chips.map((c) => (
                        <span
                          key={c}
                          className="qm-mono text-[10.5px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-[#334155] border border-slate-200/80"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>

          {/* 2. MULTI-STAGE SERVICE JOURNEYS (7 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.14 }}
            transition={{ duration: 0.5, ease: LANDING_EASE }}
            className="qm-hairline-card col-span-12 lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-6"
          >
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#1D4ED8] qm-mono mb-2">
                <GitBranch className="w-3.5 h-3.5" />
                <span>Service Flow Orchestrator</span>
              </div>
              <h3
                className="text-[20px] font-bold tracking-[-0.025em] text-[#090D16] mb-1.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Multi-stage customer journeys with SLA timers
              </h3>
              <p className="text-[14px] text-[#475569] leading-[1.55]">
                Move visits smoothly across intake, specialists, labs, bays, or checkout counters —
                with automatic handoffs and bottleneck alerts at every step.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {JOURNEY_STAGES.map((st, idx) => (
                <div
                  key={st.step}
                  className={`relative rounded-xl p-3 border text-left transition-all ${
                    st.active
                      ? 'bg-[#EFF6FF] border-[#93C5FD] shadow-[0_6px_18px_-10px_rgba(29,78,216,0.35)]'
                      : 'bg-[#F8FAFC] border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="qm-mono text-[10px] font-bold text-[#64748B]">{st.step}</span>
                    {idx < JOURNEY_STAGES.length - 1 && (
                      <ArrowRight className="hidden sm:block w-3 h-3 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                  <div className="text-[13px] font-bold text-[#090D16] leading-tight">{st.name}</div>
                  <span
                    className={`mt-1.5 inline-block qm-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded ${
                      st.active ? 'bg-[#1D4ED8] text-white' : 'bg-white text-[#475569] border border-slate-200'
                    }`}
                  >
                    {st.sla}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* 3. BILINGUAL NEURAL AI VOICE TV (5 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.14 }}
            transition={{ duration: 0.5, delay: 0.05, ease: LANDING_EASE }}
            className="qm-hairline-card col-span-12 lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#1D4ED8] qm-mono">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Neural Lobby TV</span>
                </div>
                <div className="inline-flex gap-1 p-0.5 rounded-full bg-slate-100 border border-slate-200/80" role="group" aria-label="TV display theme">
                  {(Object.keys(TV_THEMES) as TvThemeKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTvTheme(key)}
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer border-0 transition-colors ${
                        tvTheme === key ? 'bg-white text-[#090D16] shadow-xs' : 'bg-transparent text-[#64748B]'
                      }`}
                    >
                      {TV_THEMES[key].label}
                    </button>
                  ))}
                </div>
              </div>
              <h3
                className="text-[20px] font-bold tracking-[-0.025em] text-[#090D16] mb-1.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Bilingual AI voice callouts on any smart TV
              </h3>
              <p className="text-[14px] text-[#475569] leading-[1.55]">
                3 display themes, 4 chime styles, emotion-tuned neural voices, and multi-zone
                speaker routing straight from a browser.
              </p>
            </div>

            <div className={`rounded-2xl p-4 border transition-colors duration-300 ${tv.bg} ${tv.border}`}>
              <div className="flex items-center justify-between mb-3">
                <span className={`qm-mono text-[10px] font-semibold uppercase tracking-[0.08em] ${tv.muted}`}>
                  Now Calling
                </span>
                <div className="flex items-center gap-[3px] h-4" aria-hidden="true">
                  {[0, 0.15, 0.3, 0.1, 0.25].map((delay, i) => (
                    <span
                      key={i}
                      className="qm-wave-bar w-[3px] h-full rounded-full bg-[#3B82F6]"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </div>
              </div>
              <div className={`rounded-xl p-3.5 border ${tv.card} ${tv.border} flex items-baseline justify-between gap-3`}>
                <span className={`qm-mono text-[30px] font-bold tracking-[-0.04em] ${tv.accent}`}>
                  A-104
                </span>
                <span className={`text-right text-[13px] font-semibold ${tv.ink}`}>
                  Room 3
                  <span className={`block text-[11px] font-normal ${tv.muted}`}>Dr. Priya Nair</span>
                </span>
              </div>
            </div>
          </motion.div>

          {/* 4. GEOFENCED QR + WHATSAPP INBOX (4 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.14 }}
            transition={{ duration: 0.5, ease: LANDING_EASE }}
            className="qm-hairline-card col-span-12 md:col-span-6 lg:col-span-4 p-6 flex flex-col justify-between gap-5"
          >
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#047857] qm-mono mb-2">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>QR + WhatsApp Inbox</span>
              </div>
              <h3
                className="text-[18px] font-bold tracking-[-0.02em] text-[#090D16] mb-1.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Geofenced check-in &amp; live two-way chat
              </h3>
              <p className="text-[13.5px] text-[#475569] leading-[1.55]">
                Auto-select the nearest branch, block remote fake check-ins by radius, and reply to
                guests inside one WhatsApp inbox.
              </p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3 space-y-2 text-[12px]">
              <div className="flex items-center justify-between text-[#047857] font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" /> 42m from branch
                </span>
                <span className="inline-flex items-center gap-1 qm-mono text-[10.5px] bg-[#ECFDF5] px-1.5 py-0.5 rounded border border-[#A7F3D0]">
                  <QrCode className="w-3 h-3" /> Verified
                </span>
              </div>
              <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 text-[#334155]">
                “You’re 2nd in line &mdash; about 6 mins left. Reply here anytime.”
              </div>
            </div>
          </motion.div>

          {/* 5. DEPOSITS & PAYMENTS (4 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.14 }}
            transition={{ duration: 0.5, delay: 0.05, ease: LANDING_EASE }}
            className="qm-hairline-card col-span-12 md:col-span-6 lg:col-span-4 p-6 flex flex-col justify-between gap-5"
          >
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#1D4ED8] qm-mono mb-2">
                <CreditCard className="w-3.5 h-3.5" />
                <span>Payments &amp; Deposits</span>
              </div>
              <h3
                className="text-[18px] font-bold tracking-[-0.02em] text-[#090D16] mb-1.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Stripe &amp; Paystack built into every flow
              </h3>
              <p className="text-[13.5px] text-[#475569] leading-[1.55]">
                Eliminate no-shows by collecting booking deposits, consultation fees, or counter
                checkouts directly into your merchant account.
              </p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3 flex items-center justify-between gap-3">
              <div>
                <span className="block text-[11px] text-[#64748B]">Booking Deposit</span>
                <strong className="qm-mono text-[16px] font-bold text-[#090D16]">Paid · $25.00</strong>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-bold text-[#4338CA]">
                  Stripe
                </span>
                <span className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-bold text-[#0284C7]">
                  Paystack
                </span>
              </div>
            </div>
          </motion.div>

          {/* 6. SMART REVIEW AUDITING (4 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.14 }}
            transition={{ duration: 0.5, delay: 0.1, ease: LANDING_EASE }}
            className="qm-hairline-card col-span-12 lg:col-span-4 p-6 flex flex-col justify-between gap-5"
          >
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#B45309] qm-mono mb-2">
                <Star className="w-3.5 h-3.5" />
                <span>Smart Review Routing</span>
              </div>
              <h3
                className="text-[18px] font-bold tracking-[-0.02em] text-[#090D16] mb-1.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Protect ratings before they go public
              </h3>
              <p className="text-[13.5px] text-[#475569] leading-[1.55]">
                Auto-route fast, happy visits straight to your Google Business Profile — and catch
                long-wait issues in a private feedback form first.
              </p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3 space-y-2 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="text-[#090D16] font-semibold">4–5★ &amp; short wait</span>
                <span className="qm-mono text-[10.5px] font-semibold text-[#1D4ED8]">&rarr; Google</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/70">
                <span className="text-[#64748B] font-medium">1–3★ or delayed</span>
                <span className="qm-mono text-[10.5px] font-semibold text-[#B45309]">&rarr; Private inbox</span>
              </div>
            </div>
          </motion.div>

          {/* 7. ENTERPRISE SECURITY & WHITE-LABEL BAR (12 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.5, ease: LANDING_EASE }}
            className="col-span-12 rounded-[20px] bg-[#090D16] text-white p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border border-slate-800"
          >
            <div className="max-w-[440px]">
              <div className="inline-flex items-center gap-2 qm-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#93C5FD] mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Enterprise-Ready Foundation</span>
              </div>
              <h3
                className="text-[19px] font-bold tracking-[-0.02em] mb-1"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Invisible infrastructure built for scale &amp; compliance.
              </h3>
              <p className="text-[13.5px] text-slate-400 leading-[1.5]">
                Every workspace runs completely under your own brand, domain, and security controls.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 max-w-[640px]">
              {[
                { icon: Lock, title: 'RLS + AES', sub: 'Tenant isolation' },
                { icon: Globe, title: 'DKIM / Host', sub: 'Custom domains' },
                { icon: KeyRound, title: 'SSO & OTP', sub: 'Role permissions' },
                { icon: Webhook, title: 'API & Hooks', sub: 'Scoped keys' },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl bg-white/[0.05] border border-white/10 px-3.5 py-3 flex flex-col gap-1"
                  >
                    <Icon className="w-4 h-4 text-[#60A5FA]" aria-hidden="true" />
                    <strong className="text-[13px] font-semibold text-white">{item.title}</strong>
                    <span className="text-[11px] text-slate-400">{item.sub}</span>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
