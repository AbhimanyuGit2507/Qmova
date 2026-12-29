import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Code2,
  CreditCard,
  KeyRound,
  Mail,
  MessageCircle,
  Plus,
  Star,
} from "lucide-react";
import {
  QMOVALANDING_INDUSTRY_ASSETS,
  type IndustryAsset,
} from "@/config/qmova-landing-assets";
import { MOODS, type Mood } from "@/components/landing/site/moods";

/* ---------- Industries ---------- */

/** Each card wears the colours of the page it opens. */
const INDUSTRY_MOOD: Record<IndustryAsset["id"], keyof typeof MOODS> = {
  healthcare: "clinics",
  hospitals: "hospitals",
  salons: "salons",
  restaurants: "restaurants",
  events: "events",
  banks: "banks",
  autoRepair: "repairShops",
  retailServices: "retail",
};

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

        <ul className="mt-10 md:mt-14 -mx-6 px-6 sm:mx-0 sm:px-0 flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-4 overflow-x-auto sm:overflow-visible snap-x snap-mandatory scroll-px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {QMOVALANDING_INDUSTRY_ASSETS.map((ind) => {
            const mood: Mood = MOODS[INDUSTRY_MOOD[ind.id]];
            return (
              <li key={ind.id} className="shrink-0 w-[78%] sm:w-auto snap-start">
                <Link
                  href={ind.href}
                  className="group flex flex-col h-full overflow-hidden rounded-[22px]"
                  style={{ background: mood.ground, color: mood.heroInk ?? mood.ink }}
                >
                  <span className="block overflow-hidden aspect-[16/10]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ind.imageUrl}
                      alt={ind.imageAlt}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
                    />
                  </span>
                  <span className="flex-1 flex flex-col p-5">
                    <span className="qh-display block text-[21px] leading-[1.12]">
                      {ind.title}
                    </span>
                    <span className="block mt-2 text-[15px] leading-[1.5] max-w-[34ch]">
                      {ind.description}
                    </span>
                    <span className="mt-auto pt-5 inline-flex items-center gap-1.5 text-[14.5px] font-semibold">
                      <span className="underline underline-offset-4 decoration-1 group-hover:decoration-2">See how it works</span>
                      <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <Link href="/for" className="mt-8 inline-flex items-center min-h-11 text-[17px] font-semibold underline underline-offset-4 decoration-1 hover:decoration-2">
          Find your kind of business
        </Link>
      </div>
    </section>
  );
}

/* ---------- Why ---------- */

const REASONS = [
  {
    title: "The screens you already own",
    body: "Qmova runs in the browser on your phones, laptops and TVs. There is no kiosk, ticket printer or buzzer to buy.",
  },
  {
    title: "One printed code at the door",
    body: "Customers scan it and get a ticket in their phone browser. No app, no account. Staff add anyone without a phone.",
  },
  {
    title: "A setup made for your trade",
    body: "Choose one of 14 industry setups, or describe your business and let the assistant draft your services, forms and messages.",
  },
  {
    title: "Your own name on it",
    body: "Your logo and colours on the booking page, the ticket and the lobby TV, from the Growth plan. Your own web address on Enterprise.",
  },
];

export function Why() {
  return (
    <section className="qh-section bg-white">
      <div className="qm-container grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-10 lg:gap-16">
        <div>
          <h2 className="qh-display qh-h2 max-w-[13ch]">
            What you need to start.
          </h2>
          <p className="qh-lede mt-5 max-w-[34ch]">
            No delivery to wait for, and nothing to install.
          </p>
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-9">
          {REASONS.map((r) => (
            <li key={r.title} className="pt-5 border-t border-[var(--moon-200)]">
              <h3 className="qh-display text-[19px] leading-[1.15] text-[var(--ink)]">
                {r.title}
              </h3>
              <p className="mt-2.5 text-[16px] leading-[1.6] text-[var(--ink-soft)]">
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
      "Book online or join the line from the door",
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
    <section className="qh-section bg-[var(--signal-50)]">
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
    does: "The same request after every visit, from Growth",
  },
  {
    icon: Mail,
    name: "Your email domain",
    does: "Messages from your whole domain (Enterprise)",
  },
  {
    icon: KeyRound,
    name: "Single sign-on",
    does: "OIDC and SAML for your team",
  },
  {
    icon: Code2,
    name: "Your other software",
    does: "Instant updates from Plus, full access on Enterprise",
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
        <ul className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {CONNECTIONS.map((c) => (
            <li
              key={c.name}
              className="flex items-start sm:items-center gap-4 rounded-[14px] sm:rounded-[18px] bg-white border border-[var(--moon-200)] px-4 py-3.5 sm:px-5 sm:py-4"
            >
              <span className="hidden sm:grid w-11 h-11 shrink-0 rounded-full bg-[var(--moon-50)] text-[var(--sky-700)] place-items-center">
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
    body: "Say how a visit works at your business. Copilot sets up your services, the steps and what customers read on their phone, and you check it first.",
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
                className="qh-display block text-[51px] leading-none text-[var(--signal-400)]"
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
      "Each workspace is isolated in the database, and sensitive fields are encrypted. Your own web address, emails from your whole domain and API keys come with the Enterprise plan. Emails from your own mailbox work on every plan, and webhooks start at Plus.",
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
        className="absolute inset-0 -z-10 bg-gradient-to-b from-[var(--sky-700)] from-25% via-[rgba(29,45,102,0.7)] via-55% to-[rgba(14,23,51,0.15)]"
        aria-hidden="true"
      />
      <div className="qm-container">
        <div className="pt-[clamp(84px,10vw,150px)] pb-[clamp(240px,31vw,460px)]">
          <h2 className="qh-display text-[clamp(32px,4.5vw,66px)] leading-[1.06] mx-auto max-w-[14ch]">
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
