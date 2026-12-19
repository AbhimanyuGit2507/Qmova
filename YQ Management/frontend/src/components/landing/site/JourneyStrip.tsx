import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  ClipboardList,
  CreditCard,
  DoorOpen,
  Hourglass,
  LogOut,
  PackageCheck,
  QrCode,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import type { StageKind } from "@/content/industries/types";

const ICONS: Record<StageKind, React.ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>> = {
  arrive: DoorOpen,
  service: Sparkles,
  scan: QrCode,
  collect: PackageCheck,
  wait: Hourglass,
  form: ClipboardList,
  order: UtensilsCrossed,
  pay: CreditCard,
  message: Bell,
  leave: LogOut,
};

export interface JourneyStage {
  name: string;
  kind: StageKind;
  who: string;
}

/**
 * A visit drawn as a chain of stages. When the strip first scrolls into view,
 * one ticket travels from the first stage to the last; that is the page's
 * single piece of unprompted motion, and it is still under reduced motion.
 */
export default function JourneyStrip({
  stages,
  ticket,
  dark = false,
}: {
  stages: JourneyStage[];
  ticket: string;
  dark?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [arrived, setArrived] = useState(false);
  const n = stages.length;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setArrived(true);
          io.disconnect();
        }
      },
      { threshold: 0.45 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const at = (i: number) => `${((i + 0.5) / n) * 100}%`;
  const target = arrived ? n - 1 : 0;
  const line = dark ? "bg-white/18" : "bg-[var(--moon-200)]";
  const dot = dark ? "bg-[var(--night-800)] border-white/25 text-[var(--sky-300)]" : "bg-white border-[var(--moon-200)] text-[var(--ink-soft)]";
  const sub = dark ? "text-[var(--sky-300)]" : "text-[var(--ink-mute)]";

  const chip = (
    <span className="qh-ticket inline-flex items-center rounded-full bg-[var(--marigold-500)] text-[var(--night-950)] px-3 py-1.5 text-[13px] font-semibold shadow-[0_8px_20px_-8px_rgba(245,166,35,0.8)] whitespace-nowrap">
      {ticket}
    </span>
  );

  return (
    <div ref={ref}>
      {/* Wide screens: left to right */}
      <div className="hidden md:block relative pt-12">
        <span
          className="qi-journey-ticket absolute top-0 -translate-x-1/2"
          style={{ left: at(target) }}
          aria-hidden="true"
        >
          {chip}
        </span>
        <span className={`absolute top-[67px] h-px ${line}`} style={{ left: at(0), right: `${(0.5 / n) * 100}%` }} aria-hidden="true" />
        <ol className="grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {stages.map((s, i) => {
            const Icon = ICONS[s.kind];
            const reached = arrived && i <= target;
            return (
              <li key={`${s.name}-${i}`} className="flex flex-col items-center text-center px-1.5">
                <span
                  className={`relative w-11 h-11 rounded-full border grid place-items-center transition-colors duration-700 ${dot} ${
                    reached ? "!border-[var(--qi-accent-ink)]" : ""
                  }`}
                  style={{ transitionDelay: arrived ? `${(i / n) * 1.8}s` : "0s" }}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden={true} />
                </span>
                <span className="mt-3 text-[14px] font-semibold leading-[1.3]">{s.name}</span>
                <span className={`mt-0.5 text-[12.5px] leading-[1.35] ${sub}`}>{s.who}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Phones: top to bottom */}
      <div className="md:hidden relative pl-[92px]">
        <span
          className="qi-journey-ticket absolute left-0 -translate-y-1/2"
          style={{ top: at(target) }}
          aria-hidden="true"
        >
          {chip}
        </span>
        <span className={`absolute left-[112px] w-px ${line}`} style={{ top: at(0), bottom: `${(0.5 / n) * 100}%` }} aria-hidden="true" />
        <ol>
          {stages.map((s, i) => {
            const Icon = ICONS[s.kind];
            return (
              <li key={`${s.name}-${i}`} className="flex items-center gap-4 min-h-[64px]">
                <span className={`relative w-10 h-10 shrink-0 rounded-full border grid place-items-center ${dot}`}>
                  <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden={true} />
                </span>
                <span>
                  <span className="block text-[15px] font-semibold leading-[1.3]">{s.name}</span>
                  <span className={`block text-[13px] ${sub}`}>{s.who}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
