import React, { useState } from "react";
import { PhoneNote } from "./parts";

interface Table {
  id: number;
  x: number;
  y: number;
  r: number;
  seats: number;
}

const TABLES: Table[] = [
  { id: 1, x: 82, y: 84, r: 32, seats: 2 },
  { id: 2, x: 214, y: 84, r: 40, seats: 4 },
  { id: 3, x: 352, y: 84, r: 32, seats: 2 },
  { id: 4, x: 96, y: 236, r: 44, seats: 6 },
  { id: 5, x: 246, y: 230, r: 32, seats: 2 },
  { id: 6, x: 366, y: 236, r: 40, seats: 4 },
];

const LIST = [
  { name: "Botha", size: 2, waited: "25 min" },
  { name: "Dlamini", size: 4, waited: "20 min" },
  { name: "Osei", size: 2, waited: "10 min" },
];
// Which table comes free for each party, in turn.
const FREES = [3, 6, 5];

/** The room fills the left, the host's list the right. One tap clears a table, the next calls a party. */
export default function RestaurantScene() {
  const [step, setStep] = useState(0);
  const round = Math.floor(step / 2);
  const calling = step % 2 === 1;
  const done = round >= LIST.length;
  const free = calling ? FREES[round] : null;
  const party = LIST[round];
  const next = () => setStep(done ? 0 : step + 1);
  const last = LIST[round - 1];

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-[1.25fr_1fr] gap-5 items-stretch">
        <svg viewBox="0 0 440 330" className="w-full rounded-[16px] bg-[#1D110B]" role="img" aria-label={free ? `Table ${free} is free` : "Every table is taken"}>
          <defs>
            <radialGradient id="rs-lamp">
              <stop offset="0" stopColor="#FFC97A" stopOpacity="0.6" />
              <stop offset="1" stopColor="#FFC97A" stopOpacity="0" />
            </radialGradient>
          </defs>
          {TABLES.map((t) => {
            const isFree = t.id === free;
            return (
              <g key={t.id}>
                <circle cx={t.x} cy={t.y} r={t.r + 42} fill="url(#rs-lamp)" opacity={isFree ? 0.25 : 1} style={{ transition: "opacity 0.5s" }} />
                {Array.from({ length: t.seats }, (_, n) => {
                  const a = (n / t.seats) * Math.PI * 2 + (t.seats === 2 ? 0 : Math.PI / t.seats);
                  return (
                    <circle
                      key={n}
                      cx={Math.round((t.x + Math.cos(a) * (t.r + 15)) * 10) / 10}
                      cy={Math.round((t.y + Math.sin(a) * (t.r + 15)) * 10) / 10}
                      r="10"
                      fill={isFree ? "none" : "#E9B36B"}
                      stroke="#A9743C"
                      strokeWidth="2.5"
                    />
                  );
                })}
                <circle cx={t.x} cy={t.y} r={t.r} fill={isFree ? "#FFF1DF" : "#6B4128"} stroke="#A9743C" strokeWidth="2" style={{ transition: "fill 0.4s" }} />
                <text x={t.x} y={t.y + 7} textAnchor="middle" fontSize={isFree ? 18 : 20} fontWeight="700" fill={isFree ? "#2B1A12" : "#FFE6C4"}>
                  {isFree ? "Free" : t.id}
                </text>
              </g>
            );
          })}
          <path d="M150 326h80" stroke="#FFC97A" strokeWidth="7" />
          <text x="242" y="321" fontSize="16" fontWeight="600" fill="#FFE6C4">Door</text>
        </svg>

        <div className="rounded-[16px] bg-[#FFF8EE] text-[#2B1A12] p-4 flex flex-col">
          <p className="text-[15px] font-bold">Waiting, on the host&rsquo;s phone</p>
          <ul className="mt-2 flex-1">
            {LIST.map((p, n) => {
              const seated = n < round;
              return (
                <li key={p.name} className={`flex items-baseline justify-between gap-3 py-2.5 border-b border-[#2B1A12]/15 ${seated ? "opacity-60" : ""}`}>
                  <span className={`text-[16px] font-semibold ${seated ? "line-through" : ""}`}>
                    {p.name}, {p.size}
                  </span>
                  <span className="text-[14px]">{seated ? "Called" : p.waited}</span>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={next}
            className="iv-act mt-4 w-full"
            style={{ "--iv-act": calling ? "#F5A623" : "#2B1A12", "--iv-act-ink": calling ? "#2B1A12" : "#FFFFFF" } as React.CSSProperties}
          >
            {done ? "Run Friday again" : calling ? `Call ${party.name}` : `Clear table ${FREES[round]}`}
          </button>
        </div>
      </div>
      <PhoneNote
        className="mt-5"
        k={`${round}-${calling}`}
        from="The Lamp Room"
        text={
          last
            ? `${last.name}, your table for ${last.size} is ready. Please come to the host stand.`
            : "Botha, party of 2. You're next on the list. We'll message you when your table is ready."
        }
      />
    </div>
  );
}
