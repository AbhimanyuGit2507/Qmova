import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Home, HelpCircle } from 'lucide-react';

export default function Custom404() {
  const router = useRouter();

  return (
    <>
      <Head>
        <title>Page Not Found | Qmova</title>
      </Head>

      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-canvas font-sans text-on-surface">
        <div className="pointer-events-none absolute inset-0 z-0">
          <div className="absolute left-1/4 top-1/4 h-80 w-80 rounded-full bg-primary/10 blur-[120px]" />
          <div className="absolute bottom-1/4 right-1/4 h-80 w-80 rounded-full bg-primary/5 blur-[120px]" />
        </div>

        <div className="relative z-10 flex max-w-2xl flex-col items-center px-4 text-center">
          <div className="relative mb-6">
            <h1 className="text-[120px] font-black leading-none tracking-tighter text-primary md:text-[180px]">
              404
            </h1>
          </div>

          <h2 className="mb-4 text-3xl font-bold tracking-tight text-on-surface md:text-4xl">
            Page not found
          </h2>
          <p className="mx-auto mb-10 max-w-md text-base leading-relaxed text-on-surface-variant sm:text-lg">
            The page you&apos;re looking for seems to have vanished. Let&apos;s get you back to familiar territory.
          </p>

          <div className="flex w-full flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              onClick={() => router.back()}
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container sm:w-auto"
            >
              <ArrowLeft className="h-4 w-4" />
              Go Back
            </button>

            <Link
              href="/dashboard/service-desk"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 sm:w-auto"
            >
              <Home className="h-4 w-4" />
              Live Board
            </Link>
          </div>

          <div className="mt-14 flex items-center justify-center gap-2 text-sm text-on-surface-variant">
            <HelpCircle className="h-4 w-4" />
            <span>Need help? <Link href="/support" className="text-primary underline underline-offset-4 hover:opacity-80">Contact Support</Link></span>
          </div>
        </div>
      </div>
    </>
  );
}
