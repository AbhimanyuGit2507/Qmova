import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, LayoutDashboard, QrCode, Sparkles } from 'lucide-react';
import { LANDING_EASE } from '@/config/qmova-landing-assets';

export const LANDING_FAQS = [
  {
    question: 'Do my customers or patients need to download an app?',
    answer:
      'Never. Whether they book ahead online or scan your walk-in QR poster at reception, everything opens instantly in their phone browser or WhatsApp in under 15 seconds. Guests can also opt in to lightweight PWA lock-screen alerts.',
  },
  {
    question: 'Do I need to buy iPads, kiosks, or special hardware?',
    answer:
      'No. Qmova runs on any phone, laptop, tablet, or smart TV browser your team already owns. Walk-in customers scan with their own camera, and receptionists can add phone-less visitors in two taps.',
  },
  {
    question: 'Can Qmova handle multi-stage workflows and deposits?',
    answer:
      'Yes. Wire multi-step service journeys (such as Triage → Doctor → Lab → Pharmacy) with SLA timers, and collect upfront deposits or counter payments via Stripe and Paystack.',
  },
  {
    question: 'How is Qmova different from basic calendar links?',
    answer:
      'Basic calendar links are built for 1-on-1 video calls. Qmova unites custom white-label booking flows, geofenced QR walk-ins, multi-stage journeys, Gemini AI Copilot, bilingual neural TV voice callouts, and WhatsApp care in one OS.',
  },
  {
    question: 'What happens after my 14-day free Growth trial ends?',
    answer:
      'Zero surprise charges — we never ask for a credit card upfront. On Day 14 you can pick the plan that matches your volume or pause anytime with zero lock-in.',
  },
  {
    question: 'How do custom domains, white-labeling, and security work?',
    answer:
      'Every workspace is isolated with Postgres row-level security and field-level encryption. On eligible plans you get your own custom host domain, DKIM/SPF branded emails, SSO, scoped API keys, and event webhooks.',
  },
];

const STEPS = [
  {
    num: '01',
    icon: Sparkles,
    title: 'Describe your workflow',
    body: 'Pick an industry blueprint or let AI Copilot draft your flows, forms, and WhatsApp bot in seconds.',
  },
  {
    num: '02',
    icon: QrCode,
    title: 'Share link & print QR',
    body: 'Place your door QR poster at reception and drop your white-label link on Google, WhatsApp, or Instagram.',
  },
  {
    num: '03',
    icon: LayoutDashboard,
    title: 'Run every desk from one screen',
    body: 'Watch online bookings, geofenced walk-ins, stage handoffs, and TV callouts sync live.',
  },
];

export default function StepsAndFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="py-[72px] md:py-[96px] bg-white border-b border-slate-900/[0.06]">
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.14 }}
          transition={{ duration: 0.5, ease: LANDING_EASE }}
          className="grid grid-cols-1 lg:grid-cols-[0.95fr_1.05fr] gap-12 items-start max-w-[1160px] mx-auto"
        >
          {/* Left: Connected 3-step launch rail */}
          <div>
            <span className="qm-eyebrow mb-4">Zero Setup Friction</span>
            <h2
              className="font-bold text-[clamp(28px,3.2vw,40px)] leading-[1.1] tracking-[-0.035em] text-[#090D16] mb-8"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              From signup to your first live booking in{' '}
              <em className="serif-accent text-[1.08em] font-normal">5 minutes</em>.
            </h2>

            <div className="flex flex-col gap-3">
              {STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="rounded-2xl bg-[#F8FAFC] border border-slate-900/[0.07] p-4 sm:p-5 flex items-start gap-4"
                  >
                    <div className="w-11 h-11 rounded-xl bg-white border border-slate-900/[0.08] shadow-xs text-[#1D4ED8] grid place-items-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="qm-mono text-[11px] font-bold text-[#1D4ED8]">
                          STEP {step.num}
                        </span>
                      </div>
                      <h3
                        className="text-[15.5px] font-bold text-[#090D16] mb-1"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {step.title}
                      </h3>
                      <p className="text-[13.5px] text-[#475569] leading-[1.52]">{step.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Accessible FAQ Accordion */}
          <div className="flex flex-col gap-2.5 lg:pt-10">
            {LANDING_FAQS.map((faq, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div
                  key={faq.question}
                  className={`rounded-2xl border overflow-hidden transition-colors ${
                    isOpen
                      ? 'bg-white border-blue-600/30 shadow-[0_12px_28px_-16px_rgba(29,78,216,0.16)]'
                      : 'bg-[#F8FAFC]/80 border-slate-900/[0.08] hover:border-slate-900/15'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full py-4 px-5 bg-transparent border-0 flex items-center justify-between gap-4 text-left text-[14.5px] font-semibold text-[#090D16] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] focus-visible:outline-offset-[-2px]"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#1D4ED8]' : 'text-[#64748B]'
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.24, ease: LANDING_EASE }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 text-[13.8px] text-[#475569] leading-[1.6]">
                          {faq.answer}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
