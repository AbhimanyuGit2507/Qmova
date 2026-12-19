import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Check, Globe, Mail, MonitorSmartphone, X } from "lucide-react";
import SiteShell from "@/components/landing/SiteShell";
import JourneyStrip from "@/components/landing/site/JourneyStrip";
import Estimator, { Benchmarks, CurrencySwitch, useVisitorCurrency } from "@/components/landing/site/Estimator";
import FeatureIndex from "@/components/landing/site/FeatureIndex";
import { FinalCta, ObjectionList, SectionHead } from "@/components/landing/site/Blocks";
import {
  CalendarPicture,
  ChatPicture,
  DeskPicture,
  LobbyPicture,
  PaymentPicture,
  QueuePicture,
  TrackerPicture,
} from "@/components/landing/site/Pictures";
import { starField } from "@/components/landing/site/film";
import { INDUSTRY_PACKS, clinics } from "@/content/industries";
import { B } from "@/content/industries/benchmarks";
import { FEE_ANSWER, missedVisitFields } from "@/content/industries/shared";
import type { EstimatorSpec, IndustryPack } from "@/content/industries/types";

const STARS = starField(70, 47);

const SWITCH: { label: string; pack: IndustryPack }[] = INDUSTRY_PACKS.map((p) => ({
  label:
    {
      clinics: "Clinic",
      salons: "Salon",
      restaurants: "Restaurant",
      events: "Event",
      banks: "Counter",
      "repair-shops": "Workshop",
      retail: "Store",
    }[p.slug] ?? p.navName,
  pack: p,
}));

const SECTIONS = [
  { id: "journeys", label: "Journeys" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "one-line", label: "One line" },
  { id: "payments", label: "Payments" },
  { id: "costs", label: "Costs" },
  { id: "lobby", label: "Lobby" },
  { id: "brand-team", label: "Brand and team" },
  { id: "everything", label: "Everything" },
];

const ESTIMATES: EstimatorSpec[] = [
  {
    title: "Missed appointments",
    formula: "missedVisits",
    fields: missedVisitFields({ bookingsLabel: "Bookings", valueLabel: "Average value of a visit", examples: [100, 1.5, 400] }),
    benchmarks: [B.clinicNoShow, B.restaurantDeposit],
  },
  {
    title: "Front-desk phone time",
    formula: "phoneTime",
    fields: [
      { key: "callsPerDay", label: "\u201cHow long?\u201d and \u201cIs it ready?\u201d calls", unit: "a day", example: 15, min: 1, max: 1000 },
      { key: "minutesEach", label: "Minutes each", unit: "min", example: 3, min: 1, max: 60 },
      { key: "hourlyCost", label: "Hourly cost of whoever answers", money: true, example: 120, min: 1, max: 100000 },
      { key: "daysPerWeek", label: "Days open", unit: "a week", example: 6, min: 1, max: 7 },
    ],
    benchmarks: [B.serviceText],
  },
  {
    title: "WhatsApp bill",
    formula: "messages",
    fields: [
      { key: "visitsPerMonth", label: "Visits", unit: "a month", example: 2000, min: 1, max: 1000000 },
      { key: "messagesPerVisit", label: "WhatsApp messages per visit today", example: 3, min: 1, max: 20 },
      { key: "livePageShare", label: "Customers who keep their live page open", example: 40, min: 0, max: 100, slider: true },
    ],
    benchmarks: [],
  },
];

const FAQS = [
  {
    q: "Do customers need an app?",
    a: "No. They book on a web page, scan a code at the door, or message you on WhatsApp. Everything opens in the phone's browser.",
  },
  {
    q: "Do I need new hardware?",
    a: "No. Qmova runs on the phones, tablets, laptops and TVs you already have. There is no printer, kiosk or pager to buy.",
  },
  {
    q: "Can I use only the queue, or only bookings?",
    a: "Yes. Turn walk-ins or bookings off for any service. Many businesses start with one and add the other later.",
  },
  {
    q: "Which WhatsApp number does it use?",
    a: "Yours. Connect your own business number, and customers message the number they already know.",
  },
  { q: "What does a customer payment cost me?", a: FEE_ANSWER },
  {
    q: "Can I try it before paying?",
    a: "Yes. Every plan starts with 14 days free, with no card needed.",
  },
];

/* ---------- Journey builder in miniature ---------- */

