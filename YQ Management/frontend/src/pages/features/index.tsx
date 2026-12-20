import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Check, Globe, Mail, MonitorSmartphone } from "lucide-react";
import SiteShell from "@/components/landing/SiteShell";
import JourneyStrip from "@/components/landing/site/JourneyStrip";
import FeatureIndex from "@/components/landing/site/FeatureIndex";
import {
  FinalCta,
  LegacyVsQmova,
  ObjectionList,
  PlatformMoats,
  ProofStrip,
  SectionHead,
  TeamDesks,
} from "@/components/landing/site/Blocks";
import {
  CalendarPicture,
  ChatPicture,
  LobbyPicture,
  PaymentPicture,
  QueuePicture,
  TrackerPicture,
} from "@/components/landing/site/Pictures";
import { starField } from "@/components/landing/site/film";
import { INDUSTRY_PACKS, clinics } from "@/content/industries";
import { FEE_ANSWER } from "@/content/industries/shared";
import type { IndustryPack, MoatCardSpec, ProofStatSpec } from "@/content/industries/types";

const STARS = starField(70, 47);

const SWITCH: { label: string; pack: IndustryPack }[] = INDUSTRY_PACKS.map((p) => ({
  label:
    {
      clinics: "Clinic",
      salons: "Salon",
      restaurants: "Restaurant",
      events: "Event",
      banks: "Bank",
      "repair-shops": "Workshop",
      retail: "Retail",
    }[p.slug] ?? p.navName,
  pack: p,
}));

const SECTIONS = [
  { id: "desks", label: "Desks" },
  { id: "moats", label: "AI & Reviews" },
  { id: "journeys", label: "Journeys" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "one-line", label: "Queue" },
  { id: "payments", label: "Payments" },
  { id: "lobby", label: "TV & Kiosk" },
  { id: "everything", label: "All features" },
];

const PROOF_STATS: ProofStatSpec[] = [
  {
    stat: "54%",
    label: "will wait longer inside a transparent virtual queue.",
    source: "Waitwhile 2024",
    url: "https://waitwhile.com/blog/consumer-survey-waiting-in-line-2024/",
  },
  {
    stat: "68%",
    label: "prefer text status updates over a phone call (16%).",
    source: "J.D. Power 2024",
    url: "https://www.jdpower.com/business/press-releases/2024-us-customer-service-index-csi-study",
  },
  {
    stat: "97%",
    label: "read online reviews before picking a local business.",
    source: "BrightLocal",
    url: "https://www.brightlocal.com/research/local-consumer-review-survey/",
  },
];

const MOATS: MoatCardSpec[] = [
  {
    icon: "whatsapp",
    stat: "8 AI actions",
    title: "WhatsApp AI Assistant",
    body: "Customers book slots, check in, cancel, track queue position & journey status, get payment links, or transfer to staff right on WhatsApp.",
  },
  {
    icon: "tv",
    stat: "Bilingual neural",
    title: "AI TV Voice Announcements",
    body: "Any smart TV becomes a lobby board with chime + spoken callouts in two languages — EN, HI, AR, ES, FR, DE — and ticket-only privacy.",
  },
  {
    icon: "copilot",
    stat: "Undo & rollback",
    title: "AI Copilot Flow Setup",
    body: "Describe your rooms, counters or workshop bays in plain English. Copilot drafts your journey stages with confirm, undo, and rollback.",
  },
  {
    icon: "reviews",
    stat: "Wait-threshold",
    title: "Smart Google Reviews",
    body: "Connect your Google Business Profile and automatically request reviews after smooth, low-wait visits — plus capture feedback on delayed ones.",
  },
];

const VS_LEGACY = {
  title: "Skip the $5,000 proprietary kiosk.",
  lede: "Enterprise queue vendors sell heavy hardware, 4–8 week technician installs, and SMS-only alerts. Qmova runs in the browser on gear you already own.",
  legacyTitle: "Legacy hardware queue platforms",
  legacyPoints: [
    "$2,000–$6,000+ per floor-standing ticket kiosk plus display controllers",
    "4–8 week on-site installation with vendor technicians & retainers",
    "One-way SMS only — no WhatsApp AI booking, status, or payments",
    "Extra add-on fees for bilingual voice, analytics, or online booking",
    "Rigid ticket stubs with no staff My Desk, forms, or team chat",
  ],
  qmovaPoints: [
    "Existing phones, tablets, QR door posters & any smart TV browser",
    "Launch in a day from 14 industry templates or plain-English AI Copilot",
    "Smart channel routing: live page → push → email → WhatsApp",
    "Service Desk + role-scoped My Desk, forms, clinical notes & chat built in",
    "Per-location booking pages, deposits, GBP reviews & 2-way Calendar sync",
  ],
};

