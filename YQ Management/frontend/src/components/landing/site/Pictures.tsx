import React, { useId, useState } from "react";
import { Check, CheckCheck, Lock, QrCode, ShieldCheck } from "lucide-react";

/*
 * Product pictures drawn in HTML, so they stay sharp, weigh almost nothing
 * and can use each industry's own names. They are illustrations of the
 * product, not screenshots: every name and number in them is an example.
 */

export interface Demo {
  business: string;
  service: string;
  staff: string;
  customer: string;
  ticket: string;
  point: string;
  wait: string;
  ahead: number;
  deposit: string;
  rows: { id: string; who: string; note: string }[];
  chat: { from: "customer" | "business" | "system"; text: string }[];
  timeline: string[];
  /** A later step that opens days after the first visit, if the industry has one. */
  laterStep?: string;
}

export type PictureKey =
  | "queue"
  | "calendar"
  | "tracker"
  | "chat"
  | "payment"
  | "lobby"
  | "desk"
  | "qr"
  | "seat"
  | "wristband"
  | "scanner"
  | "jobcard"
  | "counter"
  | "analytics"
  | "security";

export function Phone({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`qh-ui shrink-0 w-[236px] sm:w-[252px] !rounded-[32px] p-2 ${className}`}>
      <div className="rounded-[25px] bg-[var(--moon-50)] px-4 pt-5 pb-4">{children}</div>
    </div>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`qh-ui p-4 ${className}`}>{children}</div>;
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-[12px] font-semibold text-[var(--ink-soft)]">{children}</p>;
}

/* ---------- Queue: booked and walk-in in one list, plus the customer's phone ---------- */

export function QueuePicture({ demo }: { demo: Demo }) {
  return (
    <div className="@container w-full flex items-end justify-center">
      <Phone>
        <p className="text-[11.5px] text-[var(--ink-mute)]">{demo.business}</p>
        <p className="mt-4 text-[12px] font-semibold text-[var(--ink-soft)]">Your place</p>
        <p className="qh-ticket text-[42px] font-semibold leading-none mt-1">{demo.ticket}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white p-2.5">
            <p className="text-[11px] text-[var(--ink-mute)]">Ahead of you</p>
            <p className="text-[19px] font-bold leading-tight">{demo.ahead}</p>
          </div>
          <div className="rounded-xl bg-white p-2.5">
            <p className="text-[11px] text-[var(--ink-mute)]">Wait</p>
            <p className="text-[16px] font-bold leading-tight">{demo.wait}</p>
          </div>
        </div>
        <p className="mt-4 rounded-xl bg-[var(--signal-100)] p-3 text-[12px] leading-[1.45] text-[var(--night-900)]">
          We&rsquo;ll message you before your turn. Step out if you like.
        </p>
      </Phone>
      <Card className="hidden @min-[530px]:block w-[304px] -ml-8 mb-7 relative">
        <Label>Front desk, today</Label>
        <ul className="mt-2 flex flex-col">
          {demo.rows.map((row, i) => (
            <li
              key={row.id}
              className={`flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-lg ${
                i === demo.rows.length - 1 ? "bg-[var(--signal-100)]" : ""
              }`}
            >
              <span className="qh-ticket text-[13.5px] font-semibold whitespace-nowrap shrink-0">{row.id}</span>
              <span className="text-[12px] text-[var(--ink-soft)] flex-1 whitespace-nowrap truncate">{row.who}</span>
              <span className="text-[11.5px] text-[var(--ink-mute)] whitespace-nowrap shrink-0">{row.note}</span>
            </li>
          ))}
        </ul>
        <span className="mt-2 flex h-9 items-center justify-center rounded-full bg-[var(--signal-500)] text-[var(--night-950)] text-[12.5px] font-semibold">
          Call next
        </span>
      </Card>
    </div>
  );
}

/* ---------- Booking calendar ---------- */

