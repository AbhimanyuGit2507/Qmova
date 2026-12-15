import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { LANDING_EASE } from '@/config/qmova-landing-assets';

export const LANDING_FAQS = [
  {
    question: 'Do my customers or patients need to download an app?',
    answer:
      'Never. Whether they book ahead online or scan your walk-in QR poster at reception, everything opens instantly in their phone browser or WhatsApp in under 15 seconds.',
  },
  {
    question: 'Do I need to buy iPads, kiosks, or special hardware?',
    answer:
      'No. Qmova runs on any phone, laptop, or tablet your staff already owns. Walk-in customers use their own phone camera, and receptionists can manually add elderly or phone-less visitors in 2 taps.',
  },
  {
    question: 'What happens after my 14-day free Growth trial ends?',
    answer:
      'Zero surprise charges — we never ask for a credit card upfront. On Day 14 you can pick the plan that matches your location volume or pause anytime with zero lock-in.',
  },
  {
    question: 'How is Qmova different from basic calendar links?',
    answer:
      'Basic calendar tools are built for 1-on-1 video calls. Qmova unites custom white-label booking flows, instant on-site QR walk-ins, WhatsApp AI customer care, and live reception dashboards in one platform.',
  },
  {
    question: 'Can Qmova handle heavy traffic surges like hospitals or school open days?',
    answer:
      'Yes. Qmova is security-hardened and battle-tested under intense full-day real-world event traffic so links and QR check-ins stay fast even when hundreds of visitors book simultaneously.',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Pick a template or ask Copilot',
    body: 'Select your industry or describe your workflow in one sentence.',
  },
  {
    num: '02',
    title: 'Print QR poster & share link',
    body: 'Add your white-label link to WhatsApp, Google, or Instagram.',
  },
  {
    num: '03',
    title: 'Manage visits from one screen',
    body: 'Watch pre-booked appointments and walk-ins flow together live.',
  },
];

export default function StepsAndFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      className="py-[64px] md:py-[88px] border-t border-slate-300/55 relative"
      style={{ background: 'linear-gradient(180deg, #F7F9FD 0%, #EFF3FA 100%)' }}
    >
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, amount: 0.16 }}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
          className="grid grid-cols-1 lg:grid-cols-[1fr_1.05fr] gap-11 items-start max-w-[1120px] mx-auto"
        >
          {/* Left: 3-Step Horizontal Flow */}
          <div>
            <span className="inline-block text-[11.5px] font-bold tracking-[0.08em] uppercase text-[#1D4ED8] mb-2.5">
              Zero Setup Friction
            </span>
            <h2
              className="font-extrabold text-[clamp(24px,2.8vw,32px)] leading-[1.18] tracking-[-0.03em] text-[#0B1221] mb-7"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              From signup to your first real customer booking in 5 minutes.
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {STEPS.map((step) => (
                <div
                  key={step.num}
                  className="py-[18px] px-3.5 rounded-[14px] bg-white/80 border border-slate-300/80 text-center"
                >
                  <div className="inline-grid place-items-center w-10 h-10 rounded-[11px] bg-[#EFF6FF] border border-[#DBEAFE] text-[#1D4ED8] qm-mono font-bold text-[15px] mb-3">
                    {step.num}
                  </div>
                  <strong className="block text-[13.5px] text-[#0B1221] mb-1">
                    {step.title}
                  </strong>
                  <p className="text-[12px] text-[#64748B] leading-[1.45]">{step.body}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Interactive Accordion FAQs */}
          <div className="flex flex-col gap-2.5">
            {LANDING_FAQS.map((faq, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div
                  key={faq.question}
                  className={`rounded-[13px] border backdrop-blur-md overflow-hidden transition-colors ${
                    isOpen
                      ? 'bg-white border-blue-600/35'
                      : 'bg-white/85 border-slate-300/80'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full py-4 px-[18px] bg-transparent border-0 flex items-center justify-between gap-3.5 text-left text-[14.5px] font-semibold text-[#0B1221] cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-[18px] h-[18px] shrink-0 transition-transform duration-300 ${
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
                        transition={{ duration: 0.28, ease: LANDING_EASE }}
                        className="overflow-hidden"
                      >
                        <p className="px-[18px] pb-4 text-[13.8px] text-[#475569] leading-[1.6]">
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