function BuilderPicture() {
  const card = (name: string, tone = "bg-white") => (
    <span className={`rounded-xl ${tone} px-3 py-2.5 text-[12.5px] font-semibold text-[var(--ink)] shadow-[0_1px_3px_rgba(3,12,18,0.15)] whitespace-nowrap`}>
      {name}
    </span>
  );
  const arrow = <ArrowRight className="w-4 h-4 shrink-0 text-[var(--sky-300)]" aria-hidden="true" />;
  return (
    <div className="qh-stage p-6 sm:p-10" role="img" aria-label="A journey with a branch: check-in, triage and doctor, then either lab and results or straight to pharmacy, then checkout.">
      <div className="flex items-center gap-2 flex-wrap">
        {card("Check-in")}
        {arrow}
        {card("Triage")}
        {arrow}
        {card("Doctor", "bg-[var(--lamp-100)]")}
      </div>
      <div className="mt-4 ml-6 sm:ml-24 border-l border-dashed border-white/40 pl-5 grid gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11.5px] text-[var(--sky-300)] w-[92px]">If &ldquo;needs lab&rdquo;</span>
          {card("Lab")}
          {arrow}
          {card("Results")}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11.5px] text-[var(--sky-300)] w-[92px]">Otherwise</span>
          {card("Pharmacy")}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        {arrow}
        {card("Checkout", "bg-[var(--marigold-500)]")}
      </div>
    </div>
  );
}

/* ---------- Notification order ---------- */

