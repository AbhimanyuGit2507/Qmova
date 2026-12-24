import React from 'react';
import Link from 'next/link';
import { Eye, Heart, Zap } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';

export default function AboutPage() {
  return (
    <SiteShell
      title="About Qmova | Queue and appointment software"
      description="Why we build Qmova: so the people in a waiting room know where they stand, and the people running it can see what is next."
      clearNav
    >
      {/* Night Hero */}
      <section className="qi-ground-night qi-grain relative pt-36 pb-20 px-6 border-b border-white/10">
        <div className="qm-container max-w-4xl text-center relative z-10">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--marigold-400)] mb-4">
            Our mission
          </p>
          <h1
            className="text-5xl sm:text-6xl lg:text-[68px] leading-[1.04] tracking-[-0.02em] text-white"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            Waiting should come with an answer.
          </h1>
          <p className="mt-6 text-[17px] leading-[1.65] text-white/75 max-w-2xl mx-auto">
            People&apos;s time is valuable. Sitting in an uncomfortable room with no idea when your turn is coming shouldn&apos;t still be the default in healthcare, hospitality, banking, or retail.
          </p>
        </div>
      </section>

      {/* Story Section */}
      <section className="qi-ground-moon py-16 sm:py-20 px-4 sm:px-6">
        <div className="qm-container max-w-4xl">
          <div className="rounded-3xl border border-[var(--moon-200)] bg-white p-8 sm:p-12 lg:p-16 shadow-[0_14px_40px_-28px_rgba(6,20,29,0.12)] qi-legal-prose max-w-none">
            <h2 style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>Our story</h2>
            <p>
              In many clinics, salons, banks and service centres the waiting room works the way it always has. You walk in, take a paper slip or write your name on a clipboard, and sit.
            </p>
            <p>
              You don&apos;t know how many people are ahead of you. You don&apos;t know if the next arrival goes before you. You can&apos;t step out for fresh air without fearing you&apos;ll miss your name being called.
            </p>
            <p>
              Qmova gives everyone in the room the same picture. The person waiting sees their place on their phone. The front desk sees bookings and walk-ins in one list. The doctor, stylist or teller sees who is next. It runs in the browser on the phones, tablets, laptops and TVs you already have.
            </p>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="qi-ground-paper py-16 sm:py-24 px-6 border-t border-[var(--moon-200)]">
        <div className="qm-container max-w-6xl">
          <h2
            className="text-3xl sm:text-4xl text-center text-[var(--ink)] mb-14"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            What guides us
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: Eye,
                title: 'Transparency first',
                body: 'Everyone deserves to know where they stand, what happens next, and roughly how long they will wait.',
              },
              {
                icon: Heart,
                title: 'Calm reliability',
                body: 'Waiting is stressful. We design every screen to feel reassuring, legible, accessible, and fast on real devices.',
              },
              {
                icon: Zap,
                title: 'No unnecessary hardware',
                body: 'Software should fit your floor and the screens you already have.',
              },
            ].map(({ icon: Icon, title, body }) => (
              <div key={title} className="qi-card p-7">
                <div className="w-12 h-12 rounded-2xl bg-[#FFF8E8] border border-[#F5A623]/30 text-[#9A6000] flex items-center justify-center mb-5">
                  <Icon className="size-5" aria-hidden />
                </div>
                <h3 className="text-[18px] font-bold text-[var(--ink)] mb-2">{title}</h3>
                <p className="text-[15px] leading-[1.6] text-[var(--ink-soft)]">{body}</p>
              </div>
            ))}
          </div>

          <div className="mt-14 text-center flex flex-wrap justify-center gap-3">
            <Link href="/register" className="qm-btn qm-btn-primary">
              Start free trial
            </Link>
            <Link href="/book-demo" className="qm-btn qm-btn-glass">
              Book a demo
            </Link>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
