import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Code2,
  CreditCard,
  Globe,
  KeyRound,
  Mail,
  MessageCircle,
  MonitorSmartphone,
  Plus,
  QrCode,
  Star,
  Timer,
} from "lucide-react";
import { QMOVALANDING_INDUSTRY_ASSETS } from "@/config/qmova-landing-assets";

/* ---------- Industries ---------- */

export function Industries() {
  return (
    <section id="industries" className="qh-night qh-section scroll-mt-16">
      <div className="qm-container">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <h2 className="qh-display qh-h2 max-w-[16ch]">
            Built for any place people wait.
          </h2>
          <p className="qh-lede lg:max-w-[42ch]">
            Each industry starts from a ready-made setup: the services, forms,
            stages and messages a business like yours usually needs. Change
            anything later.
          </p>
        </div>

        <ul className="mt-10 md:mt-14 -mx-6 px-6 sm:mx-0 sm:px-0 flex sm:grid sm:grid-cols-2 lg:grid-cols-12 gap-4 overflow-x-auto sm:overflow-visible snap-x snap-mandatory scroll-px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {QMOVALANDING_INDUSTRY_ASSETS.map((ind) => (
            <li
              key={ind.id}
              className={`shrink-0 w-[84%] sm:w-auto snap-start lg:col-span-3`}
            >
              <Link
                href={ind.href}
                className="group relative block overflow-hidden rounded-[22px] aspect-[4/3] bg-[var(--night-800)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ind.imageUrl}
                  alt={ind.imageAlt}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
                />
                <span
                  className="absolute inset-0 bg-gradient-to-t from-[rgba(6,20,29,0.96)] via-[rgba(6,20,29,0.68)] via-50% to-transparent"
                  aria-hidden="true"
                />
                <span className="absolute inset-x-0 bottom-0 p-5 flex items-end justify-between gap-4">
                  <span>
                    <span className="qh-display block text-[27px] leading-[1.05] tracking-[-0.01em]">
                      {ind.title}
                    </span>
                    <span className="block mt-1.5 text-[13.5px] leading-[1.45] text-white/75 max-w-[34ch]">
                      {ind.description}
                    </span>
                  </span>
                  <span className="shrink-0 w-10 h-10 rounded-full bg-white/14 backdrop-blur-sm grid place-items-center transition-colors group-hover:bg-[var(--marigold-500)] group-hover:text-[var(--night-950)]">
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- Why ---------- */

const REASONS = [
  {
    icon: MonitorSmartphone,
    tint: "bg-[var(--lamp-100)] text-[var(--marigold-600)]",
    title: "Nothing to buy or install",
    body: "Qmova runs in the browser on the phones, laptops and TVs you already own. No kiosks, no ticket printers, no buzzers.",
  },
  {
    icon: QrCode,
    tint: "bg-[#FDE6DE] text-[var(--poppy-500)]",
    title: "Customers skip the app store",
    body: "They join by QR code, link or WhatsApp message and follow their place in line from the lock screen.",
  },
  {
    icon: Timer,
    tint: "bg-[#E1ECFF] text-[var(--signal-blue)]",
    title: "Start from a ready-made setup",
    body: "Choose one of 14 industry setups, or describe your business and let the assistant draft your services, forms and messages.",
  },
  {
    icon: Globe,
    tint: "bg-[#DDEBF2] text-[var(--sky-700)]",
    title: "Your brand on every screen",
    body: "Your logo and colours on the booking page, the ticket and the lobby TV, from the Growth plan. Your own web address on Enterprise.",
  },
];

export function Why() {
  return (
    <section className="qh-section bg-white">
      <div className="qm-container">
        <h2 className="qh-display qh-h2 text-center mx-auto max-w-[18ch]">
          Why busy front desks switch to Qmova
        </h2>
        <ul className="mt-12 md:mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-11">
          {REASONS.map((r) => (
            <li key={r.title}>
              <span
                className={`w-14 h-14 rounded-2xl grid place-items-center ${r.tint}`}
              >
                <r.icon
                  className="w-6 h-6"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </span>
              <h3 className="mt-5 text-[18px] font-bold tracking-[-0.015em] text-[var(--ink)]">
                {r.title}
              </h3>
              <p className="mt-2 text-[15px] leading-[1.6] text-[var(--ink-soft)]">
                {r.body}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- Roles ---------- */

const ROLES = [
  {
    id: "owners",
    label: "Owners",
    title: "See every branch without visiting one.",
    points: [
      "Wait times, no-shows and revenue for each branch, side by side on the Plus plan",
      "Build services and multi-step journeys by dragging, not by coding",
      "Decide who sees which branch, page and payment",
      "An assistant that drafts changes and waits for your approval",
    ],
  },
  {
    id: "front-desk",
    label: "Front desk",
    title: "One board for bookings, walk-ins and payments.",
    points: [
      "Call the next person with one click, and the TV shows it",
      "Approve, move or cancel a booking without leaving the board",
      "Take card, cash or bank transfer and print the invoice",
      "Pause a queue in an emergency and resume it when things settle",
    ],
  },
  {
    id: "staff",
    label: "Staff",
    title: "Call, start, complete. Three taps a visit.",
    points: [
      "A desk screen showing only the people waiting for you",
      "Notes, forms and prescriptions beside the visit, for clinics",
      "Works on any tablet or phone, at any counter or room",
      "Today\u2019s schedule and each customer\u2019s history in one place",
    ],
  },
  {
    id: "customers",
    label: "Customers",
    title: "No app. No account. No guessing.",
    points: [
      "Book online or join the line from the door in seconds",
      "Watch the queue move and get a nudge before their turn",
      "Fill in forms, order or pay from the same page",
      "Reschedule or cancel without a phone call",
    ],
  },
];

export function Roles() {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const role = ROLES[active];

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next = (active + step + ROLES.length) % ROLES.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <section className="qh-section bg-[var(--lamp-50)]">
      <div className="qm-container">
        <h2 className="qh-display qh-h2 max-w-[20ch]">
          Made for everyone in the room, including the people waiting.
        </h2>

        <div className="mt-10 md:mt-14 grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 lg:gap-10 items-start">
          <div
            role="tablist"
            aria-label="Who uses Qmova"
            aria-orientation="vertical"
            onKeyDown={onKeyDown}
            className="-mx-6 px-6 lg:mx-0 lg:px-0 flex lg:flex-col gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {ROLES.map((r, i) => (
              <button
                key={r.id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`role-${r.id}`}
                aria-selected={i === active}
                aria-controls={`role-panel-${r.id}`}
                tabIndex={i === active ? 0 : -1}
                onClick={() => setActive(i)}
                className="qh-tab lg:h-[54px] lg:!text-[16px] lg:justify-start text-left flex items-center border border-transparent aria-[selected=false]:border-[rgba(201,127,6,0.22)] aria-[selected=false]:bg-white/70"
              >
                {r.label}
              </button>
            ))}
          </div>

          <div
            role="tabpanel"
            id={`role-panel-${role.id}`}
            aria-labelledby={`role-${role.id}`}
            className="rounded-[24px] bg-white border border-[rgba(201,127,6,0.16)] p-7 sm:p-10 lg:p-12"
          >
            <div key={role.id} className="qh-panel-in">
              <h3 className="qh-display qh-h3 max-w-[20ch]">{role.title}</h3>
              <ul className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5">
                {role.points.map((point) => (
                  <li
                    key={point}
                    className="pt-4 border-t border-[var(--moon-200)] text-[15px] leading-[1.55] text-[var(--ink-soft)]"
                  >
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Integrations ---------- */

const CONNECTIONS = [
  { icon: CreditCard, name: "Stripe", does: "Card payments and deposits" },
  { icon: CreditCard, name: "Paystack", does: "Payments across Africa" },
  {
    icon: MessageCircle,
    name: "WhatsApp Business",
    does: "Tickets, reminders and chat, from Growth",
  },
  {
    icon: CalendarDays,
    name: "Google Calendar",
    does: "Two-way calendar sync",
  },
  {
    icon: Star,
    name: "Google reviews",
    does: "The same request after every visit",
  },
  {
    icon: Mail,
    name: "Your email domain",
    does: "Messages from your address (Enterprise)",
  },
  {
    icon: KeyRound,
    name: "Single sign-on",
    does: "OIDC and SAML for your team",
  },
  {
    icon: Code2,
    name: "API and webhooks",
    does: "Webhooks from Plus, API on Enterprise",
  },
];

export function Integrations() {
  return (
    <section className="qh-section">
      <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-10 lg:gap-16 items-center">
        <div>
          <h2 className="qh-display qh-h2 max-w-[13ch]">
            Works with what is already on your counter.
          </h2>
          <p className="qh-lede mt-5">
            Payments land in your own account. Appointments show up in the
            calendar your team already checks. Nothing needs replacing on day
            one.
          </p>
          <Link
            href="/features"
            className="qh-link inline-block mt-7 text-[15px]"
          >
            See all connections
          </Link>
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CONNECTIONS.map((c) => (
            <li
              key={c.name}
              className="flex items-center gap-4 rounded-[18px] bg-white border border-[var(--moon-200)] px-5 py-4"
            >
              <span className="w-11 h-11 shrink-0 rounded-full bg-[var(--moon-50)] text-[var(--sky-700)] grid place-items-center">
                <c.icon
                  className="w-5 h-5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </span>
              <span>
                <span className="block text-[15.5px] font-bold tracking-[-0.01em] text-[var(--ink)]">
                  {c.name}
                </span>
                <span className="block text-[13.5px] text-[var(--ink-mute)]">
                  {c.does}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- Getting started ---------- */

const STEPS = [
  {
    title: "Tell Qmova what you do",
    body: "Pick your industry or describe your business in a sentence. Your services, forms and messages are drafted for you to edit.",
  },
  {
    title: "Share your link, print your QR",
    body: "Put the poster by the door and the booking link on Google, Instagram and WhatsApp.",
  },
  {
    title: "Run the day from one screen",
    body: "Bookings, walk-ins, handoffs between desks and TV announcements stay in step on their own.",
  },
];

export function GettingStarted() {
  return (
    <section className="qh-night qh-section">
      <div className="qm-container">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <h2 className="qh-display qh-h2 max-w-[15ch]">
            Three steps to your first ticket.
          </h2>
          <Link
            href="/register"
            className="qm-btn qm-btn-primary self-start lg:self-auto"
          >
            Start free trial
          </Link>
        </div>
        <ol className="mt-12 md:mt-16 grid grid-cols-1 md:grid-cols-3 gap-x-10 gap-y-10">
          {STEPS.map((s, i) => (
            <li key={s.title} className="border-t border-white/18 pt-6">
              <span
                className="qh-display block text-[64px] leading-none text-[var(--marigold-400)]"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <h3 className="mt-5 text-[19px] font-bold tracking-[-0.015em]">
                {s.title}
              </h3>
              <p className="mt-2 text-[15px] leading-[1.6] text-[var(--sky-300)] max-w-[36ch]">
                {s.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------- FAQ ---------- */

export const LANDING_FAQS = [
  {
    question: "Do my customers need to download an app?",
    answer:
      "No. Whether they book ahead or scan the QR poster at reception, everything opens in their phone browser or in WhatsApp. They can also turn on lock-screen alerts if they want them.",
  },
  {
    question: "Do I need to buy tablets, kiosks or other hardware?",
    answer:
      "No. Qmova runs on any phone, laptop, tablet or smart TV your team already owns. Walk-in customers scan with their own camera, and reception can add someone without a phone in two taps.",
  },
  {
    question: "Can it handle visits with several steps, and deposits?",
    answer:
      "Yes. Build multi-step journeys such as triage, doctor, lab and pharmacy, with a time limit on each step. Take deposits online or payment at the counter through your own Stripe or Paystack account.",
  },
  {
    question: "How is this different from a calendar booking link?",
    answer:
      "A calendar link books a slot and stops there. Qmova also runs what happens on the day: walk-ins, the live queue, handoffs between desks, lobby TV announcements, WhatsApp updates and payment.",
  },
  {
    question: "What happens when the 14-day trial ends?",
    answer:
      "Nothing is charged, because no card is asked for upfront. The trial covers up to 50 visits a day at one location. On day 14 you choose the plan that fits your volume, or stop. There is no lock-in.",
  },
  {
    question: "Can I use my own domain, and how is my data kept apart?",
    answer:
      "Each workspace is isolated in the database, and sensitive fields are encrypted. Your own domain, emails sent from your address and API keys come with the Enterprise plan; webhooks start at Plus.",
  },
];

export function Faq() {
  return (
    <section className="qh-section bg-white">
      <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.7fr_1.3fr] gap-10 lg:gap-16 items-start">
        <div className="lg:sticky lg:top-28">
          <h2 className="qh-display qh-h2 max-w-[9ch]">
            Questions people ask first
          </h2>
          <p className="qh-lede mt-5">
            Something else on your mind?{" "}
            <Link href="/contact" className="qh-link">
              Ask us
            </Link>
          </p>
        </div>
        <div className="qh-faq border-t border-[var(--moon-200)]">
          {LANDING_FAQS.map((f, i) => (
            <details
              key={f.question}
              open={i === 0}
              className="group border-b border-[var(--moon-200)]"
            >
              <summary className="flex items-center justify-between gap-6 py-5 md:py-6 text-[17px] md:text-[18.5px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
                {f.question}
                <span className="qh-faq-icon shrink-0 w-9 h-9 rounded-full bg-[var(--moon-50)] grid place-items-center transition-transform duration-200">
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </span>
              </summary>
              <p className="pb-6 pr-12 text-[15.5px] leading-[1.65] text-[var(--ink-soft)] max-w-[62ch]">
                {f.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Final call to action: back to the meadow ---------- */

export function FinalCta() {
  return (
    <section className="relative isolate overflow-hidden text-white text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/media/landing/reception-poster.webp"
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 -z-10 w-full h-full object-cover object-[58%_100%]"
      />
      <span
        className="absolute inset-0 -z-10 bg-gradient-to-b from-[var(--sky-700)] from-25% via-[rgba(26,59,81,0.7)] via-55% to-[rgba(10,30,43,0.15)]"
        aria-hidden="true"
      />
      <div className="qm-container">
        <div className="pt-[clamp(84px,10vw,150px)] pb-[clamp(240px,31vw,460px)]">
          <h2 className="qh-display text-[clamp(40px,5.6vw,84px)] leading-none mx-auto max-w-[14ch]">
            Let the line take care of itself.
          </h2>
          <p className="mt-5 mx-auto max-w-[44ch] text-[clamp(16px,1.25vw,19px)] leading-[1.55] text-white/85">
            Start with one branch today. Add journeys, WhatsApp and payments
            when you are ready.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/register"
              className="qm-btn qm-btn-primary qh-btn-lg w-full sm:w-auto"
            >
              Start free trial
            </Link>
            <Link
              href="/book-demo"
              className="qm-btn qh-btn-ghost qh-btn-lg w-full sm:w-auto"
            >
              Book a demo
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
