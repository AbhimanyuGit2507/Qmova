import React from 'react';
import { motion } from 'framer-motion';
import { BellRing, CreditCard, Globe2, Lock, Smartphone, Zap } from 'lucide-react';
import { LANDING_EASE } from '@/config/qmova-landing-assets';

const SPECS = [
  {
    icon: Zap,
    metric: '< 1s',
    label: 'Live WebSocket sync across desk, mobile & TV',
  },
  {
    icon: Smartphone,
    metric: '0 apps',
    label: 'Browser + WhatsApp check-in & PWA alerts',
  },
  {
    icon: CreditCard,
    metric: '0% fee',
    label: 'Direct Stripe & Paystack booking deposits',
  },
  {
    icon: Lock,
    metric: 'RLS + AES',
    label: 'Tenant isolation, encryption & SSO ready',
  },
  {
    icon: BellRing,
    metric: 'Neural TTS',
    label: 'Bilingual AI voice lobby announcements',
  },
  {
    icon: Globe2,
    metric: 'Global',
    label: 'Custom DKIM domains & local currencies',
  },
];

export default function TrustStrip() {
  return (
    <section
      aria-label="Platform capabilities"
      className="bg-white border-b border-slate-900/[0.06] py-8"
    >
      <div className="qm-container">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, ease: LANDING_EASE }}
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-6"
        >
          {SPECS.map((spec) => {
            const Icon = spec.icon;
            return (
              <div key={spec.metric} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                  <span
                    className="qm-mono text-[15px] font-bold tracking-[-0.02em] text-[#090D16]"
                  >
                    {spec.metric}
                  </span>
                </div>
                <p className="text-[12.5px] leading-[1.42] text-[#64748B]">{spec.label}</p>
              </div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
