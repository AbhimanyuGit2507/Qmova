import React from 'react';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import SiteShell from '@/components/landing/SiteShell';
import PricingSection from '@/components/landing/PricingSection';
import { BackendPublicPlan, loadPublicPlansForPage } from '@/config/qmova-pricing';

const pricingFaqs = [
  {
    question: 'How does the 14-day free trial work?',
    answer:
      'Every new workspace starts on a 14-day trial with Growth features: one location, WhatsApp and voice announcements, and up to 50 visits a day. No card is needed.',
  },
  {
    question: 'Are there setup fees or hardware costs?',
    answer:
      'No. Customers use their own phones through QR codes and WhatsApp, your team uses any tablet or laptop, and the waiting room screen is any smart TV browser.',
  },
  {
    question: 'Can I change my plan later?',
    answer: 'Yes. Upgrade or downgrade any time from Settings, Billing. Changes take effect straight away.',
  },
  {
    question: 'Is annual billing cheaper?',
    answer: 'Yes. Annual billing costs about ten months of the monthly price. Switch the toggle above to compare.',
  },
  {
    question: 'What happens if I reach my daily visit limit?',
    answer:
      'The dashboard warns you as you get close. If you regularly need more, move to the next plan in one click.',
  },
];

export default function PricingPage({ initialPlans }: { initialPlans: BackendPublicPlan[] }) {
  return (
    <SiteShell
      title="Qmova Pricing | Queue Management & Appointment Booking Plans"
      description="Simple plans for queues, walk-ins and online booking. Start with a 14-day free trial, no card needed."
      keywords={['queue management pricing', 'appointment booking software price', 'virtual queue cost']}
      breadcrumbs={[
        { name: 'Home', url: '/' },
        { name: 'Pricing', url: '/pricing' },
      ]}
      faq={pricingFaqs}
    >
      <div className="pt-6">
        <PricingSection initialPlans={initialPlans} asPage />
      </div>

      <section className="pb-24" aria-labelledby="pricing-faq">
        <div className="qm-container max-w-[760px]">
          <h2
            id="pricing-faq"
            className="text-[28px] font-extrabold tracking-[-0.03em] text-[#0B1221] mb-6 text-center"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Pricing questions
          </h2>
          <div className="flex flex-col gap-3">
            {pricingFaqs.map((faq) => (
              <details key={faq.question} className="qm-glass-card group p-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="cursor-pointer list-none flex items-center justify-between gap-4 text-[15px] font-bold text-[#0B1221]">
                  {faq.question}
                  <span aria-hidden className="text-[#64748B] transition-transform group-open:rotate-45 text-xl leading-none">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-[14px] leading-[1.6] text-[#475569]">{faq.answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-center text-[14px] text-[#475569]">
            Running a hospital, campus or national chain?{' '}
            <Link href="/contact" className="font-semibold text-[#1D4ED8] hover:underline">
              Talk to sales
            </Link>
          </p>
        </div>
      </section>
    </SiteShell>
  );
}

export const getServerSideProps: GetServerSideProps = async () => ({
  props: { initialPlans: await loadPublicPlansForPage() },
});
