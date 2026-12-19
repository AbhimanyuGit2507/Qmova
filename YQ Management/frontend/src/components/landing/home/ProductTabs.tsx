import React, { useRef, useState } from "react";
import Link from "next/link";
import { Check, CheckCheck, Lock } from "lucide-react";

/* ---------- Small product pictures, drawn in HTML so they stay sharp and light ---------- */

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="qh-ui shrink-0 w-[236px] sm:w-[252px] !rounded-[32px] p-2">
      <div className="rounded-[25px] bg-[var(--moon-50)] px-4 pt-5 pb-4">
        {children}
      </div>
    </div>
  );
}

function WalkInPicture() {
  const queue = [
    { id: "A-040", who: "Walk-in", note: "Waiting 9 min" },
    { id: "A-041", who: "Booked 10:30", note: "Checked in" },
    { id: "A-042", who: "Walk-in", note: "Just joined", fresh: true },
  ];
  return (
    <div className="flex items-end justify-center">
      <Phone>
        <p className="text-[11.5px] text-[var(--ink-mute)]">
          Harbour Clinic, walk-in
        </p>
        <p className="mt-4 text-[12px] font-semibold text-[var(--ink-soft)]">
          Your ticket
        </p>
        <p className="qh-ticket text-[42px] font-semibold leading-none mt-1">
          A-042
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white p-2.5">
            <p className="text-[11px] text-[var(--ink-mute)]">Ahead of you</p>
            <p className="text-[19px] font-bold leading-tight">2</p>
          </div>
          <div className="rounded-xl bg-white p-2.5">
            <p className="text-[11px] text-[var(--ink-mute)]">About</p>
            <p className="text-[19px] font-bold leading-tight">12 min</p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
          <span className="h-1.5 flex-1 rounded-full bg-[var(--signal-blue)]" />
          <span className="h-1.5 flex-1 rounded-full bg-[var(--signal-blue)]" />
          <span className="h-1.5 flex-1 rounded-full bg-[var(--moon-200)]" />
          <span className="h-1.5 flex-1 rounded-full bg-[var(--moon-200)]" />
        </div>
        <p className="mt-1.5 text-[11.5px] font-semibold text-[var(--ink-soft)]">
          Waiting, 2 of 4
        </p>
        <p className="mt-4 rounded-xl bg-[var(--lamp-100)] p-3 text-[12px] leading-[1.45] text-[var(--night-900)]">
          We&rsquo;ll message you when you&rsquo;re next. Step out if you like.
        </p>
      </Phone>

      <div className="qh-ui hidden sm:block w-[256px] p-4 -ml-9 mb-7 relative">
        <p className="text-[12px] font-semibold text-[var(--ink-soft)]">
          Front desk, general queue
        </p>
        <div className="mt-3 rounded-xl bg-[var(--night-900)] text-white p-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[var(--sky-300)]">Now serving</p>
            <p className="qh-ticket text-[20px] font-semibold leading-tight">
              A-039
            </p>
          </div>
          <span className="text-[11.5px] font-semibold rounded-full bg-white/12 px-2.5 py-1">
            Room 2
          </span>
        </div>
        <ul className="mt-2 flex flex-col">
          {queue.map((row) => (
            <li
              key={row.id}
              className={`flex items-center justify-between gap-2 px-2 py-2.5 rounded-lg ${
                row.fresh ? "bg-[var(--lamp-100)]" : ""
              }`}
            >
              <span className="qh-ticket text-[13.5px] font-semibold">
                {row.id}
              </span>
              <span className="text-[12px] text-[var(--ink-soft)] flex-1">
                {row.who}
              </span>
              <span className="text-[11.5px] text-[var(--ink-mute)]">
                {row.note}
              </span>
            </li>
          ))}
        </ul>
        <span className="mt-2 flex h-9 items-center justify-center rounded-full bg-[var(--signal-blue)] text-white text-[12.5px] font-semibold">
          Call next
        </span>
      </div>
    </div>
  );
}

