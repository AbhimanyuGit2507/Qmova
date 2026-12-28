import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';
import { PageHero } from '@/components/landing/site/Blocks';
import { contactLink } from '@/config/site';
import { HELP_GROUPS, HELP_GUIDES, searchGuides } from '@/content/help/guides';

const COMMON = [
  { q: 'I forgot my password', a: 'Press “Forgot password?” on the sign-in page. We email you a code to choose a new one.' },
  {
    q: 'Can I change my plan?',
    a: 'You can move to a bigger plan at any time. A move to a smaller plan starts when the period you paid for ends.',
  },
  {
    q: 'What happens when my free trial ends?',
    a: 'Your data stays. To keep taking customers, choose a plan under Settings, Your Qmova plan. The trial needs no card, so nothing is charged by itself.',
  },
  {
    q: 'Does it work without internet?',
    a: 'Staff screens keep showing the last line for up to 12 hours, and what you press is sent when the connection is back. New customers cannot join until then.',
  },
];

function GuideRow({ id, title, summary }: { id: string; title: string; summary: string }) {
  return (
    <li className="border-b border-[var(--moon-200)]">
      <Link href={`/help/${id}`} className="group flex items-center justify-between gap-6 py-5">
        <span>
          <span className="block text-[17px] font-semibold text-[var(--ink)] group-hover:underline">{title}</span>
          <span className="mt-1 block max-w-[62ch] text-[15px] leading-[1.6] text-[var(--ink-soft)]">{summary}</span>
        </span>
        <ArrowRight className="size-5 shrink-0 text-[var(--ink-mute)]" aria-hidden />
      </Link>
    </li>
  );
}

export default function HelpCentre() {
  const [query, setQuery] = useState('');
  const typed = query.trim();
  const found = searchGuides(query);
  const contact = contactLink('support');

  return (
    <SiteShell
      title="Help centre: set up and use every feature | Qmova"
      description="Short guides for every Qmova feature: opening hours, services, QR poster, WhatsApp, payments, lobby screen and more. Each one says how to test it."
      breadcrumbs={[
        { name: 'Home', url: '/' },
        { name: 'Help', url: '/help' },
      ]}
      clearNav
    >
      <PageHero title="How can we help?" lede="One short guide for every feature, with a way to check that it works.">
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-white/65" aria-hidden />
          <input
            type="search"
            aria-label="Search the guides"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Try “deposit” or “TV”"
            className="min-h-14 w-full rounded-full border border-white/20 bg-white/10 pl-12 pr-6 text-[16px] text-white placeholder:text-white/60 focus:border-[var(--signal-400)] focus:outline-none"
          />
        </div>
      </PageHero>

      <div className="qi-ground-moon">
        <div className="qm-container py-14 lg:py-20">
          {typed ? (
            <section aria-live="polite">
              <h2 className="text-[20px] font-semibold text-[var(--ink)]">
                {found.length
                  ? `${found.length} ${found.length === 1 ? 'guide' : 'guides'} about “${typed}”`
                  : `No guide about “${typed}”`}
              </h2>
              {found.length ? (
                <ul className="mt-4 max-w-3xl border-t border-[var(--moon-200)]">
                  {found.map((g) => (
                    <GuideRow key={g.id} {...g} />
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[16px] text-[var(--ink-soft)]">
                  Try another word, or{' '}
                  <a href={contact.href} className="qh-link">
                    ask our team
                  </a>
                  .
                </p>
              )}
            </section>
          ) : (
            <div className="space-y-14 lg:space-y-20">
              {HELP_GROUPS.map((group) => (
                <section
                  key={group.id}
                  aria-labelledby={`help-${group.id}`}
                  className="grid grid-cols-1 gap-x-16 gap-y-5 lg:grid-cols-[0.6fr_1.4fr]"
                >
                  <div>
                    <h2 id={`help-${group.id}`} className="title-face text-[26px] leading-[1.15] text-[var(--ink)]">
                      {group.title}
                    </h2>
                    <p className="mt-2 max-w-[34ch] text-[15.5px] leading-[1.6] text-[var(--ink-soft)]">{group.lede}</p>
                  </div>
                  <ul className="border-t border-[var(--moon-200)]">
                    {HELP_GUIDES.filter((g) => g.group === group.id).map((g) => (
                      <GuideRow key={g.id} {...g} />
                    ))}
                  </ul>
                </section>
              ))}
              <section
                aria-labelledby="help-common"
                className="grid grid-cols-1 gap-x-16 gap-y-5 lg:grid-cols-[0.6fr_1.4fr]"
              >
                <h2 id="help-common" className="title-face text-[26px] leading-[1.15] text-[var(--ink)]">
                  Asked often
                </h2>
                <dl className="border-t border-[var(--moon-200)]">
                  {COMMON.map(({ q, a }) => (
                    <div key={q} className="border-b border-[var(--moon-200)] py-5">
                      <dt className="text-[17px] font-semibold text-[var(--ink)]">{q}</dt>
                      <dd className="mt-1 max-w-[62ch] text-[15px] leading-[1.6] text-[var(--ink-soft)]">{a}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>
          )}

          <section className="mt-16 flex flex-col items-start justify-between gap-6 border-t border-[var(--moon-200)] pt-10 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-[20px] font-semibold text-[var(--ink)]">Not found what you need?</h2>
              <p className="mt-1 max-w-[56ch] text-[15.5px] leading-[1.6] text-[var(--ink-soft)]">
                Tell us what you were doing and what happened. We reply by email. You can also see{' '}
                <Link href="/status" className="qh-link">
                  whether Qmova is working right now
                </Link>
                .
              </p>
            </div>
            <a href={contact.href} className="qm-btn qm-btn-primary min-h-12 shrink-0">
              {contact.email ? 'Email us' : 'Write to us'}
            </a>
          </section>
        </div>
      </div>
    </SiteShell>
  );
}
