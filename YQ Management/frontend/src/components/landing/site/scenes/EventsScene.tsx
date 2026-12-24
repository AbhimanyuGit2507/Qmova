import React, { useState } from "react";
import { CodeDrawing } from "./parts";

interface Stub {
  id: string;
  name: string;
  total: number;
  /** Example time of the first use. */
  time: string;
  place: string;
}

const STUBS: Stub[] = [
  { id: "entry", name: "Entry", total: 1, time: "18:12", place: "Gate B" },
  { id: "dinner", name: "Dinner", total: 1, time: "19:36", place: "Buffet" },
  { id: "drinks", name: "Drinks", total: 3, time: "20:05", place: "Bar" },
  { id: "gift", name: "Gift bag", total: 1, time: "21:48", place: "Exit table" },
];

/** One pass with a stub for everything the guest is owed. A used stub is refused. */
export default function EventsScene() {
  const [used, setUsed] = useState<Record<string, number>>({ entry: 1 });
  const [last, setLast] = useState<{ stub: Stub; ok: boolean; n: number } | null>(null);
  const [scan, setScan] = useState(0);

  const tear = (stub: Stub) => {
    const have = used[stub.id] ?? 0;
    const ok = have < stub.total;
    if (ok) setUsed({ ...used, [stub.id]: have + 1 });
    setLast({ stub, ok, n: ok ? have + 1 : have });
    setScan(scan + 1);
  };

  return (
    <div>
      <div className="flex flex-col lg:flex-row text-[#3A0A20]">
        <div className="bg-[#FFF3F6] rounded-t-[14px] lg:rounded-tr-none lg:rounded-l-[14px] p-5 sm:p-7 flex items-center gap-5 sm:gap-7 lg:w-[43%] shrink-0">
          <CodeDrawing className="w-[96px] h-[96px] sm:w-[148px] sm:h-[148px] shrink-0" />
          <div>
            <p className="text-[15px] font-semibold">Riverside Gala, Sat 18:00</p>
            <p className="font-[family-name:var(--iv-face)] font-[800] text-[38px] sm:text-[54px] leading-[0.95] mt-1">Naledi Dube</p>
            <p className="mt-2 text-[15px]">Table 14, code G-412</p>
          </div>
        </div>
        <ul className="flex-1 grid grid-cols-2 lg:grid-cols-4">
          {STUBS.map((s, n) => {
            const have = used[s.id] ?? 0;
            const gone = have >= s.total;
            return (
              <li key={s.id} className="relative border-t-[3px] lg:border-t-0 lg:border-l-[3px] border-dashed border-[#A3134B]">
                <button
                  type="button"
                  onClick={() => tear(s)}
                  className={`w-full h-full min-h-[146px] lg:min-h-[204px] p-4 pb-6 lg:pb-4 text-left cursor-pointer flex flex-col justify-between origin-top-left ${
                    gone ? "iv-torn bg-[#F2B8CB]" : "bg-[#FFC7D8] hover:bg-[#FFD6E2]"
                  }`}
                  style={{ "--iv-tear": `${n % 2 ? -2.5 : 3}deg` } as React.CSSProperties}
                >
                  <span className="font-[family-name:var(--iv-face)] font-[800] text-[30px] sm:text-[36px] leading-none">{s.name}</span>
                  <span className="text-[14.5px] font-semibold leading-[1.35]">
                    {gone ? (
                      <>
                        Used {s.time}
                        <span className="block font-normal">Scan it again</span>
                      </>
                    ) : (
                      <>
                        {s.total > 1 ? `${s.total - have} of ${s.total} left` : "1 left"}
                        <span className="block font-normal">Scan at the {s.place.toLowerCase()}</span>
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div aria-live="assertive" className="mt-9 max-w-[640px]">
        <div
          key={scan}
          className={`rounded-[14px] px-5 py-4 flex items-start gap-4 ${
            last ? (last.ok ? "iv-pop bg-[#BFF0CB] text-[#06331A]" : "iv-shake bg-[#2A0616] text-white") : "bg-white/14"
          }`}
        >
          <div>
            <p className="text-[14px] font-semibold opacity-85">On the scanner</p>
            <p className="mt-0.5 text-[20px] font-bold leading-[1.3]">
              {!last
                ? "Naledi is in. Scan her code for dinner."
                : last.ok
                  ? `${last.stub.name}: hand it over${last.stub.total > 1 ? `. ${last.stub.total - last.n} left` : ""}.`
                  : `${last.stub.name}: already collected at ${last.stub.time}.`}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="iv-ghost mt-2"
          onClick={() => {
            setUsed({ entry: 1 });
            setLast(null);
          }}
        >
          Give Naledi a new pass
        </button>
      </div>
    </div>
  );
}