function BookingPicture() {
  const days = [
    ["Mon", "13"],
    ["Tue", "14"],
    ["Wed", "15"],
    ["Thu", "16"],
    ["Fri", "17"],
    ["Sat", "18"],
  ];
  const times: Array<[string, "open" | "taken" | "picked"]> = [
    ["09:00", "open"],
    ["09:45", "taken"],
    ["10:30", "picked"],
    ["11:15", "open"],
    ["13:00", "open"],
    ["13:45", "open"],
    ["14:30", "taken"],
    ["15:15", "open"],
  ];
  return (
    <div className="qh-ui w-full max-w-[400px] p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[16px] font-bold">Cut and style</p>
          <p className="text-[12.5px] text-[var(--ink-mute)]">
            45 minutes with Lerato
          </p>
        </div>
        <p className="text-[16px] font-bold">$38</p>
      </div>
      <div className="mt-4 grid grid-cols-6 gap-1.5">
        {days.map(([d, n]) => (
          <div
            key={n}
            className={`rounded-xl py-2 text-center ${
              n === "16"
                ? "bg-[var(--night-900)] text-white"
                : "bg-[var(--moon-50)] text-[var(--ink-soft)]"
            }`}
          >
            <p className="text-[10.5px]">{d}</p>
            <p className="text-[15px] font-bold leading-tight">{n}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[12px] font-semibold text-[var(--ink-soft)]">
        Thursday, 6 times left
      </p>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {times.map(([t, state]) => (
          <span
            key={t}
            className={`qh-ticket h-10 grid place-items-center rounded-lg text-[13px] font-medium ${
              state === "picked"
                ? "bg-[var(--signal-blue)] text-white"
                : state === "taken"
                  ? "bg-transparent text-[var(--moon-200)] line-through"
                  : "bg-[var(--moon-50)] text-[var(--ink)]"
            }`}
          >
            {t}
          </span>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[var(--lamp-100)] p-3">
        <p className="text-[12px] leading-[1.4] text-[var(--night-900)]">
          $10 deposit now,
          <br />
          the rest at the salon
        </p>
        <span className="h-9 px-4 grid place-items-center rounded-full bg-[var(--signal-blue)] text-white text-[12.5px] font-semibold whitespace-nowrap">
          Book 10:30
        </span>
      </div>
    </div>
  );
}

function JourneyPicture() {
  const stages: Array<{
    name: string;
    note: string;
    state: "done" | "now" | "maybe" | "next";
  }> = [
    { name: "Check-in", note: "09:02, scanned at the door", state: "done" },
    { name: "Triage", note: "09:10, Nurse Thandi", state: "done" },
    { name: "Consultation", note: "Room 4, 8 minutes in", state: "now" },
    { name: "Lab", note: "Only if tests are ordered", state: "maybe" },
    { name: "Checkout", note: "Pay and get the invoice", state: "next" },
  ];
  return (
    <div className="qh-ui w-full max-w-[410px] p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] font-bold">
          <span className="qh-ticket">B-017</span> Amara N.
        </p>
        <span className="text-[11.5px] font-semibold rounded-full bg-[#E6F6EE] text-[#0B6B45] px-2.5 py-1">
          In service
        </span>
      </div>
      <ol className="mt-4 flex flex-col">
        {stages.map((s, i) => (
          <li key={s.name} className="relative flex gap-3 pb-3.5 last:pb-0">
            {i < stages.length - 1 && (
              <span
                className={`absolute left-[11px] top-6 bottom-0 w-0.5 ${
                  s.state === "done"
                    ? "bg-[var(--signal-blue)]"
                    : "bg-[var(--moon-200)]"
                }`}
                aria-hidden="true"
              />
            )}
            <span
              className={`relative z-[1] mt-0.5 w-6 h-6 shrink-0 rounded-full grid place-items-center ${
                s.state === "done"
                  ? "bg-[var(--signal-blue)] text-white"
                  : s.state === "now"
                    ? "bg-[var(--marigold-500)] ring-4 ring-[var(--lamp-100)]"
                    : s.state === "maybe"
                      ? "bg-white border-2 border-dashed border-[var(--ink-mute)]"
                      : "bg-white border-2 border-[var(--moon-200)]"
              }`}
            >
              {s.state === "done" && (
                <Check
                  className="w-3.5 h-3.5"
                  strokeWidth={3}
                  aria-hidden="true"
                />
              )}
            </span>
            <div
              className={`flex-1 rounded-xl px-3 py-2 ${s.state === "now" ? "bg-[var(--lamp-100)]" : ""}`}
            >
              <p
                className={`text-[13.5px] font-semibold ${s.state === "now" ? "" : s.state === "done" ? "" : "text-[var(--ink-soft)]"}`}
              >
                {s.name}
              </p>
              <p className="text-[12px] text-[var(--ink-mute)]">{s.note}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ChatPicture() {
  return (
    <div className="qh-ui w-full max-w-[360px] overflow-hidden">
      <div className="flex items-center gap-2.5 bg-[#0B5D4E] text-white px-4 py-3">
        <span className="w-8 h-8 rounded-full bg-white/20 grid place-items-center text-[12px] font-bold">
          RD
        </span>
        <div>
          <p className="text-[13.5px] font-semibold leading-tight">
            Rosebank Dental
          </p>
          <p className="text-[11px] text-white/75">
            Assistant, replies in seconds
          </p>
        </div>
      </div>
      <div className="bg-[#EFE9DF] p-3.5 flex flex-col gap-2 text-[12.5px] leading-[1.45]">
        <p className="self-end max-w-[82%] rounded-2xl rounded-tr-md bg-[#D9F7C7] px-3 py-2">
          Hi, can I see the dentist tomorrow morning?
        </p>
        <p className="self-start max-w-[86%] rounded-2xl rounded-tl-md bg-white px-3 py-2">
          Tomorrow has 09:15, 10:00 and 11:30 free. Which one suits you?
        </p>
        <p className="self-end rounded-2xl rounded-tr-md bg-[#D9F7C7] px-3 py-2">
          10:00 please
        </p>
        <div className="self-start max-w-[86%] rounded-2xl rounded-tl-md bg-white px-3 py-2">
          <p>Booked. Check-up, Thursday 10:00.</p>
          <div className="mt-2 rounded-xl bg-[var(--moon-50)] p-2.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-[var(--ink-mute)]">Your pass</p>
              <p className="qh-ticket text-[15px] font-semibold">D-008</p>
            </div>
            <span className="text-[11.5px] font-semibold text-[var(--signal-blue)]">
              Open pass
            </span>
          </div>
          <p className="mt-1.5 flex items-center justify-end gap-1 text-[10.5px] text-[var(--ink-mute)]">
            21:47{" "}
            <CheckCheck
              className="w-3.5 h-3.5 text-[#34A7E0]"
              aria-hidden="true"
            />
          </p>
        </div>
      </div>
    </div>
  );
}

function PaymentPicture() {
  const lines = [
    ["Consultation", "$45.00"],
    ["Blood panel", "$32.00"],
    ["Deposit paid online", "\u2212$15.00"],
  ];
  return (
    <div className="qh-ui w-full max-w-[370px] p-5">
      <div className="flex items-center justify-between">
        <p className="text-[14px] font-bold">
          Checkout{" "}
          <span className="qh-ticket font-semibold text-[var(--ink-mute)]">
            B-017
          </span>
        </p>
        <p className="qh-ticket text-[11.5px] text-[var(--ink-mute)]">
          INV-2041
        </p>
      </div>
      <ul className="mt-4 flex flex-col gap-2.5 text-[13px]">
        {lines.map(([label, amount]) => (
          <li key={label} className="flex items-center justify-between">
            <span className="text-[var(--ink-soft)]">{label}</span>
            <span className="qh-ticket font-medium">{amount}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 pt-4 border-t border-dashed border-[var(--moon-200)] flex items-end justify-between">
        <span className="text-[13px] font-semibold">Balance due</span>
        <span className="qh-ticket text-[28px] font-semibold leading-none">
          $62.00
        </span>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-1.5 text-[12px] font-semibold">
        <span className="h-9 grid place-items-center rounded-lg bg-[var(--night-900)] text-white">
          Card
        </span>
        <span className="h-9 grid place-items-center rounded-lg bg-[var(--moon-50)] text-[var(--ink-soft)]">
          Cash
        </span>
        <span className="h-9 grid place-items-center rounded-lg bg-[var(--moon-50)] text-[var(--ink-soft)]">
          Pay link
        </span>
      </div>
      <span className="mt-3 flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--signal-blue)] text-white text-[13px] font-semibold">
        <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Take $62.00 and
        finish visit
      </span>
      <p className="mt-2.5 text-center text-[11.5px] text-[var(--ink-mute)]">
        Invoice goes out by email and WhatsApp
      </p>
    </div>
  );
}

/* ---------- The tabbed section ---------- */

const TABS = [
  {
    id: "walk-ins",
    label: "Walk-ins",
    title: "Scan the poster. Join the line. Wait anywhere.",
    body: "People scan a QR code at the door and get a ticket in their phone browser. They watch their place move while your desk sees everyone in one list.",
    points: [
      "A ticket in about 15 seconds, with no app to download",
      "Live position and wait estimate on the customer\u2019s phone",
      "The lobby TV calls each ticket aloud, in two languages if you need",
    ],
    Picture: WalkInPicture,
  },
  {
    id: "bookings",
    label: "Bookings",
    title: "A booking page that carries your name, not ours.",
    body: "Customers pick a branch, a service and a time on a page under your own domain, then get a pass by WhatsApp or email.",
    points: [
      "Open times follow staff hours, breaks and holidays",
      "Take a deposit or full payment at the moment of booking",
      "Customers reschedule or cancel from the pass, without calling",
    ],
    Picture: BookingPicture,
  },
  {
    id: "journeys",
    label: "Journeys",
    title: "For visits with more than one stop.",
    body: "Draw the route once: check-in, triage, consultation, lab, checkout. Each handoff moves the customer to the next desk and tells them where to go.",
    points: [
      "Ten kinds of stop, from forms and orders to pickups and timed waits",
      "Routes can branch, so only some visitors go to the lab",
      "An alert when any stop runs past its time limit",
    ],
    Picture: JourneyPicture,
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    title: "A front desk that still answers at ten to ten at night.",
    body: "The WhatsApp assistant books appointments, checks people in, shares their place in line and sends payment links. Your team takes over a chat with one reply.",
    points: [
      "Works on the WhatsApp number your customers already have",
      "Reminders a day, two hours and a few minutes before",
      "Hands the conversation to a person when it should",
    ],
    Picture: ChatPicture,
  },
  {
    id: "payments",
    label: "Payments",
    title: "Get paid before, during or after the visit.",
    body: "Take deposits online and card or cash at the counter. Money settles into your own Stripe or Paystack account, and the invoice sends itself.",
    points: [
      "Deposits, cancellation fees and no-show fees you set per service",
      "Card, cash, bank transfer or a pay link sent to the phone",
      "Tax invoices numbered and sent automatically",
    ],
    Picture: PaymentPicture,
  },
] as const;

export default function ProductTabs() {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tab = TABS[active];

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (active + step + TABS.length) % TABS.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <section id="platform" className="qh-sheet qh-section scroll-mt-[72px]">
      <div className="qm-container">
        <div className="max-w-[820px]">
          <h2 className="qh-display qh-h2">
            One calm system, from the front door to the receipt.
          </h2>
          <p className="qh-lede mt-5">
            Most front desks juggle a booking tool, a paper list, a card machine
            and a phone that never stops. Qmova puts all of it on one live
            screen.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="What Qmova handles"
          onKeyDown={onKeyDown}
          className="mt-9 md:mt-11 -mx-6 px-6 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={i === active}
              aria-controls={`panel-${t.id}`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              className="qh-tab border border-transparent aria-[selected=false]:border-[var(--moon-200)] aria-[selected=false]:bg-white"
            >
              {t.label}
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          id={`panel-${tab.id}`}
          aria-labelledby={`tab-${tab.id}`}
          className="qh-stage mt-5 text-white"
        >
          <div
            key={tab.id}
            className="qh-panel-in grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr] gap-10 lg:gap-6 items-center p-7 sm:p-10 lg:p-14 lg:min-h-[560px]"
          >
            <div className="max-w-[460px]">
              <h3 className="qh-display qh-h3">{tab.title}</h3>
              <p className="mt-4 text-[15.5px] leading-[1.62] text-[var(--sky-300)]">
                {tab.body}
              </p>
              <ul className="mt-6 flex flex-col gap-3">
                {tab.points.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-3 text-[14.5px] leading-[1.5] text-white/90"
                  >
                    <span className="mt-0.5 w-5 h-5 shrink-0 rounded-full bg-[var(--marigold-500)] text-[var(--night-950)] grid place-items-center">
                      <Check
                        className="w-3 h-3"
                        strokeWidth={3.2}
                        aria-hidden="true"
                      />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
              <Link
                href="/features"
                className="qh-link inline-block mt-7 text-[14.5px]"
              >
                See every feature
              </Link>
            </div>
            <div
              className="flex justify-center lg:justify-end"
              aria-hidden="true"
            >
              <tab.Picture />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
