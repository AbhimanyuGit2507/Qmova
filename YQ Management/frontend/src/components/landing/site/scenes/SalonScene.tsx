import React, { useState } from "react";

const HOUR = 62;
const START = 9;
const END = 15;

interface Slot {
  chair: number;
  from: number;
  hours: number;
  who: string;
  what: string;
  kind: "booked" | "walkin" | "timer" | "new" | "open";
}

const BASE: Slot[] = [
  { chair: 0, from: 9, hours: 1, who: "Lindiwe", what: "Cut", kind: "booked" },
  { chair: 0, from: 10, hours: 1, who: "Lerato", what: "Colour", kind: "booked" },
  { chair: 0, from: 11, hours: 0.75, who: "Timer", what: "Colour sets", kind: "timer" },
  { chair: 0, from: 11.75, hours: 0.75, who: "Lerato", what: "Finish", kind: "booked" },
  { chair: 1, from: 9.5, hours: 0.75, who: "Sipho", what: "Fade", kind: "walkin" },
  { chair: 1, from: 10.25, hours: 0.75, who: "Daniel", what: "Beard", kind: "booked" },
  { chair: 2, from: 9, hours: 1.5, who: "Amira", what: "Braids", kind: "booked" },
  { chair: 2, from: 13, hours: 1.5, who: "Chloe", what: "Highlights", kind: "booked" },
];

const STEPS = [
  {
    act: "A client books online",
    say: "Saturday, 11:10. There is room in two chairs.",
  },
  {
    act: "A walk-in scans the mirror",
    say: "Naledi picked Thandi at 13:00 and paid a R150 deposit. You didn't touch the phone.",
  },
  {
    act: "Chloe cancels",
    say: "Kabelo scanned the code. He sees \u201c1 ahead, about 40 minutes\u201d and goes for coffee.",
  },
  {
    act: "The waitlist answers",
    say: "Chloe cancelled in time, so her deposit goes back. The slot is offered to Fatima on the waitlist.",
  },
  {
    act: "Start the day again",
    say: "Fatima took it. Zanele's afternoon is full again.",
  },
];

const LOOK: Record<Slot["kind"], string> = {
  booked: "bg-[#F3F1E6] text-[#12382E]",
  walkin: "bg-[#C9A24D] text-[#1C1503]",
  timer: "bg-[repeating-linear-gradient(135deg,#2B5A4C_0_8px,#234C40_8px_16px)] text-[#F3F1E6]",
  new: "bg-white text-[#12382E] ring-[3px] ring-[#C9A24D]",
  open: "border-2 border-dashed border-[#C9A24D] text-[#F3F1E6]",
};

/** Saturday's diary by chair. Each press is something that happens without the owner. */
export default function SalonScene() {
  const [step, setStep] = useState(0);
  const slots = BASE.filter((s) => !(s.who === "Chloe" && step >= 3));
  if (step >= 1) slots.push({ chair: 0, from: 13, hours: 1, who: "Naledi", what: "Paid R150", kind: step === 1 ? "new" : "booked" });
  if (step >= 2) slots.push({ chair: 1, from: 11.75, hours: 0.75, who: "Kabelo", what: "Walk-in", kind: step === 2 ? "new" : "walkin" });
  if (step === 3) slots.push({ chair: 2, from: 13, hours: 1.5, who: "Free again", what: "Offered to Fatima", kind: "open" });
  if (step >= 4) slots.push({ chair: 2, from: 13, hours: 1.5, who: "Fatima", what: "Waitlist", kind: "new" });
  const hours = Array.from({ length: END - START }, (_, n) => START + n);

  return (
    <div className="text-[#F3F1E6]">
      <div className="rounded-[14px] bg-[#0C2A22] p-3 sm:p-5">
        <div className="grid grid-cols-[42px_1fr_1fr_1fr] gap-x-2 text-[14.5px] font-semibold pb-3">
          <span className="text-[12.5px] self-end">Sat</span>
          {["Thandi", "Marco", "Zanele"].map((n) => (
            <span key={n} className="flex items-center gap-2 min-w-0">
              <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" fill="none" stroke="#C9A24D" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M9 3h9M8 6h11v9H8zM5 15h17M7 15v4h13v-4M13.5 19v5M8 25h11" />
              </svg>
              {n}
            </span>
          ))}
        </div>
        <div className="relative" style={{ height: HOUR * (END - START) }}>
          {hours.map((h, n) => (
            <div key={h} className="absolute inset-x-0 border-t border-white/14 text-[12.5px] pt-1" style={{ top: n * HOUR }}>
              {h}:00
            </div>
          ))}
          <div className="absolute inset-y-0 left-[50px] right-0">
            <ul>
              {slots.map((s) => (
                <li
                  key={`${s.who}-${s.what}-${s.from}`}
                  className={`absolute rounded-[8px] px-1.5 min-[360px]:px-2 sm:px-2.5 py-1 leading-[1.25] overflow-hidden ${LOOK[s.kind]} ${s.kind === "new" || s.kind === "open" ? "iv-pop" : ""}`}
                  style={{
                    left: `calc(${(s.chair * 100) / 3}% + 2px)`,
                    width: "calc(33.33% - 6px)",
                    top: (s.from - START) * HOUR + 2,
                    height: s.hours * HOUR - 4,
                  }}
                >
                  <span className="block text-[13.5px] font-bold truncate">{s.who}</span>
                  <span className={`block text-[11.5px] min-[360px]:text-[12.5px] ${s.hours > 1 ? "" : "truncate"}`}>{s.what}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 sm:gap-6 items-center">
        <button type="button" className="iv-act" style={{ "--iv-act": "#C9A24D", "--iv-act-ink": "#1C1503" } as React.CSSProperties} onClick={() => setStep((step + 1) % STEPS.length)}>
          {STEPS[step].act}
        </button>
        <p aria-live="polite" className="text-[15.5px] leading-[1.5] sm:min-h-[70px] sm:flex sm:items-center">
          {STEPS[step].say}
        </p>
      </div>
    </div>
  );
}
