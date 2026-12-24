import React, { useState } from "react";
import { Check } from "lucide-react";

const SERVICES = [
  { id: "open", name: "Open an account", bring: ["ID document", "Proof of address, under 3 months old"], ticket: "B-205", ahead: 5, wait: "18 minutes", counter: 3 },
  { id: "card", name: "Lost or new card", bring: ["ID document"], ticket: "C-119", ahead: 2, wait: "6 minutes", counter: 1 },
  { id: "loan", name: "Talk about a loan", bring: ["ID document", "Three payslips", "Three bank statements"], ticket: "L-042", ahead: 1, wait: "20 minutes", counter: 4 },
  { id: "cash", name: "Pay in or withdraw", bring: ["Your bank card"], ticket: "T-311", ahead: 7, wait: "11 minutes", counter: 2 },
];

type Phase = "choose" | "ticket" | "called";

/** The tablet at the door, the ticket it gives, and the counters behind it. */
export default function BankScene() {
  const [id, setId] = useState("open");
  const [phase, setPhase] = useState<Phase>("choose");
  const s = SERVICES.find((x) => x.id === id) ?? SERVICES[0];

  return (
    <div>
      {/* Counters */}
      <ol className="grid grid-cols-4 gap-1.5 sm:gap-2.5" aria-label="Counters">
        {[1, 2, 3, 4].map((n) => {
          const lit = phase === "called" && n === s.counter;
          return (
            <li key={n} className={`rounded-t-[12px] px-2 pt-3 pb-4 text-center border-b-[10px] transition-colors duration-500 ${lit ? "bg-[#14284B] text-white border-[#F5A623]" : "bg-white/70 border-[#8FA8C8]"}`}>
              <span className="block text-[13.5px] font-semibold">Counter</span>
              <span className="block font-[family-name:var(--iv-face)] text-[34px] sm:text-[44px] font-bold leading-none">{n}</span>
              <span className={`mt-1.5 block text-[14px] sm:text-[15px] font-bold min-h-[1.4em] ${lit ? "text-[#FFC046]" : ""}`}>{lit ? s.ticket : ["C-118", "T-304", "B-204", "L-041"][n - 1]}</span>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 grid grid-cols-1 sm:grid-cols-[1.1fr_0.9fr] gap-5 items-start">
        {/* Tablet */}
        <div className="rounded-[22px] bg-[#14284B] p-3">
          <div className="rounded-[13px] bg-white p-4 sm:p-5">
            <p className="text-[18px] font-bold">What do you need today?</p>
            <div className="mt-3 grid gap-2">
              {SERVICES.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={x.id === id}
                  onClick={() => {
                    setId(x.id);
                    setPhase("choose");
                  }}
                  className="min-h-12 px-4 rounded-[8px] border-2 border-[#C9D8EA] text-left text-[16px] font-semibold cursor-pointer hover:border-[#28518F] aria-[pressed=true]:bg-[#EEF3F9] aria-[pressed=true]:border-[#14284B]"
                >
                  {x.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Slip */}
        <div aria-live="polite">
          <div key={`${id}-${phase}`} className="iv-pop bg-white px-5 pt-5 pb-6 [clip-path:polygon(0_0,100%_0,100%_calc(100%-8px),95%_100%,90%_calc(100%-8px),85%_100%,80%_calc(100%-8px),75%_100%,70%_calc(100%-8px),65%_100%,60%_calc(100%-8px),55%_100%,50%_calc(100%-8px),45%_100%,40%_calc(100%-8px),35%_100%,30%_calc(100%-8px),25%_100%,20%_calc(100%-8px),15%_100%,10%_calc(100%-8px),5%_100%,0_calc(100%-8px))]">
            {phase === "choose" ? (
              <>
                <p className="text-[16px] font-bold">Please have ready</p>
                <ul className="mt-3 grid gap-2 min-h-[112px] content-start">
                  {s.bring.map((b) => (
                    <li key={b} className="flex gap-2.5 text-[15.5px] leading-[1.45]">
                      <Check className="w-4 h-4 mt-1 shrink-0" aria-hidden="true" />
                      {b}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className="text-[15px] font-semibold">{s.name}</p>
                <p className="font-[family-name:var(--iv-face)] font-bold text-[52px] leading-[1.1]">{s.ticket}</p>
                <p className="mt-1 text-[16px] leading-[1.45] min-h-[48px]">
                  {phase === "called" ? (
                    <strong>Please go to counter {s.counter}.</strong>
                  ) : (
                    <>
                      {s.ahead} ahead of you, about {s.wait}. Sit where you like.
                    </>
                  )}
                </p>
              </>
            )}
          </div>
          <button type="button" className="iv-act w-full mt-4" onClick={() => setPhase(phase === "choose" ? "ticket" : phase === "ticket" ? "called" : "choose")}>
            {phase === "choose" ? "Take a number" : phase === "ticket" ? "Skip the wait" : "Start again"}
          </button>
        </div>
      </div>
    </div>
  );
}
