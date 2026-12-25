import React, { useState } from "react";

const PLACES = {
  reg: { name: "Registration", x: 130, y: 180, h: 62, labelY: 126 },
  nurse: { name: "Nurse", x: 262, y: 168, h: 38, labelY: 136 },
  heart: { name: "Heart clinic", x: 532, y: 92, h: 26, labelY: 64 },
  xray: { name: "X-ray", x: 650, y: 310, h: 26, labelY: 350 },
  lab: { name: "Blood lab", x: 790, y: 264, h: 38, labelX: 822, labelY: 291 },
  pharmacy: { name: "Pharmacy", x: 962, y: 174, h: 50, labelY: 132 },
} as const;

type PlaceKey = keyof typeof PLACES;

const ROUTES: { id: string; patient: string; color: string; d: string; stops: { at: PlaceKey; says: string }[] }[] = [
  {
    id: "heart",
    patient: "Heart check-up",
    color: "#C2352B",
    d: "M0 162H390L460 92H600L766 258H820L916 162H1160",
    stops: [
      { at: "reg", says: "You're H-031. Please take a seat near the nurse station." },
      { at: "nurse", says: "The nurse will take your blood pressure now." },
      { at: "heart", says: "Follow the red line to the heart clinic. Room 4." },
      { at: "lab", says: "Dr Naidoo asked for a blood test. The lab is expecting you." },
      { at: "pharmacy", says: "Your medicine is ready. Counter 2." },
    ],
  },
  {
    id: "blood",
    patient: "Blood test",
    color: "#B87900",
    d: "M0 174H400L496 270H808L904 174H1160",
    stops: [
      { at: "reg", says: "You're L-118. 3 ahead, about 15 minutes." },
      { at: "nurse", says: "The nurse has one question before your test." },
      { at: "lab", says: "Follow the yellow line to the blood lab. Chair 1." },
    ],
  },
  {
    id: "repeat",
    patient: "Repeat medicine",
    color: "#2C7A3F",
    d: "M0 186H1160",
    stops: [
      { at: "reg", says: "You're P-226. We're preparing your medicine, about 20 minutes." },
      { at: "pharmacy", says: "Ready. Follow the green line to pharmacy counter 1." },
    ],
  },
  {
    id: "xray",
    patient: "X-ray",
    color: "#1F5FBF",
    d: "M0 198H300L412 310H950L1062 198H1160",
    stops: [
      { at: "reg", says: "You're X-054. 2 ahead, about 12 minutes." },
      { at: "xray", says: "Follow the blue line to X-ray, room B." },
    ],
  },
];

/** Hospital floors guide people with painted lines. Here each line is a kind of visit. */
export default function HospitalScene() {
  const [id, setId] = useState("heart");
  const route = ROUTES.find((r) => r.id === id) ?? ROUTES[0];
  const stopsAt = new Set<PlaceKey>(route.stops.map((s) => s.at));
  const order = [...ROUTES.filter((r) => r.id !== id), route];
  return (
    <div>
      <div className="flex flex-wrap gap-2.5">
        {ROUTES.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={r.id === id}
            onClick={() => setId(r.id)}
            className="min-h-12 pl-3 pr-5 inline-flex items-center gap-3 rounded-[8px] bg-white text-[16px] font-semibold cursor-pointer border-2 border-transparent aria-[pressed=true]:border-[#1B2733]"
          >
            <span className="w-7 h-2.5 rounded-sm" style={{ background: r.color }} aria-hidden="true" />
            {r.patient}
          </button>
        ))}
      </div>

      <svg viewBox="0 0 1160 372" className="hidden md:block w-full mt-6" role="img" aria-label={`${route.patient}: ${route.stops.map((s) => PLACES[s.at].name).join(", then ")}`}>
        {order.map((r) => (
          <path
            key={r.id === id ? `${r.id}-on` : r.id}
            d={r.d}
            fill="none"
            stroke={r.color}
            strokeWidth={r.id === id ? 13 : 9}
            strokeLinejoin="round"
            opacity={r.id === id ? 1 : 0.22}
            pathLength={1}
            className={r.id === id ? "iv-line-on" : ""}
          />
        ))}
        {(Object.keys(PLACES) as PlaceKey[]).map((k) => {
          const p = PLACES[k];
          const on = stopsAt.has(k);
          return (
            <g key={k} opacity={on ? 1 : 0.55}>
              <rect x={p.x - 13} y={p.y - p.h / 2} width="26" height={p.h} rx="13" fill="#FFFFFF" stroke="#1B2733" strokeWidth={on ? 5 : 3} />
              <text x={"labelX" in p ? p.labelX : p.x} y={p.labelY} textAnchor={"labelX" in p ? "start" : "middle"} fontSize="21" fontWeight={on ? 700 : 500} fill="#1B2733">
                {p.name}
              </text>
            </g>
          );
        })}
        <text x="1140" y="140" textAnchor="end" fontSize="19" fontWeight="600" fill="#46525E">Way out</text>
      </svg>

      <div aria-live="polite" className="mt-7 md:mt-4">
        <p className="text-[15px] font-semibold md:sr-only">What this patient&rsquo;s phone says at each stop</p>
        <ol
          key={id}
          className="iv-pop mt-4 ml-2.5 md:ml-0 md:mt-0 grid grid-cols-1 md:grid-flow-col md:auto-cols-fr md:gap-4 border-l-[10px] md:border-l-0 md:border-t-[10px]"
          style={{ borderColor: route.color }}
        >
          {route.stops.map((s) => (
            <li key={s.at} className="relative pl-6 pb-6 last:pb-0 md:pl-0 md:pt-5 md:pb-0">
              <span
                className="absolute -left-[19px] top-0.5 md:left-0 md:-top-[19px] w-7 h-7 rounded-full bg-white border-[5px] border-[#1B2733]"
                aria-hidden="true"
              />
              <p className="text-[17px] font-bold">{PLACES[s.at].name}</p>
              <p className="mt-1 text-[15px] leading-[1.5] max-w-[34ch]">{s.says}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
