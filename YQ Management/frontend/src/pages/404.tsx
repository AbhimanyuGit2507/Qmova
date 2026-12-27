import React, { useSyncExternalStore } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Home, HelpCircle } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';
import { buttonVariants } from '@/components/ui';
import { isCustomerHost } from '@/lib/customer-host';

/** Shared links can also start with /t/<business> on our own address. */
const bookingPage = () => `${window.location.pathname.match(/^\/t\/[^/]+/)?.[0] ?? ''}/booking`;

/** On the pages of a business there is nothing of ours, also when a link is wrong. */
function CustomerNotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-6 text-center text-on-surface">
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">We cannot find this page</h1>
        <p className="text-sm text-on-surface-variant">The link may be old, or a letter is missing.</p>
        <a href={bookingPage()} className={buttonVariants({ size: 'touch' })}>
          Go to the booking page
        </a>
      </div>
    </main>
  );
}

export default function Custom404() {
  const router = useRouter();
  // The page is made once for every address, so only the browser knows where it is.
  const customers = useSyncExternalStore<boolean | null>(
    () => () => {},
    () => isCustomerHost(window.location.hostname.toLowerCase()) || window.location.pathname.startsWith('/t/'),
    () => null,
  );
  if (customers !== false) {
    return (
      <>
        <Head>
          <title>Page not found</title>
          <meta name="robots" content="noindex" />
        </Head>
        {customers ? <CustomerNotFound /> : <div className="min-h-dvh bg-canvas" />}
      </>
    );
  }

  return (
    <SiteShell title="Page Not Found | Qmova" description="This page could not be found." clearNav>
      <section className="qi-ground-night qi-grain relative min-h-[78dvh] flex items-center justify-center px-6 pt-28 pb-20 text-center">
        <div className="qm-container max-w-2xl relative z-10 flex flex-col items-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--signal-400)] mb-4">
            Error 404
          </p>
          <h1
            className="title-face text-5xl sm:text-[77px] leading-none text-white"
          >
            Page not <span className="text-[var(--signal-400)]">found.</span>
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
              Go back
            </button>
            <Link href="/" className="qm-btn qm-btn-primary w-full sm:w-auto min-h-11">
              <Home className="size-4" aria-hidden />
              Back to the home page
            </Link>
          </div>

          <p className="mt-12 inline-flex items-center gap-2 text-sm text-white/60">
            <HelpCircle className="size-4" aria-hidden />
            Need help?{' '}
            <Link href="/help" className="text-[var(--signal-400)] hover:underline">
              Open the help centre
            </Link>
          </p>
        </div>
      </section>
    </SiteShell>
  );
}
