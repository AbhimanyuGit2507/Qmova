import React, { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { PhoneNote } from "./parts";

const STOPS = [
  { name: "Reception", x: 128, y: 318, text: "You're A-104. 4 ahead, about 25 minutes. Take a seat, or wait outside." },
  { name: "Nurse", x: 128, y: 104, text: "A-104, the nurse is ready for you." },
  { name: "Doctor", x: 334, y: 104, text: "Please go to Room 2. Dr Moyo is next." },
  { name: "Lab", x: 538, y: 104, text: "One more stop: the lab. They have your request." },
  { name: "Pharmacy", x: 538, y: 318, text: "Your medicine is ready at the pharmacy window." },
];

const WALL = { stroke: "#0B3533", strokeWidth: 7, fill: "none", strokeLinecap: "square" as const };

/** The practice seen from above. The ticket walks from room to room and the phone says why. */
export default function ClinicScene() {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const stop = STOPS[at];

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setPlaying(true), 1200);
    return () => window.clearTimeout(id);
  }, []);

  // One walk through the practice, then it rests at the last room.
  useEffect(() => {
    if (!playing) return;
    const last = at === STOPS.length - 1;
    const id = window.setTimeout(() => (last ? setPlaying(false) : setAt(at + 1)), last ? 0 : 2600);
    return () => window.clearTimeout(id);
  }, [playing, at]);

  const go = (n: number) => {
    setPlaying(false);
    setAt(n);
  };

  return (
    <div>
      <div className="relative">
        <svg viewBox="0 0 664 424" className="block w-full" role="img" aria-label={`Floor plan of a practice. Ticket A-104 is at ${stop.name}.`}>
          <rect x="12" y="12" width="640" height="400" fill="#FFFFFF" />
          {/* The room the patient is in */}
          {[
            [12, 244, 212, 168],
            [12, 12, 212, 160],
            [224, 12, 212, 160],
            [436, 12, 216, 160],
            [436, 244, 216, 168],
          ].map(([x, y, w, h], n) => (
            <rect key={n} x={x} y={y} width={w} height={h} fill={n === at ? "#FFE3A6" : "#FFFFFF"} style={{ transition: "fill 0.5s" }} />
          ))}
          {/* Furniture */}
          <g fill="none" stroke="#8FB5AF" strokeWidth="3">
            <path d="M40 392h84v-22H40z" />
            <rect x="34" y="34" width="64" height="26" rx="5" />
            <rect x="246" y="34" width="72" height="28" rx="6" />
            <circle cx="404" cy="46" r="11" />
            <path d="M460 34h70v20h-70zM548 34h80v20h-80z" />
            <path d="M462 392h164M462 376h164" />
            {[250, 284, 318, 352, 386].map((x) => (
              <rect key={x} x={x} y="354" width="22" height="22" rx="5" />
            ))}
            {[250, 284, 318, 352, 386].map((x) => (
              <rect key={`b${x}`} x={x} y="324" width="22" height="22" rx="5" />
            ))}
          </g>
          {/* Other people waiting */}
          <g fill="#8FB5AF">
            <circle cx="261" cy="365" r="7" />
            <circle cx="329" cy="365" r="7" />
            <circle cx="363" cy="335" r="7" />
          </g>
          {/* Walls, with gaps for doors */}
          <g {...WALL}>
            <path d="M12 412V12H652V412H384M280 412H12" />
            <path d="M12 172h70M136 172h152M342 172h152M546 172h106" />
            <path d="M224 12v160M436 12v160" />
            <path d="M12 244h70M136 244h88v168M436 412V244h58M546 244h106" />
          </g>
          <g fill="#0B3533" fontSize="21" fontWeight="700">
            <text x="30" y="286">Reception</text>
            <text x="30" y="152">Nurse</text>
            <text x="242" y="152">Room 2</text>
            <text x="456" y="152">Lab</text>
            <text x="456" y="286">Pharmacy</text>
            <text x="246" y="306" fill="#3F6B66" fontWeight="600">Waiting room</text>
            <text x="300" y="408" fill="#3F6B66" fontSize="17" fontWeight="600">Door</text>
          </g>
          <g className="iv-walk" style={{ transform: `translate(${stop.x}px, ${stop.y}px)` }}>
            <rect x="-43" y="-20" width="86" height="40" rx="20" fill="#0B3533" />
            <text textAnchor="middle" y="7" fill="#FFFFFF" fontSize="20" fontWeight="700">A-104</text>
          </g>
        </svg>
      </div>
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-[1fr_250px] gap-5 items-start">
        <div className="order-2 sm:order-1">
          <div className="flex flex-wrap gap-2">
            {STOPS.map((s, n) => (
              <button
                key={s.name}
                type="button"
                aria-pressed={n === at}
                onClick={() => go(n)}
                className="min-h-11 px-4 rounded-[10px] text-[15px] font-semibold cursor-pointer bg-white/60 aria-[pressed=true]:bg-[#0B3533] aria-[pressed=true]:text-white"
              >
                {s.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="iv-ghost mt-2 inline-flex items-center gap-2"
            onClick={() => {
              if (!playing && at === STOPS.length - 1) setAt(0);
              setPlaying(!playing);
            }}
          >
            {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
            {playing ? "Pause" : at === STOPS.length - 1 ? "Walk it again" : "Walk the whole visit"}
          </button>
        </div>
        <PhoneNote className="order-1 sm:order-2" k={at} from="Harbour Family Practice" text={stop.text} />
      </div>
    </div>
  );
}
