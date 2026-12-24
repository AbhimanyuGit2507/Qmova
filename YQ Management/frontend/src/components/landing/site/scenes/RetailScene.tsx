import React, { useState } from "react";
import { PhoneNote } from "./parts";

type Shape = "round" | "square" | "cat" | "aviator" | "narrow";

const FRAMES: { name: string; shape: Shape; color: string }[] = [
  { name: "Round, amber", shape: "round", color: "#A65A1B" },
  { name: "Square, black", shape: "square", color: "#1C1930" },
  { name: "Cat-eye, plum", shape: "cat", color: "#8A1F5C" },
  { name: "Aviator, steel", shape: "aviator", color: "#4E6272" },
  { name: "Narrow, green", shape: "narrow", color: "#1D6B4A" },
];

const LENS: Record<Shape, string> = {
  round: "M8 40a30 30 0 1 0 60 0a30 30 0 1 0 -60 0z",
  square: "M12 16h52q6 0 6 6v32q0 10-10 10H20q-10 0-12-10l-2-32q0-6 6-6z",
  cat: "M2 12Q30 14 62 20q8 2 7 14-2 30-32 30Q12 64 8 38 6 22 2 12z",
  aviator: "M10 14h50q12 0 10 16-4 38-30 40Q12 68 6 30 4 14 10 14z",
  narrow: "M12 26h50q8 0 8 10t-10 18H20Q8 54 6 40 4 26 12 26z",
};

function Glasses({ shape, color, className }: { shape: Shape; color: string; className?: string }) {
  return (
    <svg viewBox="-6 0 196 84" className={className} fill="none" stroke={color} strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={LENS[shape]} fill={color} fillOpacity="0.1" />
      <path d={LENS[shape]} transform="translate(184 0) scale(-1 1)" fill={color} fillOpacity="0.1" />
      <path d="M69 34Q92 20 115 34" />
    </svg>
  );
}

const PLACE = [
  { big: "2 ahead", note: "You're C-17, about 15 minutes. Browse as long as you like." },
  { big: "1 ahead", note: "One person before you. Stay close." },
  { big: "Your turn", note: "You're next. Please come to Desk 2 for your eye test." },
  { big: "Thursday", note: "Your glasses are ordered. We'll message you when you can collect them." },
  { big: "Ready", note: "Your glasses are ready. Show code C-17 at the desk." },
];

/** Every pair the visitor looks at is a minute not spent standing in line. */
export default function RetailScene() {
  const [pick, setPick] = useState(0);
  const [at, setAt] = useState(0);
  const place = PLACE[at];
  const browsing = at < 2;

  const look = (n: number) => {
    if (n === pick) return;
    setPick(n);
    if (browsing) setAt(at + 1);
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_0.8fr] gap-5 items-stretch">
      <div className="rounded-[20px] bg-white p-4 sm:p-6 flex flex-col">
        <div className="relative flex-1 min-h-[190px] sm:min-h-[260px] grid place-items-center">
          <span className="absolute w-[190px] h-[190px] sm:w-[250px] sm:h-[250px] rounded-full bg-[#DDD3F7]" aria-hidden="true" />
          <Glasses key={pick} className="iv-pop relative w-[86%] max-w-[340px]" shape={FRAMES[pick].shape} color={FRAMES[pick].color} />
        </div>
        <p className="mt-3 text-center text-[15.5px] font-semibold">{FRAMES[pick].name}</p>
        <div className="mt-3 grid grid-cols-5 gap-1.5 border-b-[8px] border-[#2B1A57] pb-1">
          {FRAMES.map((f, n) => (
            <button
              key={f.name}
              type="button"
              aria-label={`Look at ${f.name}`}
              aria-pressed={n === pick}
              onClick={() => look(n)}
              className="min-h-[52px] px-1.5 grid place-items-center rounded-t-[10px] cursor-pointer hover:bg-[#F4F1FC] aria-[pressed=true]:bg-[#DDD3F7]"
            >
              <Glasses shape={f.shape} color={f.color} className="w-full" />
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="rounded-[20px] bg-[#2B1A57] text-white p-5 flex-1 flex flex-col justify-center">
          <p className="text-[15px]">{at < 3 ? "Your place, C-17" : at === 3 ? "Collect on" : "Collection"}</p>
          <p key={at} className="iv-pop font-[family-name:var(--iv-face)] font-bold text-[44px] sm:text-[48px] leading-[1.05]">
            {place.big}
          </p>
        </div>
        <PhoneNote k={at} from="Clearview Optometrists" text={place.note} />
        <button type="button" className="iv-act" onClick={() => (browsing ? look((pick + 1) % FRAMES.length) : setAt((at + 1) % PLACE.length))}>
          {browsing ? "Look at another pair" : at === 2 ? "Have the eye test" : at === 3 ? "Skip to Thursday" : "Join the line again"}
        </button>
      </div>
    </div>
  );
}
