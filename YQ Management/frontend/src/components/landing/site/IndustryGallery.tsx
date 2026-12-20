import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface GallerySlide {
  src: string;
  alt: string;
  label: string;
  caption: string;
}

export interface IndustryGalleryData {
  title: string;
  lede: string;
  slides: GallerySlide[];
}

/**
 * Accessible horizontal editorial photo carousel built on native CSS scroll-snap,
 * keyboard-operable prev/next controls, active marker indicators, and polite live status.
 */
export default function IndustryGallery({ gallery }: { gallery: IndustryGalleryData }) {
  const headingId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const prevBtnRef = useRef<HTMLButtonElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState("");
  const pendingRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const lastSettledRef = useRef(0);
  const count = gallery.slides.length;

  const getNearestIndex = useCallback(() => {
    const track = trackRef.current;
    if (!track || count === 0) return 0;
    const center = track.scrollLeft + track.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < track.children.length; i++) {
      const child = track.children[i] as HTMLElement;
      const childCenter = child.offsetLeft + child.offsetWidth / 2;
      const dist = Math.abs(childCenter - center);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return best;
  }, [count]);

  const scrollToIndex = useCallback(
    (index: number) => {
      const track = trackRef.current;
      if (!track) return;
      const clamped = Math.max(0, Math.min(count - 1, index));
      const slide = track.children[clamped] as HTMLElement | undefined;
      if (!slide) return;
      pendingRef.current = clamped;
      setActive(clamped);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const targetLeft = slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2;
      track.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: reduce ? "auto" : "smooth",
      });
    },
    [count],
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const handleSettled = () => {
      const idx = getNearestIndex();
      pendingRef.current = null;
      setActive(idx);
      if (idx !== lastSettledRef.current) {
        lastSettledRef.current = idx;
        setStatus(`Slide ${idx + 1} of ${count}: ${gallery.slides[idx]?.label ?? ""}`);
      }
    };

    const supportsScrollEnd = "onscrollend" in globalThis;

    const onScroll = () => {
      if (pendingRef.current === null) {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          const idx = getNearestIndex();
          setActive((prev) => (prev === idx ? prev : idx));
        });
      }
      if (!supportsScrollEnd) {
        if (settleTimerRef.current !== null) globalThis.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = globalThis.setTimeout(handleSettled, 140);
      }
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    if (supportsScrollEnd) {
      track.addEventListener("scrollend", handleSettled, { passive: true });
    }
    return () => {
      track.removeEventListener("scroll", onScroll);
      if (supportsScrollEnd) {
        track.removeEventListener("scrollend", handleSettled);
      }
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) globalThis.clearTimeout(settleTimerRef.current);
    };
  }, [count, gallery.slides, getNearestIndex]);

  const goPrev = () => {
    const base = pendingRef.current ?? active;
    const next = Math.max(0, base - 1);
    if (next === 0 && document.activeElement === prevBtnRef.current) {
      nextBtnRef.current?.focus();
    }
    scrollToIndex(next);
  };

  const goNext = () => {
    const base = pendingRef.current ?? active;
    const next = Math.min(count - 1, base + 1);
    if (next === count - 1 && document.activeElement === nextBtnRef.current) {
      prevBtnRef.current?.focus();
    }
    scrollToIndex(next);
  };

  if (count === 0) return null;

  return (
    <section
      className="qh-section qi-ground-paper overflow-x-clip"
      aria-roledescription="carousel"
      aria-labelledby={headingId}
    >
      <div className="qm-container">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h2 id={headingId} className="qh-display qh-h2 max-w-[18ch]">
              {gallery.title}
            </h2>
            <p className="qh-lede mt-4">{gallery.lede}</p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              ref={prevBtnRef}
              type="button"
              onClick={goPrev}
              disabled={active === 0}
              aria-label="Previous photo"
              className="w-11 h-11 rounded-full border border-[var(--moon-200)] bg-white text-[var(--ink)] grid place-items-center cursor-pointer transition-colors hover:border-[var(--ink)] disabled:opacity-35 disabled:cursor-not-allowed touch-manipulation"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              ref={nextBtnRef}
              type="button"
              onClick={goNext}
              disabled={active === count - 1}
              aria-label="Next photo"
              className="w-11 h-11 rounded-full border border-[var(--moon-200)] bg-white text-[var(--ink)] grid place-items-center cursor-pointer transition-colors hover:border-[var(--ink)] disabled:opacity-35 disabled:cursor-not-allowed touch-manipulation"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          ref={trackRef}
          tabIndex={0}
          role="group"
          aria-label="Industry space photos"
          className="flex gap-4 md:gap-5 overflow-x-auto snap-x snap-mandatory overscroll-x-contain pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden motion-safe:scroll-smooth touch-manipulation focus-visible:outline-2 focus-visible:outline-[var(--signal-blue)] focus-visible:outline-offset-4 rounded-[24px]"
        >
          {gallery.slides.map((slide, idx) => (
            <figure
              key={slide.src}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${count}`}
              className="shrink-0 w-[90%] sm:w-[82%] lg:w-[76%] snap-center relative overflow-hidden rounded-[22px] bg-[var(--night-900)] aspect-[16/9]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slide.src}
                alt={slide.alt}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[rgba(6,20,29,0.86)] via-[rgba(6,20,29,0.18)] via-45% to-transparent pointer-events-none"
                aria-hidden="true"
              />
              <figcaption className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-white">
                <div>
                  <span className="block qh-ticket text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--qi-accent)]">
                    0{idx + 1} &middot; {slide.label}
                  </span>
                  <span className="block mt-1 text-[15px] sm:text-[17px] font-medium leading-[1.4] text-white/95 max-w-[48ch]">
                    {slide.caption}
                  </span>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>

        <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Choose a photo">
          {gallery.slides.map((slide, idx) => {
            const isActive = idx === active;
            return (
              <button
                key={slide.src}
                type="button"
                aria-label={`Go to photo ${idx + 1}: ${slide.label}`}
                aria-current={isActive ? "true" : undefined}
                onClick={() => scrollToIndex(idx)}
                className="p-2 bg-transparent border-0 cursor-pointer flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[var(--signal-blue)] rounded-full"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-200 ${
                    isActive
                      ? "w-8 bg-[var(--night-900)]"
                      : "w-2 bg-[var(--moon-200)] hover:bg-[var(--ink-mute)]"
                  }`}
                />
              </button>
            );
          })}
        </nav>

        <p className="sr-only" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
}
