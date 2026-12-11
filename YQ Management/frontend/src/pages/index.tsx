import Footer from "../components/Footer";
import React, { useState } from "react";
import Head from "next/head";
import Link from "next/link";
import Image from "next/image";

import SEO from "../components/SEO";
import { useAuth } from "../components/AuthContext";
import { Logo } from "../components/Logo";
import { motion } from "framer-motion";
import {
  MessageSquare,
  CalendarDays,
  Ticket,
  MonitorSmartphone,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Clock,
  Zap,
  DollarSign,
  ChevronDown,
  Sparkles,
  Stethoscope,
  Scissors,
  Landmark,
  Wrench,
  Menu,
  X,
  Globe,
  Volume2,
  GitBranch,
  BellRing,
  ShieldCheck,
  MapPin,
} from "lucide-react";

const homeFaqs = [
  {
    question: "How fast can I set up Qmova for my business?",
    answer:
      "You can go live in under 3 minutes with zero hardware or IT installation. Create your workspace, add branches and services, share your booking link or QR poster, and start accepting scheduled appointments and walk-ins immediately from any browser.",
  },
  {
    question: "Can I use my own domain like bookings.myclinic.com or myclinic.com/booking?",
    answer:
      "Yes. Pure White-Label plans let you connect your own custom domain via Hostinger, Namecheap, Cloudflare, or standard DNS with automatic SSL certificates, custom favicon, branded email notifications, and zero Qmova badges.",
  },
  {
    question: "Do I need to buy kiosks, pagers, or proprietary TV media boxes?",
    answer:
      "No. Visitors book or check in on their own smartphones via QR code, web link, or WhatsApp. Staff run counters from laptops, tablets, or phones, and any smart TV opens your live waiting-room display with AI neural voice announcements.",
  },
  {
    question: "How do the AI neural voice announcements work?",
    answer:
      "Qmova includes multi-lingual neural voices across English, Hindi, Arabic, Spanish, French, German, Portuguese, Japanese, Korean, and more—complete with selectable tone presets (Friendly, Calm, Professional, Upbeat) and optional bilingual callouts right on your lobby TV screen.",
  },
  {
    question: "How can Qmova manage both scheduled appointments and walk-ins together?",
    answer:
      "Qmova automatically interleaves walk-in visitors into open windows between scheduled appointments, supports multi-stage service journeys (intake form, triage, consultation, checkout), and keeps live wait estimates accurate via EMA duration tracking.",
  },
  {
    question: "Is there a free trial, and can I cancel anytime?",
    answer:
      "Yes. Every workspace starts with a 14-day free trial with no credit card required. Paid subscriptions are month-to-month or annual with zero lock-in contracts.",
  },
];

type ShowcaseTabId = "whitelabel" | "voice" | "journey" | "notifications";

