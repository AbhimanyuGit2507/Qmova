import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { CheckCircle2, Mail } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';
import { Field, Honeypot, SubmitRow, useEnquiry } from '@/components/landing/EnquiryFields';
import { SITE, contactLink, type ContactRole } from '@/config/site';

const TOPICS: { role: ContactRole; label: string; note: string }[] = [
  { role: 'sales', label: 'Plans and pricing', note: 'Choosing a plan, several branches, or a quote.' },
  { role: 'support', label: 'Help with my workspace', note: 'Setup questions, or something not working.' },
  { role: 'billing', label: 'Invoices and billing', note: 'Invoices, refunds and changes to your plan.' },
  { role: 'privacy', label: 'My personal information', note: 'See, correct or delete information about you.' },
  { role: 'security', label: 'Security', note: 'Report a problem or ask how data is protected.' },
  { role: 'legal', label: 'Legal', note: 'Agreements, notices and copyright.' },
  { role: 'abuse', label: 'Report misuse', note: 'Spam or misuse of Qmova by one of its customers.' },
];

const EMPTY = { name: '', email: '', companyName: '', phone: '', message: '', website: '' };

export default function ContactPage() {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  const [picked, setPicked] = useState<ContactRole | null>(null);
  const { status, error, send, reset } = useEnquiry();

  // Links across the site and the legal pages arrive with ?topic= already chosen.
  const linked = TOPICS.find((t) => t.role === router.query.topic)?.role;
  const topic = picked ?? linked ?? 'sales';
  const channels = TOPICS.filter((t) => SITE.emails[t.role]);
  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: e.target.value });

  return (
    <SiteShell
      title="Contact Qmova | Sales, support and privacy"
      description="Ask about plans, get help with your workspace, or send a privacy or security request to the Qmova team."
      clearNav
    >
      <section className="qi-ground-night qi-grain relative pt-36 pb-16 border-b border-white/10">
        <div className="qm-container relative z-10">
          <h1 className="qh-display qh-h2 max-w-[16ch] text-white">Tell us what you need.</h1>
          <p className="mt-5 text-[17px] leading-[1.6] text-white/80 max-w-[56ch]">
            Ask about a plan, get help with your workspace, or send a privacy or security request. We reply by email.
          </p>
        </div>
      </section>

      <section className="qi-ground-moon py-14 sm:py-20 flex-1">
        <div className="qm-container grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-7 lg:order-2">
            <div className="qi-card p-6 sm:p-10">
              {status === 'sent' ? (
                <div className="py-8" role="status">
                  <CheckCircle2 className="w-10 h-10 text-emerald-700" aria-hidden="true" />
                  <h2 className="qh-display qh-h3 mt-5">We have your message.</h2>
                  <p className="mt-3 text-[16px] leading-[1.6] text-[var(--ink-soft)]">
                    We&apos;ll reply to <strong className="text-[var(--ink)]">{form.email}</strong>. If you don&apos;t see an
                    answer, check your spam folder.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setForm(EMPTY);
                      reset();
                    }}
                    className="qm-btn qm-btn-glass mt-7"
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const label = TOPICS.find((t) => t.role === topic)?.label;
                    void send({ ...form, message: `[${label}] ${form.message.trim()}` });
                  }}
                  className="relative grid gap-5"
                >
                  <h2 className="text-[20px] font-bold text-[var(--ink)]">Send a message</h2>
                  <Honeypot value={form.website} onChange={(website) => setForm({ ...form, website })} />
                  <Field as="select" label="What is it about?" value={topic} onChange={(e) => setPicked(e.target.value as ContactRole)}>
                    {TOPICS.map((t) => (
                      <option key={t.role} value={t.role}>
                        {t.label}
                      </option>
                    ))}
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <Field label="Your name" required autoComplete="name" maxLength={120} value={form.name} onChange={set('name')} />
                    <Field label="Email" type="email" required autoComplete="email" maxLength={254} value={form.email} onChange={set('email')} />
                    <Field label="Business or practice" required autoComplete="organization" maxLength={160} value={form.companyName} onChange={set('companyName')} />
                    <Field label="Phone" type="tel" autoComplete="tel" maxLength={40} value={form.phone} onChange={set('phone')} />
                  </div>
                  <Field as="textarea" label="Your message" required rows={5} maxLength={4500} value={form.message} onChange={set('message')} />
                  <SubmitRow sending={status === 'sending'} error={error} label="Send message" />
                  <p className="text-[13.5px] text-[var(--ink-mute)]">
                    We use these details to answer you. See the{' '}
                    <Link href="/privacy" className="qh-link">
                      privacy policy
                    </Link>
                    .
                  </p>
                </form>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 lg:order-1">
            <h2 className="qh-display qh-h3">{channels.length ? 'Or write to us' : 'What people ask us about'}</h2>
            <ul className="mt-6 grid">
              {(channels.length ? channels : TOPICS).map((t) => {
                const { href, email } = contactLink(t.role);
                return (
                  <li key={t.role} className="border-t border-[var(--moon-200)] py-4">
                    <p className="text-[16px] font-semibold text-[var(--ink)]">{t.label}</p>
                    <p className="mt-0.5 text-[15px] text-[var(--ink-soft)]">{t.note}</p>
                    {email && (
                      <a href={href} className="qh-link mt-1 inline-flex min-h-11 items-center gap-2 text-[15px]">
                        <Mail className="w-4 h-4" aria-hidden="true" />
                        {email}
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-[var(--moon-200)] pt-4 text-[15px] text-[var(--ink-soft)]">
              Want to see it first?{' '}
              <Link href="/demo" className="qh-link">
                Try the demo
              </Link>{' '}
              or{' '}
              <Link href="/book-demo" className="qh-link">
                book a walkthrough
              </Link>
              .
            </p>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
