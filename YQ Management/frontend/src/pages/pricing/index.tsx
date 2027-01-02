import React from 'react';
import Link from 'next/link';
import type { GetStaticProps } from 'next';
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
    answer: 'Yes. You can move to a bigger plan at any time. A move to a smaller plan starts when the period you paid for ends.',
  },
  {
    question: 'Is annual billing cheaper?',
    answer: 'Yes. Annual billing costs about ten months of the monthly price. Switch the toggle above to compare.',
  },
  {
    question: 'What happens if I reach my daily visit limit?',
    answer:
      'We warn you as you get close. At the limit, no more visits can be added for that day until you upgrade.',
  },
];

export default function PricingPage({ initialPlans }: { initialPlans: BackendPublicPlan[] }) {
  return (
    <SiteShell
      title="Queue and appointment software pricing | Qmova"
      description="Monthly plans for queues, walk-ins and online booking, with no commission on bookings. Try it free for 14 days, up to 50 visits a day. No card needed."
      keywords={['queue management pricing', 'appointment booking software price', 'virtual queue cost']}
      breadcrumbs={[
        { name: 'Home', url: '/' },
        { name: 'Pricing', url: '/pricing' },
      ]}
      faq={pricingFaqs}
      offers={initialPlans}
    >
      <PricingSection initialPlans={initialPlans} asPage />

      <section className="qi-ground-moon pb-24 pt-6" aria-labelledby="pricing-faq">
        <div className="qm-container max-w-[760px]">
          <h2
            id="pricing-faq"
            className="title-face text-2xl sm:text-[29px] text-[var(--ink)] mb-7 text-center"
          >
            Pricing questions
          </h2>
          <div className="flex flex-col gap-3">
            {pricingFaqs.map((faq) => (
              <details key={faq.question} className="qi-card group p-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="cursor-pointer list-none flex items-center justify-between gap-4 text-[15px] font-bold text-[var(--ink)]">
                  {faq.question}
                  <span aria-hidden className="text-[#14245C] transition-transform group-open:rotate-45 text-xl leading-none">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-[14.5px] leading-[1.65] text-[var(--ink-soft)]">{faq.answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-center text-[14.5px] text-[var(--ink-soft)]">
            Running a hospital, campus or national chain?{' '}
            <Link href="/contact" className="font-semibold text-[#14245C] hover:underline">
              Talk to sales
            </Link>
          </p>
        </div>
      </section>
    </SiteShell>
  );
}

export const getStaticProps: GetStaticProps = async () => ({
  props: { initialPlans: await loadPublicPlansForPage() },
  revalidate: 300,
});