const SHOWCASE_TABS: Array<{
  id: ShowcaseTabId;
  label: string;
  badge: string;
  title: string;
  description: string;
  bullets: string[];
}> = [
  {
    id: "whitelabel",
    label: "White-Label Domains",
    badge: "Auto-SSL & Custom DNS",
    title: "Your brand front and center on yourdomain.com/booking",
    description:
      "Connect your domain from Hostinger, Namecheap, Cloudflare, or direct DNS in minutes. Every booking screen, PWA pass, status tracker, and email reflects only your business.",
    bullets: [
      "Guided registrar setup & live DNS + SSL verification",
      "Nearest-branch GPS detection & travel hints",
      "Zero platform badges or third-party links",
    ],
  },
  {
    id: "voice",
    label: "AI Neural Voice TV",
    badge: "Multi-Lingual & Themes",
    title: "Crystal-clear waiting room displays with natural neural callouts",
    description:
      "Turn any TV or monitor into an intelligent lobby board supporting Global, Branch, and Counter scopes, Dark Obsidian / Midnight / Daylight themes, and HIPAA privacy modes.",
    bullets: [
      "Natural female & male neural voices across 16+ locales",
      "Optional bilingual announcements per callout",
      "Syncs live via WebSockets with QR join card",
    ],
  },
  {
    id: "journey",
    label: "Journey Builder",
    badge: "Multi-Stage Flows",
    title: "Orchestrate multi-step visits from check-in to checkout",
    description:
      "Build conditional customer journeys visually: pre-visit intake forms, digital queues, provider selection, deposits/payments, multi-room handoffs, and automated feedback.",
    bullets: [
      "Per-step intake forms & order/menu add-ons",
      "Stripe, Paystack, Ozow & Razorpay payment rails",
      "Live funnel analytics & SLA breach alerts",
    ],
  },
  {
    id: "notifications",
    label: "WhatsApp, Email & PWA",
    badge: "Zero-App Alerts",
    title: "Reach every visitor where they already look",
    description:
      "Send OTPs, confirmation emails with .ics calendar invites, WhatsApp turn reminders, and zero-cost Web Push lock-screen alerts without forcing an app store download.",
    bullets: [
      "Evolution API or Meta WhatsApp Cloud + DKIM/SES email",
      "Installable branded Progressive Web App ticket pass",
      "Automatic reschedule, lookup & waitlist backfill",
    ],
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeShowcase, setActiveShowcase] = useState<ShowcaseTabId>("whitelabel");

  const currentShowcase =
    SHOWCASE_TABS.find((t) => t.id === activeShowcase) || SHOWCASE_TABS[0];

  return (
    <div className="dark bg-[#09090b] min-h-screen font-sans text-white antialiased overflow-x-hidden selection:bg-sky-500/30">
      <SEO
        title="Qmova | Smart Queue Management, White-Label Booking & AI Lobby TV"
        description="Launch pure white-label online booking (yourdomain.com/booking), WhatsApp virtual queues, AI neural voice lobby TVs, and multi-stage customer journeys in 3 minutes with zero hardware."
        keywords={[
          "queue management software",
          "white label appointment booking",
          "virtual queue system",
          "smart waiting room software",
          "whatsapp queue tickets",
          "qr code walk in check in",
          "waitwhile alternative",
          "qminder alternative",
          "clinic patient queue management",
        ]}
        faq={homeFaqs}
      />
      <Head>
        <style
          dangerouslySetInnerHTML={{
            __html: `
              body { background-color: #09090b !important; }
              details > summary { list-style: none; }
              details > summary::-webkit-details-marker { display: none; }
              details[open] > summary .faq-chevron { transform: rotate(180deg); color: #38bdf8; }
            `,
          }}
        />
      </Head>

      {/* Responsive Semantic Header & Navigation */}
      <header className="fixed top-0 inset-x-0 z-50 border-b border-white/10 backdrop-blur-xl bg-[#09090b]/85">
        <nav
          aria-label="Primary"
          className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 shrink-0">
            <Logo width={136} height={22} href="/" forceTheme="dark" />
          </div>

          <div className="hidden md:flex items-center gap-7 text-sm text-zinc-400 font-medium">
            <Link className="hover:text-white transition-colors" href="/features">
              Features
            </Link>
            <Link className="hover:text-white transition-colors" href="/pricing">
              Pricing
            </Link>
            <Link className="hover:text-white transition-colors" href="#showcase">
              Platform
            </Link>
            <Link className="hover:text-white transition-colors" href="#solutions">
              Solutions
            </Link>
            <Link className="hover:text-white transition-colors" href="#comparison">
              Compare
            </Link>
            <Link className="hover:text-white transition-colors" href="#faq">
              FAQ
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link
                href="/dashboard"
                className="bg-white text-zinc-950 text-xs sm:text-sm font-semibold px-4 sm:px-5 py-2 rounded-full hover:bg-zinc-200 transition-colors"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex text-zinc-300 text-sm font-medium px-3 py-2 hover:text-white transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="bg-white text-zinc-950 text-xs sm:text-sm font-semibold px-4 sm:px-5 py-2 rounded-full hover:bg-zinc-200 transition-colors"
                >
                  Start Free
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-primary-nav"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="md:hidden inline-flex items-center justify-center size-9 rounded-lg border border-white/10 bg-white/5 text-zinc-300 hover:text-white"
            >
              {mobileMenuOpen ? <X className="size-4" aria-hidden /> : <Menu className="size-4" aria-hidden />}
            </button>
          </div>
        </nav>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            id="mobile-primary-nav"
            className="md:hidden border-t border-white/10 bg-[#09090b] px-4 py-4 space-y-2"
          >
            {[
              { href: "/features", label: "Features" },
              { href: "/pricing", label: "Pricing" },
              { href: "#showcase", label: "Platform Showcase" },
              { href: "#solutions", label: "Solutions" },
              { href: "#comparison", label: "Compare" },
              { href: "#faq", label: "FAQ" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-white/5 hover:text-white"
              >
                {item.label}
              </Link>
            ))}
            {!user && (
              <div className="pt-2 border-t border-white/10 flex items-center gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 text-center rounded-lg border border-white/15 px-3 py-2 text-sm font-medium text-white"
                >
                  Sign In
                </Link>
                <Link
                  href="/book-demo"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 text-center rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white"
                >
                  Book Demo
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative min-h-[92dvh] flex flex-col items-center justify-center pt-28 pb-14 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/35 via-transparent to-transparent opacity-80 pointer-events-none" />
        <div className="max-w-7xl mx-auto w-full flex flex-col lg:flex-row items-center gap-10 lg:gap-14 z-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="flex-1 space-y-6"
          >
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/10 backdrop-blur-md">
              <span className="relative flex h-2 w-2 rounded-full bg-emerald-400">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              </span>
              <span className="text-[11px] font-semibold text-zinc-300 uppercase tracking-widest">
                3-Min Setup • White-Label Domains • AI Voice TV
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight leading-[1.08] text-white">
              Smart Queue Management.
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-indigo-400 to-emerald-400 mt-2 block">
                Empty your waiting room in minutes.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-zinc-400 max-w-xl leading-relaxed">
              Launch a pure white-label booking portal on your own domain, issue WhatsApp &amp; QR virtual tickets, automate multi-stage check-ins, and call visitors on AI-voiced lobby TVs—without paying for $3,000 hardware kiosks.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
              <Link
                href="/register"
                className="group h-13 px-7 rounded-full bg-sky-600 text-white font-semibold hover:bg-sky-500 transition-all shadow-[0_0_30px_rgba(2,132,199,0.3)] flex items-center justify-center gap-2"
              >
                <span>Start 14-Day Free Trial</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden />
              </Link>
              <Link
                href="/book-demo"
                className="h-13 px-7 rounded-full bg-white/[0.04] text-white font-semibold hover:bg-white/[0.09] transition-all flex items-center justify-center gap-2 border border-white/10"
              >
                <span>Book a Live Demo</span>
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 text-xs text-zinc-400 border-t border-white/10">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden />
                <span>No credit card</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden />
                <span>Zero hardware</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden />
                <span>Custom domains</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden />
                <span>Cancel anytime</span>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="flex-1 relative w-full max-w-[540px] flex items-center justify-center group"
          >
            <div className="absolute -top-8 -left-8 w-3/4 h-3/4 bg-sky-500/25 blur-[100px] rounded-full mix-blend-screen pointer-events-none" />
            <div className="absolute -bottom-8 -right-8 w-3/4 h-3/4 bg-purple-500/25 blur-[100px] rounded-full mix-blend-screen pointer-events-none" />

            <Image
              src="/images/no-bg/maya-hero-section.webp"
              alt="Qmova smart queue and virtual waiting room mobile experience"
              width={900}
              height={900}
              priority
              fetchPriority="high"
              className="relative z-10 w-full h-auto object-contain drop-shadow-[0_0_50px_rgba(0,0,0,0.75)] pointer-events-none"
            />

            <div className="hidden sm:block absolute bottom-4 right-0 z-20 pointer-events-none">
              <div className="bg-zinc-900/90 backdrop-blur-xl border border-white/10 rounded-2xl p-4 shadow-2xl max-w-[290px]">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 shrink-0 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <CheckCircle2 className="w-5 h-5" aria-hidden />
                  </div>
                  <div>
                    <p className="text-white font-bold text-sm">Virtual Ticket #A14 Ready</p>
                    <p className="text-zinc-400 text-xs mt-0.5">
                      Live status active via WhatsApp &amp; PWA
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 3 Value Pillars */}
      <section className="py-12 px-4 sm:px-6 lg:px-8 border-y border-white/5 bg-zinc-950/70">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
              <Clock className="w-5 h-5" aria-hidden />
            </div>
            <div>
              <h2 className="text-base font-bold text-white mb-1">Launch in 3 Minutes</h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Pick an industry blueprint, configure queues and counters, print your QR poster, and open your doors.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
              <Zap className="w-5 h-5" aria-hidden />
            </div>
            <div>
              <h2 className="text-base font-bold text-white mb-1">Zero Hardware Required</h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Customers check in from their own phones. Staff manage counters on laptops or tablets; TVs run via browser.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
              <DollarSign className="w-5 h-5" aria-hidden />
            </div>
            <div>
              <h2 className="text-base font-bold text-white mb-1">80% Lower TCO</h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Save $3,500+ per location compared to legacy kiosks, thermal printers, and locked-in maintenance contracts.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Platform Showcase */}
      <section id="showcase" className="py-20 px-4 sm:px-6 lg:px-8 bg-[#09090b] relative">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Built for Complete Brand Ownership
            </span>
            <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight mt-3 mb-4 text-white">
              Everything modern front desks need in one platform
            </h2>
            <p className="text-base md:text-lg text-zinc-400">
              Explore how Qmova powers custom domains, AI-voiced lobby displays, and multi-stage customer journeys.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Platform capabilities"
            className="flex flex-wrap justify-center gap-2.5 mb-8"
          >
            {SHOWCASE_TABS.map((tab) => {
              const selected = tab.id === activeShowcase;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveShowcase(tab.id)}
                  className={`px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                    selected
                      ? "bg-sky-600 text-white border-sky-500 shadow-[0_0_24px_rgba(2,132,199,0.3)]"
                      : "bg-white/[0.03] text-zinc-400 border-white/10 hover:text-white hover:border-white/20"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center rounded-3xl border border-white/10 bg-[#0f1219] p-6 sm:p-10 shadow-2xl">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 border border-sky-500/20 px-3 py-1 text-xs font-semibold text-sky-400">
                <Sparkles className="w-3.5 h-3.5" aria-hidden />
                {currentShowcase.badge}
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                {currentShowcase.title}
              </h3>
              <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
                {currentShowcase.description}
              </p>
              <ul className="space-y-2.5 text-sm text-zinc-300">
                {currentShowcase.bullets.map((b, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 flex flex-wrap items-center gap-4">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-sky-400 hover:text-sky-300"
                >
                  Try it free for 14 days
                  <ArrowRight className="w-4 h-4" aria-hidden />
                </Link>
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 hover:text-white"
                >
                  Compare plans
                </Link>
              </div>
            </div>

            {/* Interactive Live Mockup Card */}
            <div className="lg:col-span-6">
              {activeShowcase === "whitelabel" && (
                <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-emerald-400" />
                      <span className="font-mono text-xs text-zinc-200">
                        https://book.acmedental.com/booking
                      </span>
                    </div>
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                      SSL Verified
                    </span>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-lg bg-indigo-600 flex items-center justify-center text-xs font-bold">
                          AD
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white">Acme Dental Studio</div>
                          <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-emerald-400" aria-hidden />
                            Nearest open branch • 1.2 km away
                          </div>
                        </div>
                      </div>
                      <span className="text-xs text-zinc-400">White-Label Portal</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3">
                        <div className="text-xs font-bold text-white">Routine Checkup</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">20 min • Immediate slot</div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                        <div className="text-xs font-bold text-white">Teeth Whitening</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">45 min • Walk-in or Book</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeShowcase === "voice" && (
                <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                      <Volume2 className="w-4 h-4" aria-hidden />
                      Now Calling • Neural AI Voice
                    </div>
                    <span className="rounded bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                      EN + HI Bilingual
                    </span>
                  </div>
                  <div className="text-center py-4 space-y-2">
                    <div className="font-mono text-5xl font-black text-amber-400">A-104</div>
                    <div className="text-sm font-semibold text-white">
                      Please proceed to Counter 3 — Optometry
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-zinc-400 border-t border-white/10 pt-3">
                    <div className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-center">
                      315 Neural Voices
                    </div>
                    <div className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-center">
                      4 Tone Presets
                    </div>
                    <div className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-center">
                      3 TV Themes
                    </div>
                  </div>
                </div>
              )}

              {activeShowcase === "journey" && (
                <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="flex items-center gap-2 text-xs font-bold text-purple-400">
                      <GitBranch className="w-4 h-4" aria-hidden />
                      Clinic Patient Journey
                    </span>
                    <span className="text-[11px] text-emerald-400 font-medium">Published Flow</span>
                  </div>
                  {[
                    { step: "1. Intake & Triage Form", meta: "Collected before arrival" },
                    { step: "2. Booking Deposit", meta: "Stripe / Paystack / Ozow" },
                    { step: "3. Consultation Room", meta: "Auto-assigned doctor queue" },
                    { step: "4. Pharmacy Pickup & Feedback", meta: "WhatsApp ready alert + Review" },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5"
                    >
                      <span className="text-xs font-semibold text-white">{item.step}</span>
                      <span className="text-[11px] text-zinc-400">{item.meta}</span>
                    </div>
                  ))}
                </div>
              )}

              {activeShowcase === "notifications" && (
                <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                      <BellRing className="w-4 h-4" aria-hidden />
                      Omnichannel Dispatch
                    </span>
                    <span className="text-[11px] text-zinc-400">Real-time Webhooks &amp; Push</span>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                      <div className="font-bold text-emerald-300">WhatsApp • 5 Min Turn Alert</div>
                      <div className="text-zinc-300 mt-0.5">
                        &ldquo;Hi Priya, you&apos;re next at Counter 2! Track live: book.clinic.com/customer/status/...&rdquo;
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <div className="font-bold text-sky-300">PWA Push + Calendar Invite</div>
                      <div className="text-zinc-400 mt-0.5">
                        Lock-screen Web Push active • Branded .ics attachment delivered
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Grid & Visual Stories */}
      <section id="features" className="py-24 px-4 sm:px-6 lg:px-8 relative overflow-hidden bg-black/40">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-5 text-white">
              Run a calmer, faster front desk from day one.
            </h2>
            <p className="text-base md:text-lg text-zinc-400">
              Built for teams that want enterprise-grade automation without enterprise hardware costs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-24">
            <Link
              href="/features#whatsapp"
              className="bg-[#0f1219] border border-white/10 rounded-2xl p-7 hover:border-emerald-500/40 transition-colors group block"
            >
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                <MessageSquare className="w-5 h-5 text-emerald-400" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">WhatsApp Virtual Tickets</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                Automated queue status, OTP verification, and 5-minute arrival alerts via WhatsApp so customers wait anywhere.
              </p>
            </Link>

            <Link
              href="/features#routing"
              className="bg-[#0f1219] border border-white/10 rounded-2xl p-7 hover:border-purple-500/40 transition-colors group block"
            >
              <div className="w-11 h-11 rounded-xl bg-purple-500/10 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                <CalendarDays className="w-5 h-5 text-purple-400" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">White-Label Booking Portal</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                Branded booking portal on your domain with per-branch links, GPS distance sorting, and real-time slot availability.
              </p>
            </Link>

            <Link
              href="/features#status"
              className="bg-[#0f1219] border border-white/10 rounded-2xl p-7 hover:border-amber-500/40 transition-colors group block"
            >
              <div className="w-11 h-11 rounded-xl bg-amber-500/10 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                <Ticket className="w-5 h-5 text-amber-400" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">QR Walk-In &amp; Kiosk Mode</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                Printable entrance QR posters and self-serve check-in verification with optional geofence radius checks.
              </p>
            </Link>

            <Link
              href="/features#mobile"
              className="bg-[#0f1219] border border-white/10 rounded-2xl p-7 hover:border-sky-500/40 transition-colors group block"
            >
              <div className="w-11 h-11 rounded-xl bg-sky-500/10 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                <MonitorSmartphone className="w-5 h-5 text-sky-400" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">AI Neural TV Displays</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                Global, branch, and counter-scoped TV screens with multi-lingual neural voices, emotion tones, and HIPAA modes.
              </p>
            </Link>

            <Link
              href="/features"
              className="bg-[#0f1219] border border-white/10 rounded-2xl p-7 hover:border-indigo-500/40 transition-colors group block"
            >
              <div className="w-11 h-11 rounded-xl bg-indigo-500/10 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                <Globe className="w-5 h-5 text-indigo-400" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">1-Click Custom Domains</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                Guided Hostinger, Namecheap, Cloudflare, and Direct DNS onboarding with automatic On-Demand TLS certificates.
              </p>
            </Link>

            <Link
              href="/security"
              className="bg-[#0f1219] border border-white/10 rounded-2xl p-7 hover:border-teal-500/40 transition-colors group block"
            >
              <div className="w-11 h-11 rounded-xl bg-teal-500/10 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                <ShieldCheck className="w-5 h-5 text-teal-400" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Enterprise Security &amp; SSO</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                SAML 2.0 / OIDC SSO, granular RBAC permissions, field encryption, tenant isolation, and complete audit logs.
              </p>
            </Link>
          </div>

          {/* Visual Stories */}
          <div className="flex flex-col gap-24 mt-20">
            <div className="flex flex-col-reverse lg:flex-row items-center gap-12 lg:gap-16">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.5 }}
                className="flex-1 relative w-full aspect-[4/3] flex items-center justify-center"
              >
                <div className="absolute inset-4 bg-sky-500/15 blur-[90px] rounded-full pointer-events-none" />
                <Image
                  src="/images/no-bg/maya-reception.webp"
                  alt="Staff managing digital waiting queues on Qmova reception desk"
                  width={900}
                  height={675}
                  loading="lazy"
                  className="relative z-10 w-[92%] h-auto object-contain drop-shadow-[0_0_40px_rgba(0,0,0,0.6)] pointer-events-none"
                />
              </motion.div>

              <div className="flex-1 space-y-5">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
                  Staff-Friendly Workflow
                </span>
                <h3 className="text-3xl md:text-4xl font-extrabold text-white">
                  Empower your front desk in 3 minutes flat.
                </h3>
                <p className="text-base md:text-lg text-zinc-400 leading-relaxed">
                  Your team masters Qmova&apos;s queue console on their first shift—calling next tickets, handling multi-room handoffs, collecting payments, and slotting walk-ins between appointments automatically.
                </p>
                <div className="pt-2">
                  <Link
                    href="/features#routing"
                    className="text-sky-400 hover:text-sky-300 font-semibold inline-flex items-center gap-2 group"
                  >
                    Explore the cloud dashboard
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden />
                  </Link>
                </div>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row items-center gap-12 lg:gap-16">
              <div className="flex-1 space-y-5 lg:pl-8">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Zero App Downloads
                </span>
                <h3 className="text-3xl md:text-4xl font-extrabold text-white">
                  Let automated WhatsApp &amp; PWA push alerts handle the wait.
                </h3>
                <p className="text-base md:text-lg text-zinc-400 leading-relaxed">
                  Visitors receive an installable branded web pass, live position updates, and timely arrival nudges over WhatsApp, email, and lock-screen push alerts.
                </p>
                <div className="pt-2">
                  <Link
                    href="/features#whatsapp"
                    className="text-emerald-400 hover:text-emerald-300 font-semibold inline-flex items-center gap-2 group"
                  >
                    See WhatsApp queue tickets
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden />
                  </Link>
                </div>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.5 }}
                className="flex-1 relative w-full aspect-[4/3] flex items-center justify-center"
              >
                <div className="absolute inset-4 bg-emerald-500/15 blur-[90px] rounded-full pointer-events-none" />
                <Image
                  src="/images/no-bg/maya-whatsapp.webp"
                  alt="WhatsApp virtual ticket bot sending live wait updates"
                  width={900}
                  height={675}
                  loading="lazy"
                  className="relative z-10 w-[92%] h-auto object-contain drop-shadow-[0_0_40px_rgba(0,0,0,0.6)] pointer-events-none"
                />
              </motion.div>
            </div>

            <div className="flex flex-col-reverse lg:flex-row items-center gap-12 lg:gap-16">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.5 }}
                className="flex-1 relative w-full aspect-[4/3] flex items-center justify-center"
              >
                <div className="absolute inset-4 bg-purple-500/15 blur-[90px] rounded-full pointer-events-none" />
                <Image
                  src="/images/no-bg/maya-callendar.webp"
                  alt="Custom online appointment booking calendar for clinics and salons"
                  width={900}
                  height={675}
                  loading="lazy"
                  className="relative z-10 w-[92%] h-auto object-contain drop-shadow-[0_0_40px_rgba(0,0,0,0.6)] pointer-events-none"
                />
              </motion.div>

              <div className="flex-1 space-y-5">
                <span className="text-xs font-bold uppercase tracking-wider text-purple-400">
                  24/7 Self-Booking
                </span>
                <h3 className="text-3xl md:text-4xl font-extrabold text-white">
                  Effortless scheduling synced with Google Calendar.
                </h3>
                <p className="text-base md:text-lg text-zinc-400 leading-relaxed">
                  Clients book online based on real specialist availability and travel distance, complete intake forms up front, and pay deposits securely.
                </p>
                <div className="pt-2">
                  <Link
                    href="/features#routing"
                    className="text-purple-400 hover:text-purple-300 font-semibold inline-flex items-center gap-2 group"
                  >
                    Create your booking portal
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden />
                  </Link>
                </div>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row items-center gap-12 lg:gap-16">
              <div className="flex-1 space-y-5 lg:pl-8">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Zero Hardware Overhead
                </span>
                <h3 className="text-3xl md:text-4xl font-extrabold text-white">
                  Ditch clunky $3,000 kiosks and plastic pagers.
                </h3>
                <p className="text-base md:text-lg text-zinc-400 leading-relaxed">
                  Replace expensive proprietary touchscreens, thermal paper rolls, and support contracts with clean cloud software on the phones, tablets, and smart TVs you already own.
                </p>
                <div className="pt-2">
                  <Link
                    href="/features#mobile"
                    className="text-amber-400 hover:text-amber-300 font-semibold inline-flex items-center gap-2 group"
                  >
                    Modernize your front desk
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden />
                  </Link>
                </div>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.5 }}
                className="flex-1 relative w-full aspect-[4/3] flex items-center justify-center"
              >
                <div className="absolute inset-4 bg-amber-500/15 blur-[90px] rounded-full pointer-events-none" />
                <Image
                  src="/images/no-bg/maya-nohardware.webp"
                  alt="Zero hardware queue software across smartphone, tablet, and TV"
                  width={900}
                  height={675}
                  loading="lazy"
                  className="relative z-10 w-[92%] h-auto object-contain drop-shadow-[0_0_40px_rgba(0,0,0,0.6)] pointer-events-none"
                />
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Solutions by Industry */}
      <section id="solutions" className="py-24 px-4 sm:px-6 lg:px-8 border-t border-white/5 bg-zinc-950/70">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Specialized Workflows
            </span>
            <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight mt-3 mb-5 text-white">
              Tailored Queue Blueprints for Every High-Traffic Venue
            </h2>
            <p className="text-base md:text-lg text-zinc-400">
              Pre-configured stages, intake forms, privacy controls, and SLA targets ready on day one.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Link
              href="/for/clinics"
              className="p-7 rounded-2xl bg-[#0f1219] border border-white/10 hover:border-sky-500/40 transition-all group block"
            >
              <div className="w-11 h-11 rounded-xl bg-sky-500/10 text-sky-400 flex items-center justify-center mb-5">
                <Stethoscope className="w-5 h-5" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Clinics &amp; Healthcare</h3>
              <p className="text-sm text-zinc-400 leading-relaxed mb-4">
                Ticket-only HIPAA TV privacy, patient intake forms, doctor queue routing, and calmer waiting rooms.
              </p>
              <span className="text-xs font-semibold text-sky-400 inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                Explore Clinic Flow <ArrowRight className="w-3.5 h-3.5" aria-hidden />
              </span>
            </Link>

            <Link
              href="/for/salons"
              className="p-7 rounded-2xl bg-[#0f1219] border border-white/10 hover:border-purple-500/40 transition-all group block"
            >
              <div className="w-11 h-11 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center mb-5">
                <Scissors className="w-5 h-5" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Salons &amp; Barbershops</h3>
              <p className="text-sm text-zinc-400 leading-relaxed mb-4">
                Blend advance bookings with walk-in chairs, deposits, stylist selection, and WhatsApp callouts.
              </p>
              <span className="text-xs font-semibold text-purple-400 inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                Explore Salon Flow <ArrowRight className="w-3.5 h-3.5" aria-hidden />
              </span>
            </Link>

            <Link
              href="/for/banks"
              className="p-7 rounded-2xl bg-[#0f1219] border border-white/10 hover:border-emerald-500/40 transition-all group block"
            >
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-5">
                <Landmark className="w-5 h-5" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Banks &amp; Credit Unions</h3>
              <p className="text-sm text-zinc-400 leading-relaxed mb-4">
                Multi-counter prioritization, SAML/OIDC SSO, cross-branch SLA analytics, and bilingual announcements.
              </p>
              <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                Explore Bank Flow <ArrowRight className="w-3.5 h-3.5" aria-hidden />
              </span>
            </Link>

            <Link
              href="/for/repair-shops"
              className="p-7 rounded-2xl bg-[#0f1219] border border-white/10 hover:border-amber-500/40 transition-all group block"
            >
              <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center mb-5">
                <Wrench className="w-5 h-5" aria-hidden />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Auto &amp; Repair Centers</h3>
              <p className="text-sm text-zinc-400 leading-relaxed mb-4">
                Track drop-offs, service bays, invoice approvals, and automated pickup alerts via WhatsApp &amp; email.
              </p>
              <span className="text-xs font-semibold text-amber-400 inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                Explore Repair Flow <ArrowRight className="w-3.5 h-3.5" aria-hidden />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Honest Value Comparison Matrix */}
      <section id="comparison" className="py-24 px-4 sm:px-6 lg:px-8 border-t border-white/5 bg-[#09090b]">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Honest Value Comparison
            </span>
            <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight mt-3 mb-5 text-white">
              Why Businesses Switch to Qmova
            </h2>
            <p className="text-base md:text-lg text-zinc-400">
              Compare Qmova against traditional hardware-heavy kiosks and legacy queue suites.
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0f1219] shadow-2xl">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02]">
                  <th scope="col" className="p-5 text-sm font-semibold text-zinc-300">
                    Capability / Cost
                  </th>
                  <th scope="col" className="p-5 text-sm font-semibold text-zinc-400">
                    Legacy Hardware Kiosks
                  </th>
                  <th
                    scope="col"
                    className="p-5 text-sm font-bold text-sky-400 bg-sky-500/10 border-x border-sky-500/20"
                  >
                    Qmova Cloud Platform
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-sm">
                {[
                  {
                    label: "Hardware Cost Per Location",
                    legacy: "$2,500 – $8,000+ (Kiosks, printers, cabling)",
                    qmova: "$0 (Customers use phones; staff use any screen)",
                  },
                  {
                    label: "Time to Launch",
                    legacy: "2 to 6 weeks (Shipping & technician install)",
                    qmova: "Under 3 minutes (Self-serve cloud onboarding)",
                  },
                  {
                    label: "White-Label Custom Domain",
                    legacy: "High enterprise add-on & manual SSL setup",
                    qmova: "Built-in Hostinger/Namecheap DNS + Auto-SSL",
                  },
                  {
                    label: "Customer Notifications",
                    legacy: "Plastic buzzers or per-SMS surcharges",
                    qmova: "WhatsApp tickets, Email ICS & free PWA Push",
                  },
                  {
                    label: "Lobby TV Voice Callouts",
                    legacy: "Proprietary $500+ player boxes",
                    qmova: "Any Smart TV browser + 315 AI Neural Voices",
                  },
                  {
                    label: "Contract Commitment",
                    legacy: "1–3 year lock-in with cancellation fees",
                    qmova: "14-day free trial, cancel anytime in 1 click",
                  },
                ].map((row) => (
                  <tr key={row.label}>
                    <th scope="row" className="p-5 font-semibold text-white align-top">
                      {row.label}
                    </th>
                    <td className="p-5 text-zinc-400 align-top">
                      <span className="inline-flex items-start gap-2">
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" aria-hidden />
                        <span>{row.legacy}</span>
                      </span>
                    </td>
                    <td className="p-5 font-semibold text-emerald-400 bg-sky-500/5 border-x border-sky-500/20 align-top">
                      <span className="inline-flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden />
                        <span>{row.qmova}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Accessible Semantic Accordion FAQ */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="py-24 px-4 sm:px-6 lg:px-8 border-t border-white/5 bg-black/40"
      >
        <div className="max-w-4xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Got Questions?
            </span>
            <h2
              id="faq-heading"
              className="text-3xl md:text-5xl font-extrabold tracking-tight mt-3 mb-4 text-white"
            >
              Frequently Asked Questions
            </h2>
            <p className="text-zinc-400 text-base md:text-lg">
              Everything you need to know about setting up Qmova, white-label custom domains, and AI lobby TVs.
            </p>
          </div>

          <div className="space-y-3.5">
            {homeFaqs.map((faq) => (
              <details
                key={faq.question}
                className="rounded-2xl border border-white/10 bg-[#0f1219] overflow-hidden hover:border-white/20 transition-colors"
              >
                <summary className="w-full p-5 sm:p-6 text-left flex justify-between items-center gap-4 cursor-pointer font-bold text-white text-base md:text-lg select-none">
                  <span>{faq.question}</span>
                  <span className="p-2 rounded-xl bg-white/5 text-zinc-400 shrink-0">
                    <ChevronDown className="w-4 h-4 faq-chevron transition-transform duration-200" aria-hidden />
                  </span>
                </summary>
                <div className="px-5 sm:px-6 pb-6 text-sm md:text-base text-zinc-400 leading-relaxed border-t border-white/5 pt-4">
                  {faq.answer}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-28 px-4 sm:px-6 lg:px-8 relative overflow-hidden flex justify-center text-center border-t border-white/5">
        <div className="absolute inset-0 bg-sky-900/20 pointer-events-none" />
        <div className="absolute bottom-0 w-full h-1/2 bg-gradient-to-t from-[#09090b] to-transparent pointer-events-none" />

        <div className="relative z-10 max-w-2xl mx-auto space-y-7">
          <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
            <Sparkles className="w-3.5 h-3.5" aria-hidden />
            Start in 3 Minutes
          </span>
          <h2 className="text-4xl md:text-6xl font-extrabold text-white tracking-tight">
            Ready to empty your waiting room?
          </h2>
          <p className="text-lg md:text-xl text-zinc-400">
            Deliver a fast, white-labeled booking and virtual queue experience without hardware lock-in.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <Link
              href="/register"
              className="h-14 px-9 rounded-full bg-sky-600 text-white font-bold hover:bg-sky-500 transition-all shadow-[0_0_40px_rgba(2,132,199,0.35)] flex items-center justify-center gap-2 text-base"
            >
              Start Free 14-Day Trial
            </Link>
            <Link
              href="/book-demo"
              className="h-14 px-8 rounded-full bg-white/5 text-white font-semibold hover:bg-white/10 transition-all border border-white/10 flex items-center justify-center gap-2 text-base"
            >
              Talk to Solutions Team
            </Link>
          </div>
          <p className="text-xs sm:text-sm text-zinc-500">
            No credit card required • Instant 3-minute setup • Cancel anytime
          </p>
        </div>
      </section>

      <Footer />
    </div>
  );
}
