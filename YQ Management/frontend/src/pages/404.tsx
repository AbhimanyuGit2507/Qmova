import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Home, HelpCircle } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';

export default function Custom404() {
  const router = useRouter();

  return (
    <SiteShell title="Page Not Found | Qmova" description="This page could not be found." clearNav>
      <section className="qi-ground-night qi-grain relative min-h-[78dvh] flex items-center justify-center px-6 pt-28 pb-20 text-center">
        <div className="qm-container max-w-2xl relative z-10 flex flex-col items-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--marigold-400)] mb-4">
            Error 404
          </p>
          <h1
            className="text-6xl sm:text-8xl leading-none tracking-[-0.03em] text-white"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            Page not <span className="italic text-[var(--marigold-400)]">found.</span>
          </h1>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-white/70">
            The link you followed may have moved or expired. Let&apos;s get you back to a working page.
          </p>

          <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => router.back()}
              className="qm-btn qm-btn-glass-dark w-full sm:w-auto min-h-11"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Go Back
            </button>
            <Link href="/" className="qm-btn qm-btn-primary w-full sm:w-auto min-h-11">
              <Home className="size-4" aria-hidden />
              Back to Home
            </Link>
          </div>

          <p className="mt-12 inline-flex items-center gap-2 text-sm text-white/60">
            <HelpCircle className="size-4" aria-hidden />
            Need help?{' '}
            <Link href="/support" className="text-[var(--marigold-400)] hover:underline">
              Visit Support
            </Link>
          </p>
        </div>
      </section>
    </SiteShell>
  );
}
