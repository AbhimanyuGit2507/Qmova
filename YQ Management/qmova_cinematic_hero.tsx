import React, { useEffect, useState } from 'react';

/**
 * Navigation item interface for the top editorial navbar.
 */
interface NavItem {
  label: string;
  href: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', href: '#home' },
  { label: 'Journeys', href: '#journeys' },
  { label: 'Industries', href: '#industries' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'Contact', href: '#contact' },
];

const HERO_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260314_131748_f2ca2a28-fed7-44c8-b9a9-bd9acdd5ec31.mp4';

const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500&display=swap';

/**
 * Qmova — Single-page cinematic hero section.
 * Dark-only minimalist editorial aesthetic where the full-bleed background
 * video carries the visual weight and the typography + liquid-glass CTAs
 * remain restrained.
 */
export default function App(): React.ReactElement {
  const [activeNav, setActiveNav] = useState<string>('Home');

  /**
   * Inject preconnect hints and Google Fonts stylesheet into document.head
   * so Instrument Serif and Inter load with font-display: swap.
   */
  useEffect(() => {
    try {
      const head = document.head;
      if (!head) return;

      const ensureLink = (
        rel: string,
        href: string,
        crossOrigin?: string
      ): void => {
        const selector = `link[rel="${rel}"][href="${href}"]`;
        if (head.querySelector(selector)) return;
        const link = document.createElement('link');
        link.rel = rel;
        link.href = href;
        if (crossOrigin) {
          link.crossOrigin = crossOrigin;
        }
        head.appendChild(link);
      };

      ensureLink('preconnect', 'https://fonts.googleapis.com');
      ensureLink('preconnect', 'https://fonts.gstatic.com', 'anonymous');
      ensureLink('stylesheet', GOOGLE_FONTS_URL);
    } catch {
      // Fallback gracefully if document.head is unavailable in restricted environments
    }
  }, []);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      {/* Scoped design tokens, liquid-glass utility, and entrance animations */}
      <style>{`
        @import url('${GOOGLE_FONTS_URL}');

        :root {
          --background: 201 100% 13%;
          --foreground: 0 0% 100%;
          --muted-foreground: 240 4% 66%;
          --primary: 0 0% 100%;
          --primary-foreground: 0 0% 4%;
          --secondary: 0 0% 10%;
          --muted: 0 0% 10%;
          --accent: 0 0% 10%;
          --border: 0 0% 18%;
          --input: 0 0% 18%;
          --font-display: 'Instrument Serif', serif;
          --font-body: 'Inter', sans-serif;
          --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
        }

        html, body {
          background-color: hsl(var(--background));
          color: hsl(var(--foreground));
          overflow-x: hidden;
        }

        .font-display {
          font-family: var(--font-display);
        }

        .font-body {
          font-family: var(--font-body);
        }

        .liquid-glass {
          background: rgba(255, 255, 255, 0.01);
          background-blend-mode: luminosity;
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
          border: none;
          box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.1);
          position: relative;
          overflow: hidden;
        }

        .liquid-glass::before {
          content: '';
          position: absolute;
          inset: 0;
          border-radius: inherit;
          padding: 1.4px;
          background: linear-gradient(
            180deg,
            rgba(255, 255, 255, 0.45) 0%,
            rgba(255, 255, 255, 0.15) 20%,
            rgba(255, 255, 255, 0) 40%,
            rgba(255, 255, 255, 0) 60%,
            rgba(255, 255, 255, 0.15) 80%,
            rgba(255, 255, 255, 0.45) 100%
          );
          -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask-composite: exclude;
          pointer-events: none;
        }

        @keyframes fade-rise {
          from {
            opacity: 0;
            transform: translateY(24px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-fade-rise {
          animation: fade-rise 0.8s var(--ease-out-expo) both;
        }

        .animate-fade-rise-delay {
          animation: fade-rise 0.8s var(--ease-out-expo) 0.2s both;
        }

        .animate-fade-rise-delay-2 {
          animation: fade-rise 0.8s var(--ease-out-expo) 0.4s both;
        }

        @media (prefers-reduced-motion: reduce) {
          .animate-fade-rise,
          .animate-fade-rise-delay,
          .animate-fade-rise-delay-2 {
            animation: none;
            opacity: 1;
            transform: none;
          }
        }
      `}</style>

      {/* Full-bleed ambient background video (z-0) */}
      <video
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none"
      >
        <source src={HERO_VIDEO_URL} type="video/mp4" />
      </video>

      {/* SECTION 1: NAVBAR (z-10) */}
      <nav
        aria-label="Main navigation"
        className="relative z-10 flex items-center justify-between px-6 md:px-8 py-6 max-w-7xl mx-auto"
      >
        {/* Left — Editorial Wordmark */}
        <a
          href="#"
          onClick={() => setActiveNav('Home')}
          className="font-display text-3xl tracking-tight text-[hsl(var(--foreground))] hover:opacity-80 transition-opacity duration-200 focus-visible:opacity-80 outline-none"
        >
          Qmova<sup className="text-xs">®</sup>
        </a>

        {/* Center — Desktop Navigation Links (hidden below 768px) */}
        <div className="hidden md:flex items-center gap-8">
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.label;
            return (
              <a
                key={item.label}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  setActiveNav(item.label);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`font-body text-sm transition-colors duration-200 outline-none focus-visible:text-[hsl(var(--foreground))] hover:text-[hsl(var(--foreground))] ${
                  isActive
                    ? 'text-[hsl(var(--foreground))]'
                    : 'text-[hsl(var(--muted-foreground))]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </div>

        {/* Right — Liquid-Glass CTA */}
        <a
          href="#start"
          className="liquid-glass font-body rounded-full px-6 py-2.5 text-sm text-[hsl(var(--foreground))] hover:scale-[1.03] active:scale-[0.98] transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white/30 ring-offset-2 ring-offset-[hsl(var(--background))] outline-none"
        >
          Start Free Trial
        </a>
      </nav>

      {/* SECTION 2: HERO (z-10) */}
      <main>
        <section
          aria-label="Hero"
          className="relative z-10 flex flex-col items-center justify-center text-center px-6 md:px-8 pt-32 pb-40"
        >
          {/* Primary Display Headline */}
          <h1 className="font-display text-5xl sm:text-7xl lg:text-8xl leading-[0.95] tracking-[-2.46px] max-w-7xl font-normal text-[hsl(var(--foreground))] animate-fade-rise">
            Where{' '}
            <em className="not-italic text-[hsl(var(--muted-foreground))]">
              waiting
            </em>{' '}
            turns into{' '}
            <em className="not-italic text-[hsl(var(--muted-foreground))]">
              effortless flow.
            </em>
          </h1>

          {/* Editorial Subtext */}
          <p className="font-body text-[hsl(var(--muted-foreground))] text-base md:text-lg max-w-2xl mt-8 leading-relaxed animate-fade-rise-delay">
            The operating system for every business where customers wait. Unify
            queues, appointments, multi-stage journeys, WhatsApp, and payments
            in one calm platform.
          </p>

          {/* Primary Liquid-Glass CTA */}
          <a
            href="#start"
            className="liquid-glass font-body rounded-full px-10 py-4 md:px-14 md:py-5 text-base text-[hsl(var(--foreground))] mt-12 cursor-pointer hover:scale-[1.03] active:scale-[0.98] transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white/30 outline-none animate-fade-rise-delay-2"
          >
            Start Free Trial
          </a>
        </section>
      </main>
    </div>
  );
}