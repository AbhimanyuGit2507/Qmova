import React from 'react';
import Link from 'next/link';
import SiteShell from '@/components/landing/SiteShell';
import DemoStage from '@/components/landing/DemoStage';

const NOTES = [
  ['Only numbers on the wall', 'The TV here shows ticket numbers. In your own workspace you choose the number, initials or the full name.'],
  ['Your own steps', 'This sample has one room. A real visit can move through triage, the doctor, tests and the pharmacy, each with its own list.'],
  ['The spoken call', "Your browser's voice reads the number here. Spoken calls on the TV come with the Growth plan and above; the board itself is on every plan."],
];

export default function DemoPage() {
  return (
    <SiteShell
      title="Try Qmova | A live queue demo for clinics"
      description="Take a ticket on a phone, call it from the front desk and watch it appear on the waiting-room TV. No sign-up, and nothing you type leaves the page."
      keywords={['patient queue system demo', 'clinic queue management system', 'waiting room TV display']}
      breadcrumbs={[
        { name: 'Home', url: '/' },
        { name: 'Demo', url: '/demo' },
      ]}
      clearNav
    >
      <section className="qi-ground-night qi-grain relative pt-28 pb-16 sm:pt-32 sm:pb-20">
        <div className="qm-container relative z-10">
          <h1 className="qh-display qh-h2 max-w-[20ch] text-white">Run a waiting room for two minutes.</h1>
          <p className="mt-4 mb-8 max-w-[60ch] text-[17px] leading-[1.6] text-white/80">
            Take a ticket on the phone, call it from the front desk, and watch the TV. It is a sample practice with made-up patients, and nothing you type leaves this page.
          </p>
          <DemoStage />
        </div>
      </section>

      <section className="qi-ground-moon py-16 sm:py-20">
        <div className="qm-container">
          <h2 className="qh-display qh-h3">How this differs from the real thing</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {NOTES.map(([title, body]) => (
              <div key={title} className="border-t border-[var(--moon-200)] pt-5">
                <h3 className="text-[17px] font-bold text-[var(--ink)]">{title}</h3>
                <p className="mt-2 text-[15.5px] leading-[1.6] text-[var(--ink-soft)]">{body}</p>
              </div>
            ))}
          </div>
          <div className="mt-12 flex flex-wrap gap-3">
            <Link href="/register" className="qm-btn qm-btn-primary">
              Start free trial
            </Link>
            <Link href="/for/clinics" className="qm-btn qm-btn-glass">
              See Qmova for clinics
            </Link>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