const FAQS = [
  {
    q: "Do customers need to download an app?",
    a: "No. They book on your branded web page, scan a QR code at the door, or message you on WhatsApp. Everything opens straight in the browser.",
  },
  {
    q: "Do we need new kiosks, printers, or pagers?",
    a: "No. Qmova runs on the phones, tablets, laptops and smart TVs you already own. Print one QR poster for the front door.",
  },
  {
    q: "Can we use only the queue, or only bookings?",
    a: "Yes. Turn walk-ins or appointments off per service. Many teams start with one and enable multi-stage journeys or WhatsApp later.",
  },
  {
    q: "Which WhatsApp number does Qmova use?",
    a: "Your own business number. Customers keep messaging the number they already trust, and staff can take over any chat inside the shared inbox.",
  },
  {
    q: "What does a customer payment cost?",
    a: FEE_ANSWER,
  },
  {
    q: "Can we connect our existing systems?",
    a: "Yes. Two-way Google Calendar sync, SAML & OIDC single sign-on, API keys, outgoing CRM webhooks, and downloadable audit logs are all included on supported plans.",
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
    <div
      className="qh-stage p-6 sm:p-10"
      role="img"
      aria-label="A branching journey: check-in, triage and doctor, then either lab and results or straight to pharmacy, then checkout."
    >
      <div className="flex items-center gap-2 flex-wrap">
        {card("Check-in")}
        {arrow}
        {card("Triage")}
        {arrow}
        {card("Doctor", "bg-[var(--lamp-100)]")}
      </div>
      <div className="mt-4 ml-6 sm:ml-20 border-l border-dashed border-white/40 pl-5 grid gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11.5px] text-[var(--sky-300)] w-[88px]">If &ldquo;lab&rdquo;</span>
          {card("Lab")}
          {arrow}
          {card("Results")}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11.5px] text-[var(--sky-300)] w-[88px]">Otherwise</span>
          {card("Pharmacy")}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11.5px] text-[var(--sky-300)] w-[88px]">Days later</span>
          {card("Collection")}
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
    { icon: Bell, name: "Web push", note: "Free lock-screen alert on their phone" },
    { icon: Mail, name: "Email", note: "Confirmation, invoice & calendar invite" },
    { icon: Globe, name: "WhatsApp", note: "Used when needed, capped by your limit" },
  ];
  return (
    <ol className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      {steps.map((s, n) => (
        <li key={s.name} className="relative rounded-[18px] border border-white/12 bg-white/[0.04] p-5">
          <span className="qi-display text-[36px] leading-none text-[var(--marigold-400)]" aria-hidden="true">
            {n + 1}
          </span>
          <s.icon className="absolute right-5 top-6 w-5 h-5 text-[var(--sky-300)]" strokeWidth={1.75} aria-hidden="true" />
          <p className="mt-4 text-[16px] font-semibold text-white">{s.name}</p>
          <p className="mt-1 text-[14px] leading-[1.5] text-white/72">{s.note}</p>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Sticky section links ---------- */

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
    <nav
      aria-label="On this page"
      className="sticky top-[72px] z-30 bg-[#06141D]/92 backdrop-blur-lg border-y border-white/10 shadow-[0_10px_30px_-20px_rgba(0,0,0,0.6)]"
    >
      <div className="h-2.5" aria-hidden="true" />
      <ul className="qm-container flex md:justify-center items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {SECTIONS.map((s) => {
          const active = current === s.id;
          return (
            <li key={s.id} className="shrink-0">
              <a
                href={`#${s.id}`}
                aria-current={active ? "true" : undefined}
                onClick={() => setCurrent(s.id)}
                className={`inline-flex h-9 items-center rounded-full px-4 text-[13.5px] font-medium whitespace-nowrap transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623]/60 ${
                  active
                    ? "bg-[#F5A623] text-[#06141D] font-semibold shadow-[0_6px_18px_-8px_rgba(245,166,35,0.75)]"
                    : "text-white/70 hover:text-white hover:bg-white/[0.08]"
                }`}
              >
                {s.label}
              </a>
            </li>
          );
        })}
      </ul>
      <div className="h-2.5" aria-hidden="true" />
    </nav>
  );
}

