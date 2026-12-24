import React, { useState } from "react";
import { Check } from "lucide-react";

type Msg = { from: "shop" | "customer"; text: string };

const STAGES: { name: string; who: string; act: string; msgs: Msg[] }[] = [
  { name: "Drop-off", who: "Front desk", act: "Done, send to diagnosis", msgs: [{ from: "shop", text: "We have your Polo. Job 2231. We'll message you with the quote." }] },
  {
    name: "Diagnosis",
    who: "Pieter",
    act: "Done, send the quote",
    msgs: [
      { from: "shop", text: "Quote: R3 480 for the service and front brake pads. Shall we go ahead?" },
      { from: "customer", text: "Yes please, go ahead" },
    ],
  },
  { name: "Repair", who: "Bay 2", act: "Done, send to the foreman", msgs: [{ from: "shop", text: "The work is finished. The foreman is checking it now." }] },
  { name: "Quality check", who: "Foreman", act: "Done, ready to collect", msgs: [{ from: "shop", text: "Your Polo is ready. Pay here and pick up the keys until 17:30." }] },
  { name: "Ready", who: "Front desk", act: "Take the next car", msgs: [] },
];

/** The visitor is the mechanic: every Done moves the card and tells the customer. */
export default function RepairScene() {
  const [at, setAt] = useState(1);
  const msgs = STAGES.slice(0, at).flatMap((s) => s.msgs);
  const shown = msgs.slice(-4);
  const done = at === STAGES.length - 1;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[1.12fr_0.88fr] gap-6 items-start">
      {/* Job card on a clipboard */}
      <div className="relative bg-[#1D1B16] rounded-[16px] p-3 pt-8 sm:rotate-[-1.2deg]">
        <span className="absolute left-1/2 -translate-x-1/2 -top-3 w-28 h-9 rounded-[8px] bg-[#8A8F94] border-b-4 border-[#5D6267]" aria-hidden="true" />
        <div className="bg-white rounded-[6px] p-5">
          <div className="flex items-end justify-between gap-4 pb-3 border-b-2 border-[#1D1B16]">
            <div>
              <p className="font-[family-name:var(--iv-face)] font-bold text-[38px] leading-none">Job 2231</p>
              <p className="mt-1.5 text-[15.5px] font-semibold">Polo, major service</p>
            </div>
            <p className="text-[15px] text-right">
              J. van Wyk
              <span className="block">CA 482 910</span>
            </p>
          </div>
          <ol className="mt-1">
            {STAGES.map((s, n) => (
              <li key={s.name} aria-current={n === at ? "step" : undefined} className={`flex items-center gap-3 min-h-[46px] px-2 -mx-2 border-b border-[#1D1B16]/12 last:border-0 ${n === at ? "bg-[#FFD02B]" : ""}`}>
                <span className={`w-6 h-6 shrink-0 border-2 border-[#1D1B16] grid place-items-center ${n < at || (done && n === at) ? "bg-[#1D1B16] text-white" : "bg-white"}`}>
                  {(n < at || (done && n === at)) && <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />}
                </span>
                <span className="flex-1 text-[16.5px] font-bold">{s.name}</span>
                <span className="text-[14.5px]">{s.who}</span>
              </li>
            ))}
          </ol>
          <button type="button" className="iv-act w-full mt-4 !min-h-[54px] !text-[17px]" onClick={() => setAt(done ? 0 : at + 1)}>
            {STAGES[at].act}
          </button>
        </div>
      </div>

      {/* The customer's chat */}
      <div className="rounded-[28px] bg-[#0A1016] p-2.5">
        <div className="rounded-[20px] overflow-hidden bg-[#EFE7DD]">
          <div className="bg-[#0B5D4B] text-white px-4 py-3">
            <p className="text-[15px] font-bold">Northside Motors</p>
            <p className="text-[13px]">WhatsApp, on the customer&rsquo;s phone</p>
          </div>
          <ul aria-live="polite" className="px-3 py-4 min-h-[250px] sm:min-h-[356px] flex flex-col justify-end gap-2.5">
            {shown.length === 0 && <li className="m-auto text-[14px] text-[#46505A]">No messages yet</li>}
            {shown.map((m) => (
              <li key={m.text} className={`iv-pop max-w-[88%] rounded-[14px] px-3.5 py-2.5 text-[15px] leading-[1.42] ${m.from === "customer" ? "self-end bg-[#D8FDD2]" : "self-start bg-white"}`}>
                {m.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