export function CalendarPicture({ demo }: { demo: Demo }) {
  const days = [
    ["Mon", "13"],
    ["Tue", "14"],
    ["Wed", "15"],
    ["Thu", "16"],
    ["Fri", "17"],
  ];
  const slots = ["09:00", "09:30", "10:30", "11:00", "14:30", "15:00"];
  return (
    <div className="flex justify-center">
      <Phone>
        <p className="text-[11.5px] text-[var(--ink-mute)]">{demo.business}</p>
        <p className="mt-3 text-[15px] font-bold leading-tight">{demo.service}</p>
        <p className="text-[12px] text-[var(--ink-soft)]">with {demo.staff}</p>
        <div className="mt-4 grid grid-cols-5 gap-1.5">
          {days.map(([d, n], i) => (
            <span
              key={d}
              className={`rounded-xl py-2 text-center ${i === 1 ? "bg-[var(--night-900)] text-white" : "bg-white"}`}
            >
              <span className="block text-[10px] opacity-70">{d}</span>
              <span className="block text-[14px] font-bold">{n}</span>
            </span>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          {slots.map((s, i) => (
            <span
              key={s}
              className={`rounded-lg py-2 text-center text-[12px] font-semibold ${
                i === 4 ? "bg-[var(--signal-500)] text-[var(--night-950)]" : i === 1 ? "bg-white text-[var(--ink-mute)] line-through" : "bg-white"
              }`}
            >
              {s}
            </span>
          ))}
        </div>
        <p className="mt-4 text-[11.5px] text-[var(--ink-soft)]">Deposit {demo.deposit}, refundable up to 24 hours before.</p>
        <span className="mt-3 flex h-10 items-center justify-center rounded-full bg-[var(--night-900)] text-white text-[12.5px] font-semibold">
          Book 14:30
        </span>
      </Phone>
    </div>
  );
}

/* ---------- Journey tracker on the customer's phone ---------- */

export function TrackerPicture({ demo, stages, current = 2 }: { demo: Demo; stages: string[]; current?: number }) {
  const list = stages.slice(0, 6);
  return (
    <div className="flex justify-center">
      <Phone>
        <p className="text-[11.5px] text-[var(--ink-mute)]">{demo.business}</p>
        <p className="mt-3 text-[15px] font-bold leading-tight">{demo.customer}</p>
        <ol className="mt-4 flex flex-col">
          {list.map((s, i) => {
            const done = i < current;
            const now = i === current;
            return (
              <li key={s} className="flex gap-3">
                <span className="flex flex-col items-center">
                  <span
                    className={`w-5 h-5 rounded-full grid place-items-center text-[10px] ${
                      done
                        ? "bg-[var(--night-900)] text-white"
                        : now
                          ? "bg-[var(--signal-500)] text-[var(--night-950)]"
                          : "bg-white border border-[var(--moon-200)]"
                    }`}
                  >
                    {done ? <Check className="w-3 h-3" aria-hidden="true" /> : null}
                  </span>
                  {i < list.length - 1 && <span className="w-px flex-1 min-h-3 bg-[var(--moon-200)]" />}
                </span>
                <span className="pb-3">
                  <span className={`block text-[12.5px] leading-5 ${now ? "font-bold" : "text-[var(--ink-soft)]"}`}>{s}</span>
                  {now && <span className="block text-[11px] text-[var(--ink-mute)]">Please go to {demo.point}</span>}
                </span>
              </li>
            );
          })}
        </ol>
        {demo.laterStep && (
          <p className="mt-1 rounded-xl bg-white p-2.5 text-[11.5px] text-[var(--ink-soft)]">
            <Lock className="inline w-3 h-3 mr-1 -mt-0.5" aria-hidden="true" />
            {demo.laterStep}
          </p>
        )}
      </Phone>
    </div>
  );
}

/* ---------- WhatsApp conversation with the actions the assistant took ---------- */

export function ChatPicture({ demo }: { demo: Demo }) {
  return (
    <div className="flex justify-center">
      <div className="qh-ui w-[300px] overflow-hidden !rounded-[28px]">
        <div className="bg-[#0B5D4B] text-white px-4 py-3">
          <p className="text-[13px] font-bold">{demo.business}</p>
          <p className="text-[11px] text-white/70">WhatsApp</p>
        </div>
        <div className="bg-[#EFE7DD] px-3 py-4 flex flex-col gap-2 min-h-[300px]">
          {demo.chat.map((m, i) =>
            m.from === "system" ? (
              <span
                key={i}
                className="self-center rounded-full bg-white/80 px-3 py-1 text-[10.5px] font-semibold text-[var(--ink-soft)]"
              >
                {m.text}
              </span>
            ) : (
              <span
                key={i}
                className={`max-w-[82%] rounded-2xl px-3 py-2 text-[12.5px] leading-[1.4] ${
                  m.from === "customer" ? "self-end bg-[#D8FDD2]" : "self-start bg-white"
                }`}
              >
                {m.text}
                {m.from === "customer" && <CheckCheck className="inline w-3.5 h-3.5 ml-1 text-[#34B7F1]" aria-hidden="true" />}
              </span>
            ),
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Payment timeline ---------- */

export function PaymentPicture({ demo }: { demo: Demo }) {
  return (
    <Card className="w-full max-w-[520px] mx-auto">
      <Label>{demo.customer}, {demo.service}</Label>
      <ol className="mt-4 grid gap-3">
        {demo.timeline.map((t, i) => (
          <li key={t} className="flex items-center gap-3">
            <span
              className={`w-7 h-7 shrink-0 rounded-full grid place-items-center text-[11px] font-bold ${
                i === 0 ? "bg-[var(--signal-500)] text-[var(--night-950)]" : "bg-[var(--moon-50)] text-[var(--ink-soft)]"
              }`}
            >
              {i + 1}
            </span>
            <span className="text-[13.5px] text-[var(--ink)]">{t}</span>
          </li>
        ))}
      </ol>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11.5px] font-semibold">
        <span className="rounded-lg bg-[var(--moon-50)] py-2">Card</span>
        <span className="rounded-lg bg-[var(--moon-50)] py-2">Pay at the desk</span>
        <span className="rounded-lg bg-[var(--moon-50)] py-2">EFT with slip</span>
      </div>
    </Card>
  );
}

/* ---------- Lobby screen with the three privacy modes (interactive) ---------- */

const MODES = [
  { id: "full", label: "Full name" },
  { id: "initials", label: "Initials" },
  { id: "ticket", label: "Ticket only" },
] as const;

export function LobbyPicture({ demo, defaultMode = "ticket" }: { demo: Demo; defaultMode?: (typeof MODES)[number]["id"] }) {
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>(defaultMode);
  const id = useId();
  const initials = demo.customer
    .split(" ")
    .map((w) => w[0])
    .join(". ")
    .concat(".");
  const name = mode === "full" ? demo.customer : mode === "initials" ? initials : null;
  return (
    <div className="w-full max-w-[560px] mx-auto">
      <div className="rounded-[18px] border-[10px] border-[#111A22] bg-[var(--night-900)] text-white p-5 shadow-[0_30px_60px_-30px_rgba(5,8,20,0.8)]">
        <div className="flex items-center justify-between text-[12px] text-[var(--sky-300)]">
          <span>{demo.business}</span>
          <span className="qh-ticket">10:42</span>
        </div>
        <p className="mt-5 text-[13px] text-[var(--sky-300)]">Now serving</p>
        <div className="mt-1 flex items-end justify-between gap-4">
          <span>
            <span className="qh-ticket block whitespace-nowrap text-[40px] sm:text-[54px] font-semibold leading-none">{demo.ticket}</span>
            <span className="block mt-1 h-5 text-[15px]" aria-live="polite">
              {name}
            </span>
          </span>
          <span className="rounded-full bg-[var(--signal-500)] text-[var(--night-950)] px-3 py-1.5 text-[14px] font-bold">
            {demo.point}
          </span>
        </div>
        <ul className="mt-5 grid grid-cols-3 gap-2 text-[12px]">
          {demo.rows.slice(0, 3).map((r) => (
            <li key={r.id} className="rounded-lg bg-white/8 px-2.5 py-2">
              <span className="qh-ticket font-semibold">{r.id}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="radiogroup" aria-labelledby={`${id}-l`}>
        <span id={`${id}-l`} className="w-full sm:w-auto text-[13px] font-semibold text-[var(--sky-300)] mr-1">
          What the screen shows:
        </span>
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => setMode(m.id)}
            className="qh-tab !h-11 border border-[var(--moon-200)] bg-white aria-[checked=true]:!bg-[var(--night-900)] aria-[checked=true]:!text-white aria-[checked=true]:border-transparent"
          >
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- Staff desk ---------- */

export function DeskPicture({ demo }: { demo: Demo }) {
  return (
    <Card className="w-full max-w-[520px] mx-auto">
      <div className="flex items-center justify-between">
        <Label>{demo.staff}, {demo.point}</Label>
        <span className="text-[11px] text-[var(--ink-mute)]">Only your list</span>
      </div>
      <div className="mt-3 rounded-xl bg-[var(--night-900)] text-white p-4">
        <p className="text-[11px] text-[var(--sky-300)]">With you now</p>
        <p className="mt-0.5 text-[17px] font-bold">{demo.customer}</p>
        <p className="text-[12px] text-[var(--sky-300)]">
          <span className="qh-ticket">{demo.ticket}</span>, {demo.service}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-[12px] font-semibold text-center">
          <span className="rounded-full bg-white/12 py-2">Call</span>
          <span className="rounded-full bg-white/12 py-2">Start</span>
          <span className="rounded-full bg-[var(--signal-500)] text-[var(--night-950)] py-2">Done</span>
        </div>
      </div>
      <ul className="mt-2">
        {demo.rows.slice(0, 3).map((r) => (
          <li key={r.id} className="flex items-center gap-3 px-2 py-2.5 border-b border-[var(--moon-100)] last:border-0">
            <span className="qh-ticket text-[13px] font-semibold">{r.id}</span>
            <span className="text-[12.5px] text-[var(--ink-soft)] flex-1">{r.who}</span>
            <span className="text-[11.5px] text-[var(--ink-mute)]">{r.note}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- QR poster at the door ---------- */

export function QrPicture({ demo }: { demo: Demo }) {
  return (
    <div className="flex items-end justify-center gap-0">
      <div className="qh-ui w-[220px] p-6 text-center !rounded-[10px] rotate-[-2deg]">
        <p className="text-[11px] text-[var(--ink-mute)]">{demo.business}</p>
        <p className="qh-display text-[21px] leading-[1.12] mt-2">Scan to join the line</p>
        <div className="mx-auto mt-4 w-[120px] h-[120px] rounded-xl bg-[var(--night-900)] grid place-items-center">
          <QrCode className="w-20 h-20 text-white" strokeWidth={1.25} aria-hidden="true" />
        </div>
        <p className="mt-4 text-[11px] text-[var(--ink-soft)]">No app. Your phone&rsquo;s camera is enough.</p>
      </div>
      <Phone className="-ml-10 mb-[-18px] scale-[0.86] origin-bottom-left">
        <p className="text-[11.5px] text-[var(--ink-mute)]">{demo.business}</p>
        <p className="mt-3 text-[14px] font-bold">Join the line</p>
        <div className="mt-3 rounded-xl bg-white p-3 text-[12px] text-[var(--ink-mute)]">Your name</div>
        <div className="mt-2 rounded-xl bg-white p-3 text-[12px] text-[var(--ink-mute)]">WhatsApp number</div>
        <span className="mt-3 flex h-10 items-center justify-center rounded-full bg-[var(--signal-500)] text-[var(--night-950)] text-[12.5px] font-bold">
          Join, {demo.ahead} ahead
        </span>
      </Phone>
    </div>
  );
}

/* ---------- The banner at a wedding, and what a guest sees ---------- */

export function SeatPicture() {
  return (
    <div className="@container w-full flex items-end justify-center">
      <div className="qh-ui hidden @min-[430px]:block w-[210px] p-6 text-center !rounded-[10px] rotate-[-2deg]">
        <p className="text-[12px] text-[var(--ink-soft)]">Priya and Ravi</p>
        <p className="qh-display text-[21px] leading-[1.12] mt-2">Find your seat</p>
        <div className="mx-auto mt-4 w-[120px] h-[120px] rounded-xl bg-[var(--night-900)] grid place-items-center">
          <QrCode className="w-20 h-20 text-white" strokeWidth={1.25} aria-hidden="true" />
        </div>
        <p className="mt-4 text-[12px] text-[var(--ink-soft)]">Scan the code and type your name.</p>
      </div>
      <Phone className="@min-[430px]:-ml-6 relative">
        <p className="text-[12px] text-[var(--ink-soft)]">Priya and Ravi</p>
        <div className="mt-3 rounded-xl bg-white p-3 text-[13px]">Anaya Patel</div>
        <div className="mt-3 rounded-xl bg-[var(--night-900)] text-white p-4 text-center">
          <p className="text-[12px] text-[var(--sky-300)]">You sit at</p>
          <p className="text-[30px] font-bold leading-tight">Table 7</p>
          <p className="text-[12px] text-[var(--sky-300)]">Left of the stage</p>
        </div>
        <p className="mt-4 text-[12px] font-semibold text-[var(--ink-soft)]">Your family</p>
        <ul className="mt-1 text-[13px]">
          {["Meera Patel", "Kiran Patel"].map((name) => (
            <li key={name} className="flex justify-between py-1.5">
              {name}
              <span className="text-[var(--ink-soft)]">Table 7</span>
            </li>
          ))}
        </ul>
      </Phone>
    </div>
  );
}

/* ---------- Event wristband and its allowances ---------- */

export function WristbandPicture({ demo }: { demo: Demo }) {
  const items = [
    { name: "Entry", used: "1 of 1", done: true },
    { name: "Dinner", used: "1 of 1", done: true },
    { name: "Drinks", used: "2 of 3", done: false },
    { name: "Gift bag", used: "Collected 20:14", done: true },
  ];
  return (
    <Card className="w-full max-w-[520px] mx-auto">
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 rounded-xl bg-[var(--night-900)] grid place-items-center shrink-0">
          <QrCode className="w-10 h-10 text-white" strokeWidth={1.25} aria-hidden="true" />
        </div>
        <div>
          <p className="text-[16px] font-bold">{demo.customer}</p>
          <p className="text-[12.5px] text-[var(--ink-soft)]">
            Table 14, <span className="qh-ticket">{demo.ticket}</span>
          </p>
        </div>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-2">
        {items.map((it) => (
          <li key={it.name} className="rounded-xl bg-[var(--moon-50)] p-3">
            <p className="text-[12px] text-[var(--ink-mute)]">{it.name}</p>
            <p className={`text-[13.5px] font-bold ${it.done ? "" : "text-[var(--qi-accent-ink)]"}`}>{it.used}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 rounded-xl bg-[var(--signal-100)] p-3 text-[12px] text-[var(--night-900)]">
        Scanned again at the gift table: &ldquo;Already collected at 20:14.&rdquo;
      </p>
    </Card>
  );
}

/* ---------- A phone used as a door scanner, and what each gate has done ---------- */

export function ScannerPicture({ demo }: { demo: Demo }) {
  const gates = [
    ["Gate A", "231 in"],
    ["Gate B", "181 in"],
    ["Buffet", "384 dinners"],
  ];
  return (
    <div className="flex items-end justify-center">
      <div className="shrink-0 w-[236px] sm:w-[252px] rounded-[32px] bg-[#0A1016] p-2">
        <div className="rounded-[25px] overflow-hidden bg-[#1C2A34] text-white">
          <p className="px-4 pt-4 text-[12px] text-white/75">{demo.staff}, scanning</p>
          <div className="relative mx-auto my-5 w-[136px] h-[136px] grid place-items-center">
            {["left-0 top-0 border-l-4 border-t-4", "right-0 top-0 border-r-4 border-t-4", "left-0 bottom-0 border-l-4 border-b-4", "right-0 bottom-0 border-r-4 border-b-4"].map((c) => (
              <span key={c} className={`absolute w-7 h-7 border-[var(--signal-500)] ${c}`} aria-hidden="true" />
            ))}
            <span className="rounded-lg bg-white p-2 text-[#14181C]">
              <QrCode className="w-[84px] h-[84px]" strokeWidth={1.25} aria-hidden="true" />
            </span>
          </div>
          <div className="bg-[#BFF0CB] text-[#06331A] px-4 py-4">
            <p className="text-[13px] font-semibold">Let in</p>
            <p className="text-[19px] font-bold leading-tight">{demo.customer}</p>
            <p className="mt-0.5 text-[13px]">Table 14, first scan</p>
          </div>
        </div>
      </div>
      <Card className="hidden sm:block w-[230px] -ml-7 mb-8 relative">
        <Label>So far tonight</Label>
        <ul className="mt-1">
          {gates.map(([g, n]) => (
            <li key={g} className="flex justify-between py-2.5 text-[13.5px] border-b border-[var(--moon-100)] last:border-0">
              <span className="font-semibold">{g}</span>
              <span className="text-[var(--ink-soft)]">{n}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/* ---------- Workshop job card ---------- */

export function JobCardPicture({ demo, stages }: { demo: Demo; stages: string[] }) {
  return (
    <Card className="w-full max-w-[520px] mx-auto relative overflow-hidden">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="qh-ticket text-[12px] text-[var(--ink-mute)]">{demo.ticket}</p>
          <p className="text-[17px] font-bold mt-0.5">{demo.service}</p>
          <p className="text-[12.5px] text-[var(--ink-soft)]">{demo.customer}</p>
        </div>
        <span className="rotate-[-6deg] rounded-md border-2 border-[var(--qi-accent-ink)] px-2.5 py-1 text-[13px] font-bold text-[var(--qi-accent-ink)]">
          Ready for collection
        </span>
      </div>
      <ol className="mt-5 grid grid-cols-5 gap-1.5">
        {stages.slice(-5).map((s, i) => (
          <li key={s}>
            <span className={`block h-1.5 rounded-full ${i < 4 ? "bg-[var(--night-900)]" : "bg-[var(--signal-500)]"}`} />
            <span className="block mt-1.5 text-[10.5px] leading-[1.25] text-[var(--ink-soft)]">{s}</span>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex items-center justify-between rounded-xl bg-[var(--moon-50)] p-3">
        <span className="text-[12.5px] text-[var(--ink-soft)]">Payment link sent on WhatsApp</span>
        <span className="text-[12.5px] font-bold">{demo.deposit}</span>
      </div>
    </Card>
  );
}

/* ---------- Counter board ---------- */

export function CounterPicture({ demo }: { demo: Demo }) {
  return (
    <div className="w-full max-w-[560px] mx-auto rounded-[18px] border-[10px] border-[#111A22] bg-[var(--night-900)] text-white p-5">
      <p className="text-[12px] text-[var(--sky-300)]">{demo.business}</p>
      <ul className="mt-3 grid gap-2">
        {demo.rows.slice(0, 4).map((r, i) => (
          <li
            key={r.id}
            className={`flex items-center justify-between rounded-xl px-4 py-3 ${i === 0 ? "bg-[var(--signal-500)] text-[var(--night-950)]" : "bg-white/8"}`}
          >
            <span className="qh-ticket text-[28px] font-semibold leading-none">{r.id}</span>
            <span className="text-[13px] font-semibold opacity-80">{r.who}</span>
            <span className="text-[15px] font-bold">{r.note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Analytics card ---------- */

export function AnalyticsPicture() {
  const bars = [22, 38, 64, 82, 58, 44, 71, 90, 66, 40, 28];
  return (
    <Card className="w-full max-w-[520px] mx-auto">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Average wait", "14 min"],
          ["Average service", "9 min"],
          ["Left before turn", "3"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-[var(--moon-50)] p-3">
            <p className="text-[11px] text-[var(--ink-mute)]">{k}</p>
            <p className="text-[18px] font-bold">{v}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[12px] font-semibold text-[var(--ink-soft)]">Arrivals by hour</p>
      <div className="mt-2 flex items-end gap-1.5 h-[110px]" aria-hidden="true">
        {bars.map((h, i) => (
          <span key={i} className="flex-1 rounded-t-md bg-[var(--qi-accent-ink)]" style={{ height: `${h}%`, opacity: 0.35 + h / 160 }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-[var(--ink-mute)]">
        <span>08:00</span>
        <span>13:00</span>
        <span>18:00</span>
      </div>
      <p className="mt-3 text-[11px] text-[var(--ink-mute)]">Example figures.</p>
    </Card>
  );
}

/* ---------- Security controls ---------- */

export function SecurityPicture() {
  const items = ["Single sign-on", "Roles by branch", "Audit log", "Data kept apart per business"];
  return (
    <Card className="w-full max-w-[480px] mx-auto">
      <div className="flex items-center gap-3">
        <span className="w-12 h-12 rounded-2xl bg-[var(--night-900)] text-[var(--signal-400)] grid place-items-center">
          <ShieldCheck className="w-6 h-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="text-[15px] font-bold">What your security team will ask about</p>
      </div>
      <ul className="mt-4 grid gap-2">
        {items.map((it) => (
          <li key={it} className="flex items-center gap-3 rounded-xl bg-[var(--moon-50)] px-3 py-3 text-[13.5px]">
            <Check className="w-4 h-4 text-[var(--qi-accent-ink)]" aria-hidden="true" />
            {it}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Picture({ k, demo, stages }: { k: PictureKey; demo: Demo; stages: string[] }) {
  switch (k) {
    case "queue":
      return <QueuePicture demo={demo} />;
    case "calendar":
      return <CalendarPicture demo={demo} />;
    case "tracker":
      return <TrackerPicture demo={demo} stages={stages} />;
    case "chat":
      return <ChatPicture demo={demo} />;
    case "payment":
      return <PaymentPicture demo={demo} />;
    case "lobby":
      return <LobbyPicture demo={demo} />;
    case "desk":
      return <DeskPicture demo={demo} />;
    case "qr":
      return <QrPicture demo={demo} />;
    case "seat":
      return <SeatPicture />;
    case "wristband":
      return <WristbandPicture demo={demo} />;
    case "scanner":
      return <ScannerPicture demo={demo} />;
    case "jobcard":
      return <JobCardPicture demo={demo} stages={stages} />;
    case "counter":
      return <CounterPicture demo={demo} />;
    case "analytics":
      return <AnalyticsPicture />;
    case "security":
      return <SecurityPicture />;
  }
}
