import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ShieldCheck } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';
import { cn } from '@/lib/utils';

const LEGAL_LINKS = [
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/terms', label: 'Terms of Service' },
  { href: '/cookies', label: 'Cookie Policy' },
  { href: '/refund-policy', label: 'Refund Policy' },
  { href: '/security', label: 'Security' },
  { href: '/trust', label: 'Trust Center' },
  { href: '/data-request', label: 'Data Request' },
];

interface LegalDocumentShellProps {
  title: string;
  description?: string;
  eyebrow?: string;
  lastUpdated?: string;
  /** Title for search results, when the document's own title says too little. */
  seoTitle?: string;
  /** The document in a few plain sentences, for people who will not read all of it. */
  inShort?: string[];
  children: React.ReactNode;
}

/**
 * Unified night-hero + warm-paper reading frame for all policy & legal pages.
 */
export default function LegalDocumentShell({
  title,
  description,
  eyebrow = 'Legal & Trust',
  lastUpdated,
  seoTitle,
  inShort,
  children,
}: LegalDocumentShellProps) {
  const router = useRouter();

  return (
    <SiteShell title={seoTitle ?? `${title} | Qmova`} description={description} clearNav>
      {/* Dark Night Header Band */}
      <section className="qi-ground-night qi-grain relative pt-32 pb-14 px-6 border-b border-white/10">
        <div className="qm-container max-w-[920px] relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--signal-400)] mb-5">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            <span>{eyebrow}</span>
          </div>
          <h1
            className="title-face text-[29px] sm:text-[38px] lg:text-[45px] leading-[1.12] text-white"
          >
            {title}
          </h1>
          {(description || lastUpdated) && (
            <p className="mt-4 text-[16px] leading-[1.6] text-white/70 max-w-[60ch]">
              {description}
              {lastUpdated && (
                <span className="block mt-2 text-[13px] text-white/55">
                  Last updated: {lastUpdated}
                </span>
              )}
            </p>
          )}

          {/* Policy quick switcher */}
          <nav
            aria-label="Legal documents"
            className="mt-8 flex flex-wrap gap-2"
          >
            {LEGAL_LINKS.map((item) => {
              const active = router.pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors',
                    active
                      ? 'bg-[var(--signal-500)] text-[var(--night-950)] font-semibold'
                      : 'border border-white/15 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </section>

      {/* Clean Moon/Paper Reading Column */}
      <section className="qi-ground-moon py-12 sm:py-16 px-4 sm:px-6 flex-1">
        <div className="qm-container max-w-[920px]">
          {inShort && (
            <section aria-labelledby="in-short" className="mb-8 rounded-3xl border border-[var(--moon-200)] bg-white p-6 sm:p-10">
              <h2 id="in-short" className="title-face text-[24px] text-[var(--ink)]">In short</h2>
              <ul className="mt-4 list-disc space-y-2.5 pl-5 text-[16.5px] leading-[1.65] text-[var(--ink-soft)]">
                {inShort.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="mt-5 text-[15px] text-[var(--ink-soft)]">The full document follows below.</p>
            </section>
          )}
          <article className="rounded-3xl border border-[var(--moon-200)] bg-white p-6 sm:p-10 lg:p-14 shadow-[0_14px_40px_-28px_rgba(9,14,32,0.12)]">
            <div className="qi-legal-prose">{children}</div>
          </article>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border border-[var(--moon-200)] bg-white/80 px-6 py-4 text-[14px] text-[var(--ink-soft)]">
            <span>Have a privacy, compliance, or data-protection question?</span>
            <Link href="/contact" className="qh-link font-semibold shrink-0">
              Contact legal &amp; security →
            </Link>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}