function IndustrySwitch({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Show the steps for" className="flex flex-wrap gap-1.5">
      {SWITCH.map((s, n) => (
        <button
          key={s.label}
          type="button"
          role="radio"
          aria-checked={n === value}
          onClick={() => onChange(n)}
          className="qh-tab !h-9 !px-3.5 text-[13.5px] border border-white/18 !text-white/78 hover:!text-white aria-[checked=true]:!bg-[var(--marigold-500)] aria-[checked=true]:!text-[var(--night-950)] aria-[checked=true]:border-transparent"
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

  return (
    <SiteShell
      clearNav
      title="Qmova Features: Service Desk, My Desk, WhatsApp AI & Journeys"
      description="Service Desk, My Desk, WhatsApp AI, bilingual AI TV voice, multi-stage journeys, deposits, smart Google reviews, SSO and webhooks in one platform."
      keywords={[
        "queue management features",
        "appointment booking and walk-in queue",
        "customer journey software",
        "whatsapp ai booking assistant",
        "lobby tv voice display",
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
        {/* 1. Calm architectural hero + live interactive journey switcher */}
        <section
          className="relative isolate overflow-clip text-white"
          style={{
            background:
              "radial-gradient(65% 65% at 75% 15%, rgba(40,92,118,0.28) 0%, rgba(10,30,43,0.16) 52%, transparent 100%), linear-gradient(180deg, #071822 0%, #06141D 100%)",
          }}
          aria-labelledby="page-title"
        >
          <div className="qi-stars opacity-35" style={{ backgroundImage: STARS }} aria-hidden="true" />
          <div className="h-[92px]" aria-hidden="true" />
          <div className="qm-container pt-10 pb-14 lg:pt-14 lg:pb-16">
            <div className="max-w-[780px]">
              <p className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--marigold-400)] mb-5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--marigold-500)]" aria-hidden="true" />
                Platform features
              </p>
              <h1 id="page-title" className="qh-display text-[clamp(42px,5vw,70px)] leading-[1.03] tracking-[-0.025em] qh-rise" style={{ "--i": 0 } as React.CSSProperties}>
                The whole visit, <span className="text-[#FFE2A0]">not just the queue.</span>
              </h1>
              <p className="mt-5 max-w-[54ch] text-[clamp(16px,1.25vw,19px)] leading-[1.58] text-[#CFE0EB] qh-rise" style={{ "--i": 1 } as React.CSSProperties}>
                Booking tools stop at the appointment. Queue tools stop at &ldquo;next&rdquo;. Qmova runs every step from the first
                WhatsApp message to the final receipt and Google review.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-3 qh-rise" style={{ "--i": 2 } as React.CSSProperties}>
                <Link href="/register" className="qm-btn qm-btn-primary qh-btn-lg">
                  Start free trial
                </Link>
                <Link href="/book-demo" className="qm-btn qh-btn-ghost qh-btn-lg">
                  Book a demo
                </Link>
              </div>
            </div>

            {/* Single interactive journey preview — no duplication later on the page */}
            <div className="mt-12 rounded-[24px] border border-white/12 bg-white/[0.035] p-6 sm:p-8 backdrop-blur-sm">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <p className="text-[13.5px] font-semibold uppercase tracking-[0.08em] text-white/65">
                  Preview a ready-made flow
                </p>
                <IndustrySwitch value={industry} onChange={setIndustry} />
              </div>
              <div className="mt-7 text-white">
                <JourneyStrip key={pack.slug} stages={pack.journey} ticket={pack.demo.ticket} dark />
              </div>
            </div>
          </div>
          <div className="h-4" aria-hidden="true" />
        </section>

        <ProofStrip items={PROOF_STATS} />

        <SectionLinks />

        {/* 2. Two dashboards: Service Desk vs My Desk */}
        <div id="desks" className="scroll-mt-24">
          <TeamDesks
            title="Two dashboards. Every role in sync."
            lede="Front-desk staff orchestrate traffic from the Service Desk. On-ground specialists work distraction-free from My Desk with only their assigned visits, forms, and notes."
            serviceDesk={{
              badge: "Service Desk · Front Office & Managers",
              title: "Control flow across the whole floor",
              roles: ["Receptionists", "Hosts", "Branch Greeters", "Service Advisors", "Producers"],
              summary: "Blend online bookings and QR walk-ins into one fair line, handle guests without smartphones, track wait times, and manage payments from one screen.",
              features: [
                "Live queue across every room, chair, bay, counter or gate",
                "One-tap check-in for walk-ins without smartphones",
                "Priority routing, deposits, refunds & tax invoices",
                "Shared WhatsApp inbox, team chat & branch-level analytics",
              ],
            }}
            myDesk={{
              badge: "My Desk · Service Providers",
              title: "Only your queue, forms & visit history",
              roles: ["Doctors", "Nurses", "Stylists", "Mechanics", "Waiters", "Tellers", "Door Crew"],
              summary: "Each specialist sees only the visits routed to them — complete with intake answers, clinical notes, prescriptions, customer history, and 1-tap handoffs.",
              features: [
                "8 configurable widgets tailored across 14 industry role layouts",
                "Clinical notes, vitals capture & prescription handoff for clinics",
                "Customer history, custom intake forms & multi-stage advancement",
                "Direct Team Comms ping to reception, lab, parts desk or kitchen",
              ],
            }}
          />
        </div>

        {/* 3. Signature moats */}
        <div id="moats" className="scroll-mt-24">
          <PlatformMoats
            title="Built-in advantages others bill extra for."
            lede="Real shipped capabilities included on Qmova plans — no third-party add-ons, no proprietary hardware."
            items={MOATS}
          />
        </div>

        {/* 4. Multi-stage & branching journeys */}
        <section id="journeys" className="qh-section qi-ground-paper scroll-mt-24">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-12 lg:gap-16 items-center">
            <div>
              <SectionHead
                title="Most visits have more than one step. Your software should know that."
                lede="Configure different paths for different services — check-in, vitals, doctor, lab, pharmacy, or a pickup step that opens days later. Each desk sees only who is next for them."
              />
              <ul className="mt-8 grid gap-4">
                {[
                  ["Ten step types", "Service, QR scan, collection, waiting period, form, order, notification, check-in, checkout, and payment."],
                  ["Branching & multi-trip visits", "Route outcomes differently (e.g. lab vs straight to pharmacy), or open a pickup step days later."],
                  ["Live mobile tracker", "Customers watch every step on their phone with real wait estimates — no app required."],
                ].map(([t, b]) => (
                  <li key={t} className="border-t border-[var(--moon-200)] pt-4">
                    <p className="text-[16.5px] font-semibold text-[var(--ink)]">{t}</p>
                    <p className="mt-1 text-[15px] leading-[1.6] text-[var(--ink-soft)]">{b}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid gap-6">
              <BuilderPicture />
              <div className="hidden lg:flex justify-center">
                <TrackerPicture demo={pack.demo} stages={pack.journey.map((s) => s.name)} />
              </div>
            </div>
          </div>
        </section>

        {/* 5. WhatsApp AI & smart channel cascade */}
        <section id="whatsapp" className="qh-section qi-ground-night qi-grain relative scroll-mt-24">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-12 lg:gap-16 items-center">
            <div>
              <h2 className="qh-display qh-h2 max-w-[18ch]">A WhatsApp assistant that takes action, not just notes.</h2>
              <p className="qh-lede mt-5">
                Customers message your existing WhatsApp number. The AI checks live availability, books slots, checks them in for today&apos;s
                appointment, shares wait times and journey status, sends payment links, cancels visits, and hands off to staff when asked.
              </p>
              <p className="mt-4 text-[13.5px] text-[var(--sky-300)]">WhatsApp AI and shared inbox are included on Growth and above.</p>
            </div>
            <ChatPicture demo={clinics.demo} />
          </div>
          <div className="qm-container mt-16 pt-12 border-t border-white/12">
            <h3 className="qh-display qh-h3 max-w-[24ch]">Sends the free channel first — caps WhatsApp spend.</h3>
            <MessageOrder />
          </div>
        </section>

        {/* 6. Unified Queue + Payments */}
        <section id="one-line" className="qh-section qi-ground-moon scroll-mt-24">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr] gap-12 lg:gap-16 items-center">
            <div className="qh-stage px-5 py-10 sm:px-10 sm:py-14 order-2 lg:order-1">
              <QueuePicture demo={clinics.demo} />
            </div>
            <div className="order-1 lg:order-2">
              <SectionHead
                title="Booked and walk-in customers, in one fair line."
                lede="Scheduled appointments and QR walk-ins share one visible order. Waitlist auto-offers fill cancelled slots automatically."
              />
              <ul className="mt-8 grid gap-3">
                {[
                  "Join via door QR poster — zero app downloads",
                  "Tablet kiosk mode & 1-tap desk intake for guests without phones",
                  "Two-way Google Calendar sync keeps real availability locked",
                  "Multi-redemption QR passes for events (door, meals, drinks, swag)",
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

        {/* 7. Payments + Per-location booking */}
        <section id="payments" className="qh-section qi-ground-paper scroll-mt-24">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-12 lg:gap-16 items-center">
            <div>
              <SectionHead
                title="Deposits that keep slots honest."
                lede="Charge at booking, on arrival, or at checkout — paid straight into your own Stripe or Paystack account, with free-cancellation windows and no-show fees per service."
              />
              <ul className="mt-8 grid gap-3">
                {[
                  "Online card links plus cash, card terminal & EFT recorded at the desk",
                  "Branded tax invoices PDF and one-click refunds from the same screen",
                  "Custom branded booking page per location (logo, colours, own domain)",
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
          <div className="qm-container mt-14 pt-12 border-t border-[var(--moon-200)] grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-10 items-center">
            <div>
              <h3 className="qh-display qh-h3">Your brand on every location&apos;s booking page.</h3>
              <p className="mt-3 text-[16px] leading-[1.6] text-[var(--ink-soft)] max-w-[52ch]">
                Share a custom booking link for each store, clinic, salon, or branch — installable to customers&apos; home screens, with zero marketplace competitors beside your name.
              </p>
            </div>
            <div className="qh-stage px-6 py-8 flex justify-center">
              <CalendarPicture demo={{ ...clinics.demo, business: "Your business" }} />
            </div>
          </div>
        </section>

        {/* 8. Lobby TV & Kiosk */}
        <section id="lobby" className="qh-section qi-ground-night qi-grain relative scroll-mt-24">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-12 lg:gap-16 items-center">
            <div>
              <h2 className="qh-display qh-h2 max-w-[16ch]">Any TV becomes the board. Spoken in two languages.</h2>
              <p className="qh-lede mt-5">
                Open a browser link on your waiting-area TV. It displays live calls, chimes, and speaks ticket numbers and rooms aloud with
                neural voices — and defaults to ticket-only privacy mode so no names flash on screen.
              </p>
              <p className="mt-4 text-[13.5px] text-[var(--sky-300)]">Choose full name, initials, or ticket number only per location.</p>
            </div>
            <LobbyPicture demo={clinics.demo} />
          </div>
        </section>

        {/* 9. Legacy Hardware vs Qmova */}
        <LegacyVsQmova spec={VS_LEGACY} />

        {/* 10. Complete searchable feature index */}
        <section id="everything" className="qh-section qi-ground-paper scroll-mt-24">
          <div className="qm-container">
            <SectionHead
              title="Everything, in one list."
              lede="Labels show the lowest plan for features that are not on every tier."
            />
            <FeatureIndex />
            <Link href="/pricing" className="qh-link inline-block mt-10 text-[15px]">
              Compare all plans
            </Link>
          </div>
        </section>

        {/* 11. Security & Developer Readiness */}
        <section className="qi-ground-night qi-grain relative py-14">
          <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.8fr_2fr] gap-8 items-center">
            <h2 className="qh-display qh-h3">Enterprise-ready. Safe by design.</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-3 text-[15px] text-[var(--sky-300)]">
              <li className="flex gap-2.5"><Check className="w-4 h-4 mt-1 shrink-0 qi-accent" aria-hidden="true" />Tenant-isolated database &amp; encrypted sensitive fields</li>
              <li className="flex gap-2.5"><Check className="w-4 h-4 mt-1 shrink-0 qi-accent" aria-hidden="true" />SAML &amp; OIDC single sign-on with branch-scoped roles</li>
              <li className="flex gap-2.5"><Check className="w-4 h-4 mt-1 shrink-0 qi-accent" aria-hidden="true" />API keys, outbound CRM webhooks &amp; CSV audit export</li>
              <li className="flex gap-2.5"><Check className="w-4 h-4 mt-1 shrink-0 qi-accent" aria-hidden="true" />Data export, erasure requests &amp; ticket-only TV privacy</li>
              <li className="sm:col-span-2 mt-1">
                <Link href="/security" className="qh-link">
                  Read how we keep data safe
                </Link>
              </li>
            </ul>
          </div>
        </section>

        {/* 12. FAQ & Final CTA */}
        <section className="qh-section qi-ground-paper">
          <ObjectionList title="Questions about features" items={FAQS} />
        </section>
        <FinalCta
          title="Run the whole visit from one place."
          body="Start free with one location today. Add multi-stage journeys, WhatsApp AI and payments whenever you're ready."
        />
      </div>
    </SiteShell>
  );
}