function MessageOrder() {
  const steps = [
    { icon: MonitorSmartphone, name: "Live page", note: "If it's open, nothing else is sent" },
    { icon: Bell, name: "Phone alert", note: "A lock-screen notification" },
    { icon: Mail, name: "Email", note: "With the calendar entry" },
    { icon: Globe, name: "WhatsApp", note: "Last, and under your daily cap" },
  ];
  return (
    <ol className="mt-8 grid grid-cols-1 sm:grid-cols-4 gap-3">
      {steps.map((s, n) => (
        <li key={s.name} className="relative rounded-[18px] border border-white/15 bg-white/[0.04] p-5">
          <span className="qi-display text-[40px] leading-none text-[var(--marigold-400)]" aria-hidden="true">
            {n + 1}
          </span>
          <s.icon className="absolute right-5 top-6 w-5 h-5 text-[var(--sky-300)]" strokeWidth={1.75} aria-hidden="true" />
          <p className="mt-4 text-[16px] font-bold">{s.name}</p>
          <p className="mt-1 text-[14px] text-[var(--sky-300)]">{s.note}</p>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Section links that follow the reader ---------- */

function SectionLinks() {
  const [current, setCurrent] = useState(SECTIONS[0].id);
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setCurrent(visible[0].target.id);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return (
    <nav aria-label="On this page" className="sticky top-[64px] z-30 bg-white/90 backdrop-blur-md border-b border-[var(--moon-200)]">
      <ul className="qm-container flex gap-1 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={current === s.id ? "true" : undefined}
              className="qh-tab !h-11 inline-flex items-center aria-[current=true]:bg-[var(--night-900)] aria-[current=true]:text-white"
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function IndustrySwitch({ value, onChange, dark = false }: { value: number; onChange: (n: number) => void; dark?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Show the steps for" className="flex flex-wrap gap-2">
      {SWITCH.map((s, n) => (
        <button
          key={s.label}
          type="button"
          role="radio"
          aria-checked={n === value}
          onClick={() => onChange(n)}
          className={`qh-tab !h-11 border ${
            dark
              ? "border-white/20 !text-white/80 hover:!text-white aria-[checked=true]:!bg-[var(--marigold-500)] aria-[checked=true]:!text-[var(--night-950)] aria-[checked=true]:border-transparent"
              : "border-[var(--moon-200)] bg-white aria-[checked=true]:!bg-[var(--night-900)] aria-[checked=true]:!text-white"
          }`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

export default function FeaturesPage() {
  const [industry, setIndustry] = useState(0);
  const pack = SWITCH[industry].pack;
  const [currency, setCurrency] = useVisitorCurrency();

  return (
    <SiteShell
      clearNav
      title="Qmova features: bookings, walk-in queue, visit journeys, WhatsApp and payments"
      description="Bookings, a walk-in line, multi-step visits, WhatsApp, deposits and lobby screens in one system. No app for customers and no hardware to buy."
      keywords={[
        "queue management features",
        "appointment booking and walk-in queue",
        "customer journey software",
        "whatsapp booking assistant",
        "lobby tv queue display",
        "deposits and no-show fees",
        "virtual queue system",
      ]}
      faq={FAQS.map((f) => ({ question: f.q, answer: f.a }))}
      breadcrumbs={[
        { name: "Home", url: "/" },
        { name: "Features", url: "/features" },
      ]}
    >
      <div className="qi-page">
        {/* 1. Night hero with the journey */}
        <section className="qi-pagehero qi-grain !pb-20" aria-labelledby="page-title">
          <div className="qi-stars" style={{ backgroundImage: STARS }} aria-hidden="true" />
          <div className="qm-container">
            <h1 id="page-title" className="qh-display qi-pagehero-title max-w-[16ch] qh-rise" style={{ "--i": 0 } as React.CSSProperties}>
              The whole visit, <span className="text-[#FFE2A0]">not just the queue.</span>
            </h1>
            <p className="qh-lede !text-[var(--sky-300)] mt-5 !max-w-[60ch] qh-rise" style={{ "--i": 1 } as React.CSSProperties}>
              Booking tools stop at the appointment. Queue tools stop at &ldquo;you&rsquo;re next&rdquo;. Qmova carries each person from the first
              message to the final receipt, and shows your team the next step at every desk.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3 qh-rise" style={{ "--i": 2 } as React.CSSProperties}>
              <Link href="/register" className="qm-btn qm-btn-primary qh-btn-lg">
                Start free trial
              </Link>
              <Link href="/book-demo" className="qm-btn qh-btn-ghost qh-btn-lg">
                Book a demo
              </Link>
            </div>

            <div className="mt-16 rounded-[24px] border border-white/12 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <p className="text-[15px] text-[var(--sky-300)]">A visit in Qmova, for a</p>
                <IndustrySwitch value={industry} onChange={setIndustry} dark />
              </div>
              <div className="mt-6 text-white">
                <JourneyStrip key={pack.slug} stages={pack.journey} ticket={pack.demo.ticket} dark />
              </div>
            </div>
          </div>
        </section>

        <SectionLinks />

        {/* 3. Journeys */}
        <section id="journeys" className="qh-section qi-ground-paper scroll-mt-32">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-16 items-center">
            <div>
              <SectionHead
                title="Most visits have more than one step. Your software should know that."
                lede="Draw the path once: check-in, triage, doctor, lab, pharmacy, checkout. Each person moves along it, each desk sees who is next for them, and the customer's phone shows where they are."
              />
              <ul className="mt-8 grid gap-5">
                {[
                  ["Ten kinds of step", "Service, checkpoint scan, collection, waiting timer, form, order, notification, check-in, checkout and payment."],
                  ["Paths that branch", "Send people a different way by outcome: \u201cneeds lab\u201d, or straight to the pharmacy."],
                  ["Ready-made paths for 14 industries", "Start from a setup and rename the steps."],
                ].map(([t, b]) => (
                  <li key={t} className="border-t border-[var(--moon-200)] pt-4">
                    <p className="text-[17px] font-bold text-[var(--ink)]">{t}</p>
                    <p className="mt-1 text-[15.5px] leading-[1.6] text-[var(--ink-soft)]">{b}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid gap-6">
              <BuilderPicture />
            </div>
          </div>
          <div className="qm-container mt-16 grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-10 items-center">
            <div>
              <p className="text-[15px] font-semibold text-[var(--ink)]">The ready-made steps for a</p>
              <div className="mt-3">
                <IndustrySwitch value={industry} onChange={setIndustry} />
              </div>
              <ol className="mt-6 flex flex-wrap items-center gap-2" aria-live="polite">
                {pack.journey.map((s, n) => (
                  <li key={s.name} className="flex items-center gap-2">
                    <span className="rounded-full bg-[var(--moon-50)] border border-[var(--moon-200)] px-3.5 py-2 text-[14px] font-semibold text-[var(--ink)]">
                      {s.name}
                    </span>
                    {n < pack.journey.length - 1 && <ArrowRight className="w-4 h-4 text-[var(--ink-mute)]" aria-hidden="true" />}
                  </li>
                ))}
              </ol>
            </div>
            <div className="hidden lg:block">
              <TrackerPicture demo={pack.demo} stages={pack.journey.map((s) => s.name)} />
            </div>
          </div>
        </section>

        {/* 4. WhatsApp */}
        <section id="whatsapp" className="qh-section qi-ground-night qi-grain relative scroll-mt-32">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-16 items-center">
            <div>
              <h2 className="qh-display qh-h2 max-w-[18ch]">An assistant that does the booking, not just the talking.</h2>
              <p className="qh-lede mt-5">
                Customers message the number they already have. The assistant checks real availability, books the slot, sends the
                reminder, shares a payment link, tells them their place in line, and hands over to a person when asked.
              </p>
              <p className="mt-4 text-[13.5px] text-[var(--sky-300)]">The WhatsApp assistant and shared inbox are on Growth and above.</p>
            </div>
            <ChatPicture demo={clinics.demo} />
          </div>
          <div className="qm-container mt-20">
            <h3 className="qh-display qh-h3 max-w-[22ch]">Messages cost money. Qmova sends the cheap one first.</h3>
            <MessageOrder />
            <p className="mt-5 text-[15px] text-[var(--sky-300)] max-w-[62ch]">
              If the customer is already watching their live ticket, no WhatsApp is sent. You set a daily cap on WhatsApp spend.
            </p>
          </div>
        </section>

        {/* 5. One line */}
        <section id="one-line" className="qh-section qi-ground-moon scroll-mt-32">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-12 lg:gap-16 items-center">
            <div className="qh-stage px-5 py-10 sm:px-10 sm:py-14 order-2 lg:order-1">
              <QueuePicture demo={clinics.demo} />
            </div>
            <div className="order-1 lg:order-2">
              <SectionHead
                title="Booked and walk-in customers, in one fair line."
                lede="A 10:30 booking and a walk-in who arrived at 10:10 appear in the same list, in an order you can explain. People join by scanning a code at the door. No app, no ticket printer."
              />
              <ul className="mt-8 grid gap-3">
                {[
                  "Join by scanning a code, with no app",
                  "Kiosk mode on any tablet",
                  "Check-in on arrival, with an optional location check",
                  "Wait estimates from your real service times",
                ].map((p) => (
                  <li key={p} className="flex gap-3 text-[15.5px] text-[var(--ink)]">
                    <Check className="w-4 h-4 mt-1 shrink-0 text-[var(--marigold-600)]" aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 6. Payments */}
        <section id="payments" className="qh-section qi-ground-paper scroll-mt-32">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-16 items-center">
            <div>
              <SectionHead
                title="Take the deposit. Keep the slot honest."
                lede="Ask for payment at booking, on arrival or at checkout. Set a free-cancellation window and a late-cancel or no-show fee for each service. Money goes to your own Stripe or Paystack account."
              />
              <ul className="mt-8 grid gap-3">
                {[
                  "Pay online, or at the counter: cash, card machine, or EFT with a slip",
                  "Invoices with your tax number",
                  "Refunds from the same screen",
                ].map((p) => (
                  <li key={p} className="flex gap-3 text-[15.5px] text-[var(--ink)]">
                    <Check className="w-4 h-4 mt-1 shrink-0 text-[var(--marigold-600)]" aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="qh-stage px-5 py-10 sm:px-10 sm:py-14">
              <PaymentPicture demo={clinics.demo} />
            </div>
          </div>
        </section>

        {/* 7. What it costs you today */}
        <section id="costs" className="qh-section qi-ground-lamp scroll-mt-32">
          <div className="qm-container">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <SectionHead
                title="What it costs you today."
                lede="Three quick estimates from your own numbers. Nothing is shown until you fill them in, and nothing you type leaves this page."
              />
              <CurrencySwitch value={currency} onChange={setCurrency} />
            </div>
            <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              {ESTIMATES.map((spec) => (
                <Estimator key={spec.title} spec={spec} currency={currency} compact />
              ))}
            </div>
            <Benchmarks spec={ESTIMATES} />
          </div>
        </section>

        {/* 8. Lobby and kiosk */}
        <section id="lobby" className="qh-section qi-ground-night qi-grain relative scroll-mt-32">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-12 lg:gap-16 items-center">
            <div>
              <h2 className="qh-display qh-h2 max-w-[16ch]">Any screen becomes the board. Any tablet becomes the desk.</h2>
              <p className="qh-lede mt-5">
                Open a link on the TV in your waiting area. It shows who is being served and calls the next person aloud in a
                natural voice, in two languages if you want. Choose what it reveals: full name, initials, or ticket number only.
              </p>
              <p className="mt-4 text-[13.5px] text-[var(--sky-300)]">Spoken callouts are on Growth and above.</p>
            </div>
            <LobbyPicture demo={clinics.demo} />
          </div>
        </section>

        {/* 9. Your brand, your team */}
        <section id="brand-team" className="qh-section qi-ground-paper scroll-mt-32">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-2 gap-8">
            <article className="qi-card p-7 sm:p-10">
              <h2 className="qh-display qh-h3">Your name on it.</h2>
              <p className="mt-3 text-[16px] leading-[1.65] text-[var(--ink-soft)] max-w-[46ch]">
                A booking page with your logo and colour that installs to the phone&rsquo;s home screen like an app. On Enterprise, it runs
                on your own web address.
              </p>
              <div className="mt-8 qh-stage px-5 py-10 flex justify-center">
                <CalendarPicture demo={{ ...clinics.demo, business: "Your business" }} />
              </div>
            </article>
            <article className="qi-card p-7 sm:p-10">
              <h2 className="qh-display qh-h3">A desk for every role.</h2>
              <p className="mt-3 text-[16px] leading-[1.65] text-[var(--ink-soft)] max-w-[46ch]">
                Owner, front desk and specialist each get a screen built for their job. A specialist finishes a visit in two or three
                taps. There are 14 ready-made role layouts to start from.
              </p>
              <div className="mt-8 qh-stage px-5 py-10">
                <DeskPicture demo={clinics.demo} />
              </div>
            </article>
          </div>
        </section>

        {/* 10. What you do not have to buy */}
        <section className="qh-section qi-ground-moon">
          <div className="qm-container">
            <SectionHead title="What you don't have to buy." />
            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="qi-card p-7">
                <p className="text-[15px] font-bold text-[var(--ink-mute)]">The usual kit</p>
                <ul className="mt-4 grid gap-3">
                  {[
                    "Ticket printer and paper rolls",
                    "Kiosk stand",
                    "Pagers or buzzers",
                    "Wall display controller",
                    "A separate booking app",
                    "A separate reminder service",
                  ].map((t) => (
                    <li key={t} className="flex gap-3 text-[15.5px] text-[var(--ink-mute)]">
                      <X className="w-4 h-4 mt-1 shrink-0" aria-hidden="true" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="qi-card qi-card-accent p-7">
                <p className="text-[15px] font-bold text-[var(--ink)]">With Qmova</p>
                <ul className="mt-4 grid gap-3">
                  {["The phone in the customer's pocket", "The tablet you own", "The TV you own", "One subscription"].map((t) => (
                    <li key={t} className="flex gap-3 text-[15.5px] text-[var(--ink)]">
                      <Check className="w-4 h-4 mt-1 shrink-0 text-[var(--marigold-600)]" aria-hidden="true" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 11. Everything */}
        <section id="everything" className="qh-section qi-ground-paper scroll-mt-32">
          <div className="qm-container">
            <SectionHead
              title="Everything, in one list."
              lede="Labels show the lowest plan for features that are not on every plan."
            />
            <FeatureIndex />
            <Link href="/pricing" className="qh-link inline-block mt-10 text-[15px]">
              Compare plans
            </Link>
          </div>
        </section>

        {/* 12. Safe by design */}
        <section className="qi-ground-night qi-grain relative py-16">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.8fr_2fr] gap-10 items-center">
            <h2 className="qh-display qh-h3">Safe by design.</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-4 text-[15px] text-[var(--sky-300)]">
              <li>Each business&rsquo;s data is kept apart at the database level.</li>
              <li>Sensitive fields are encrypted.</li>
              <li>Customers can ask for their data, or have it erased.</li>
              <li>The lobby screen can show ticket numbers only.</li>
              <li className="sm:col-span-2">
                <Link href="/security" className="qh-link">
                  How we keep data safe
                </Link>
              </li>
            </ul>
          </div>
        </section>

        {/* 13. Questions and final call to action */}
        <section className="qh-section qi-ground-paper">
          <ObjectionList title="Questions about features" items={FAQS} />
        </section>
        <FinalCta
          title="Run the whole visit from one place."
          body="Start with one location today. Add journeys, WhatsApp and payments when you are ready."
          still="/media/landing/reception-poster.webp"
        />
      </div>
    </SiteShell>
  );
}
