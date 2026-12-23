import React, { useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { SITE } from '@/config/site';
import { QmovaWordmark } from '@/components/landing/Navbar';

interface AuthSplitShellProps {
  title: string;
  description?: string;
  /** Path search engines should index this page under, e.g. /login. */
  canonicalPath?: string;
  imageSrc: string;
  imageAlt: string;
  eyebrow: string;
  headline: React.ReactNode;
  accentWord?: string;
  subline: string;
  highlights?: string[];
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Shared split-screen auth shell aligned with Qmova's night-meadow & marigold
 * landing design system (Instrument Serif display, Plus Jakarta Sans body).
 */
export default function AuthSplitShell({
  title,
  description,
  canonicalPath,
  imageSrc,
  imageAlt,
  eyebrow,
  headline,
  accentWord,
  subline,
  highlights,
  children,
  footer,
}: AuthSplitShellProps) {
  useEffect(() => {
    const prev = document.body.dataset.siteSurface;
    document.body.dataset.siteSurface = 'marketing';
    return () => {
      if (prev) {
        document.body.dataset.siteSurface = prev;
      } else {
        delete document.body.dataset.siteSurface;
      }
    };
  }, []);

  return (
    <div className="qmova-landing min-h-dvh flex bg-[var(--moon-50)] text-[var(--ink)] selection:bg-[#F5A623]/30 selection:text-[#06141D]">
      <Head>
        <title>{title}</title>
        {description && <meta name="description" content={description} />}
        {canonicalPath && <link rel="canonical" href={`${SITE.url}${canonicalPath}`} />}
      </Head>

      {/* Left Panel — Dusk architectural backdrop */}
      <aside className="hidden lg:flex w-[48%] xl:w-1/2 relative overflow-hidden bg-[var(--night-950)] flex-col justify-between p-10 xl:p-14 border-r border-white/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc}
          alt={imageAlt}
          className="absolute inset-0 h-full w-full object-cover object-bottom"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,20,29,0.72) 0%, rgba(6,20,29,0.48) 38%, rgba(6,20,29,0.12) 68%, rgba(6,20,29,0.52) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(600px circle at 15% 18%, rgba(245,166,35,0.12), transparent 65%)',
          }}
        />

        <div className="relative z-10">
          <QmovaWordmark tone="dark" />
        </div>

        <div className="relative z-10 max-w-lg mt-10 mb-auto">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--marigold-400)] mb-4">
            {eyebrow}
          </p>
          <h2
            className="text-4xl xl:text-[52px] leading-[1.06] tracking-[-0.02em] text-white"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            {headline}{' '}
            {accentWord && (
              <span className="italic text-[var(--marigold-400)]">{accentWord}</span>
            )}
          </h2>
          <p className="mt-5 text-[16px] leading-[1.65] text-white/75 max-w-[44ch]">
            {subline}
          </p>

          {highlights && highlights.length > 0 && (
            <ul className="mt-8 space-y-2.5">
              {highlights.map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-[14px] text-white/85">
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-[var(--marigold-500)] shrink-0"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="relative z-10 flex items-center justify-between text-[12.5px] text-white/80">
          <span>Runs in the browser. Nothing to install.</span>
          <Link href="/" className="hover:text-white transition-colors">
            {SITE.host}
          </Link>
        </div>
      </aside>

      {/* Right Panel — Form */}
      <main className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-[440px]">
          <div className="lg:hidden mb-8 flex justify-center">
            <QmovaWordmark tone="light" />
          </div>

          <div className="rounded-3xl border border-[var(--moon-200)] bg-white p-7 sm:p-9 shadow-[0_20px_50px_-24px_rgba(6,20,29,0.14)]">
            {children}
          </div>

          {footer ?? (
            <p className="mt-6 text-center text-xs text-[var(--ink-mute)]">
              <Link href="/privacy" className="hover:text-[var(--ink)] transition-colors">
                Privacy
              </Link>
              {' · '}
              <Link href="/terms" className="hover:text-[var(--ink)] transition-colors">
                Terms
              </Link>
              {' · '}
              <Link href="/contact" className="hover:text-[var(--ink)] transition-colors">
                Help
              </Link>
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
