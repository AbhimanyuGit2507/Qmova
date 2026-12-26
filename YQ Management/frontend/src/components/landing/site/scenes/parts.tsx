import React from "react";

/** Keeps words such as "check-in" and "C-17" on one line. */
export const unbroken = (text: string) =>
  text.split(" ").map((w, n) => (
    <React.Fragment key={n}>
      {n > 0 && " "}
      {w.includes("-") ? <span className="whitespace-nowrap">{w}</span> : w}
    </React.Fragment>
  ));

/** A phone notification. `k` changes with the message, so each new one arrives. */
export function PhoneNote({ from, text, k, tone = "light", className = "" }: { from: string; text: string; k: React.Key; tone?: "light" | "chat"; className?: string }) {
  return (
    <div className={`rounded-[26px] bg-[#0A1016] p-2.5 shadow-[0_22px_44px_-24px_rgba(0,0,0,0.6)] ${className}`}>
      <div className="rounded-[18px] bg-[#25313B] px-3 pt-2.5 pb-3 text-white">
        <p className="text-[12px] text-white/75" aria-hidden="true">
          Their phone
        </p>
        <div aria-live="polite" className="mt-1.5">
          <div key={k} className={`iv-pop rounded-[14px] px-3.5 py-2.5 text-[#0E1733] ${tone === "chat" ? "bg-[#D8FDD2]" : "bg-white"}`}>
            <p className="text-[12.5px] font-bold">{from}</p>
            <p className="text-[14.5px] leading-[1.4]">{unbroken(text)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A decorative code: three finder squares and a fixed pattern. It is a drawing and does not scan. */
export function CodeDrawing({ size = 112, className = "" }: { size?: number; className?: string }) {
  const n = 21;
  const finder = (x: number, y: number) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7);
  const cells: string[] = [];
  let seed = 7;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      seed = (seed * 16807) % 2147483647;
      if (!finder(x, y) && seed % 100 < 46) cells.push(`M${x} ${y}h1v1h-1z`);
    }
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} width={size} height={size} className={className} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="-1" y="-1" width={n + 2} height={n + 2} fill="#fff" />
      <path d={cells.join("")} fill="#14181C" />
      {[[0, 0], [n - 7, 0], [0, n - 7]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x + 0.5} y={y + 0.5} width="6" height="6" fill="none" stroke="#14181C" />
          <rect x={x + 2} y={y + 2} width="3" height="3" fill="#14181C" />
        </g>
      ))}
    </svg>
  );
}
