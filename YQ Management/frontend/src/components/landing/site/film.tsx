import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

/** Stars for a painted night sky. Seeded, so server and browser draw the same sky. */
export function starField(count: number, seedStart = 11): string {
  let seed = seedStart;
  const next = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  return Array.from({ length: count }, () => {
    const x = (next() * 100).toFixed(2);
    const y = (next() * 100).toFixed(2);
    const r = (0.35 + next() * 0.65).toFixed(2);
    const a = (0.3 + next() * 0.55).toFixed(2);
    const c = `rgba(205, 228, 255, ${a})`;
    return `radial-gradient(circle at ${x}% ${y}%, ${c} 0, ${c} ${r}px, transparent ${(Number(r) + 0.7).toFixed(2)}px)`;
  }).join(",");
}

/** Which copy of a film a screen gets: `${film}-${small}` under `below` px, else `${film}-${large}`. */
export interface FilmCut {
  below: number;
  small: string;
  large: string;
  /** How much of the film must be on screen before it plays. */
  visible: number;
}

const BACKGROUND_CUT: FilmCut = { below: 900, small: "720", large: "1080", visible: 0.05 };

/**
 * A silent film. `film` is a path prefix: the hook loads `.webm` / `.mp4` of
 * the copy that fits the screen, once the film comes into view. It only
 * loads by itself for visitors who want motion and are not saving data;
 * everyone else keeps the poster, and `toggle` plays it on request. It pauses
 * off screen and when the visitor pauses it. `cut` must keep its identity
 * between renders.
 */
export function useBackgroundFilm(film: string | undefined, cut: FilmCut = BACKGROUND_CUT) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pausedByVisitor = useRef(false);
  const load = useRef<() => void>(() => {});
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !film) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    pausedByVisitor.current = reduceMotion || !!saveData;

    const size = window.innerWidth < cut.below ? cut.small : cut.large;
    const sources: Array<[string, string]> = [
      [`${film}-${size}.webm`, 'video/webm; codecs="av01.0.08M.08"'],
      [`${film}-${size}.mp4`, "video/mp4"],
    ];
    let loaded = false;
    load.current = () => {
      if (loaded) return;
      loaded = true;
      for (const [src, type] of sources) {
        const el = document.createElement("source");
        el.src = src;
        el.type = type;
        video.appendChild(el);
      }
      video.preload = "auto";
      video.load();
    };

    const onPlay = () => {
      setStarted(true);
      setPlaying(true);
    };
    const onPause = () => setPlaying(false);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || pausedByVisitor.current) {
          video.pause();
          return;
        }
        load.current(); // from the first glimpse, so it is ready once enough shows
        if (entry.intersectionRatio >= cut.visible) video.play().catch(() => {});
      },
      { threshold: [0, cut.visible] },
    );
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.querySelectorAll("source").forEach((el) => el.remove());
    };
  }, [film, cut]);

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      pausedByVisitor.current = false;
      load.current();
      video.play().catch(() => {});
    } else {
      pausedByVisitor.current = true;
      video.pause();
    }
  }, []);

  return { videoRef, started, playing, toggle };
}

export function FilmToggle({
  playing,
  onToggle,
  className = "",
  name = "background film",
}: {
  playing: boolean;
  onToggle: () => void;
  className?: string;
  name?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={`${playing ? "Pause" : "Play"} ${name}`}
      className={`absolute grid place-items-center w-11 h-11 rounded-full border border-white/30 bg-[rgba(14,23,51,0.45)] text-white/85 backdrop-blur-md hover:bg-[rgba(14,23,51,0.7)] hover:text-white transition-colors cursor-pointer ${className}`}
    >
      {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
    </button>
  );
}
