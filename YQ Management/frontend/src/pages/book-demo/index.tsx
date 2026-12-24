import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';
import { Field, Honeypot, SubmitRow, useEnquiry } from '@/components/landing/EnquiryFields';
import { QMOVALANDING_INDUSTRY_ASSETS } from '@/config/qmova-landing-assets';

const LOCATIONS = ['1', '2 to 3', '4 to 10', 'More than 10'];
const GOALS = [
  'A calmer waiting room',
  'Bookings and walk-ins in one list',
  'WhatsApp bookings and reminders',
  'Visits with several steps',
  'A waiting-room TV screen',
  'Something else',
];

const EMPTY = {
  name: '',
  email: '',
  companyName: '',
  phone: '',
  industry: QMOVALANDING_INDUSTRY_ASSETS[0].title,
  locations: LOCATIONS[0],
  goal: GOALS[0],
  notes: '',
  website: '',
};

const COVERS = [
  ['Your steps, set up', 'We start from the setup closest to your business and name the rooms, counters and services the way you do.'],
  ['The four screens', "The customer's phone, the front desk, a staff member's desk and the waiting-room TV, side by side."],
  ['What it connects to', 'Google Calendar, Stripe or Paystack, and your own WhatsApp number, and what is not covered.'],
  ['The price for your size', 'Which plan fits your branches and daily visits.'],
];

export default function BookDemoPage() {
  const [form, setForm] = useState(EMPTY);
  const { status, error, send, reset } = useEnquiry();
  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: e.target.value });

  return (
    <SiteShell
      title="Book a queue software demo for your business | Qmova"
      description="Ask for a walkthrough of Qmova set up for your clinic, hospital department, salon, restaurant, event, branch or shop, with your own steps and screens."
      clearNav
    >
      <section className="qi-ground-night qi-grain relative pt-36 pb-16 border-b border-white/10">
        <div className="qm-container relative z-10">
          <h1 className="qh-display qh-h2 max-w-[18ch] text-white">See it set up for your front desk.</h1>
          <p className="mt-5 text-[17px] leading-[1.6] text-white/80 max-w-[56ch]">
            Tell us how your day runs and we&apos;ll show you the same day in Qmova. In a hurry?{' '}
            <Link href="/demo" className="underline underline-offset-4 decoration-[var(--marigold-500)] text-white">
              Try the demo yourself
            </Link>{' '}
            now.
          </p>
        </div>
      </section>

      <section className="qi-ground-moon py-14 sm:py-20 flex-1">
        <div className="qm-container grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-7">
            <div className="qi-card p-6 sm:p-10">
              {status === 'sent' ? (
                <div className="py-8" role="status">
                  <CheckCircle2 className="w-10 h-10 text-emerald-700" aria-hidden="true" />
                  <h2 className="qh-display qh-h3 mt-5">We have your request.</h2>
                  <p className="mt-3 text-[16px] leading-[1.6] text-[var(--ink-soft)]">
                    Nothing is booked yet. We&apos;ll write to <strong className="text-[var(--ink)]">{form.email}</strong> to agree a
                    time.
                  </p>
                  <div className="mt-7 flex flex-wrap gap-3">
                    <Link href="/demo" className="qm-btn qm-btn-primary">
                      Try the demo
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setForm(EMPTY);
                        reset();
                      }}
                      className="qm-btn qm-btn-glass"
                    >
                      Send another request
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send({
                      ...form,
                      message: [
                        '[Demo request]',
                        `Business type: ${form.industry}`,
                        `Locations: ${form.locations}`,
                        `Wants: ${form.goal}`,
                        `Notes: ${form.notes.trim() || 'None'}`,
                      ].join('\n'),
                    });
                  }}
                  className="relative grid gap-5"
                >
                  <h2 className="text-[20px] font-bold text-[var(--ink)]">Ask for a demo</h2>
                  <Honeypot value={form.website} onChange={(website) => setForm({ ...form, website })} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <Field label="Your name" required autoComplete="name" maxLength={120} value={form.name} onChange={set('name')} />
                    <Field label="Email" type="email" required autoComplete="email" maxLength={254} value={form.email} onChange={set('email')} />
                    <Field label="Business or practice" required autoComplete="organization" maxLength={160} value={form.companyName} onChange={set('companyName')} />
                    <Field label="Phone" type="tel" autoComplete="tel" maxLength={40} value={form.phone} onChange={set('phone')} />
                    <Field as="select" label="What kind of business?" value={form.industry} onChange={set('industry')}>
                      {QMOVALANDING_INDUSTRY_ASSETS.map((i) => (
                        <option key={i.id}>{i.title}</option>
                      ))}
                      <option>Something else</option>
                    </Field>
                    <Field as="select" label="How many locations?" value={form.locations} onChange={set('locations')}>
                      {LOCATIONS.map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </Field>
                  </div>
                  <Field as="select" label="What matters most?" value={form.goal} onChange={set('goal')}>
                    {GOALS.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </Field>
                  <Field
                    as="textarea"
                    label="Anything else we should know?"
                    rows={3}
                    maxLength={4000}
                    value={form.notes}
                    onChange={set('notes')}
                    placeholder="For example, the practice software you use today"
                  />
                  <SubmitRow sending={status === 'sending'} error={error} label="Request a demo" />
                  <p className="text-[13.5px] text-[var(--ink-mute)]">
                    We use these details to arrange the demo. See the{' '}
                    <Link href="/privacy" className="qh-link">
                      privacy policy
                    </Link>
                    .
                  </p>
                </form>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <h2 className="qh-display qh-h3">What we&apos;ll go through</h2>
            <ul className="mt-6 grid">
              {COVERS.map(([t, b]) => (
                <li key={t} className="border-t border-[var(--moon-200)] py-4">
                  <p className="text-[16px] font-semibold text-[var(--ink)]">{t}</p>
                  <p className="mt-0.5 text-[15px] leading-[1.6] text-[var(--ink-soft)]">{b}</p>
                </li>
              ))}
            </ul>
            <p className="border-t border-[var(--moon-200)] pt-4 text-[15px] text-[var(--ink-soft)]">
              Security questions? Read{' '}
              <Link href="/security" className="qh-link">
                how data is protected
              </Link>
              .
            </p>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
