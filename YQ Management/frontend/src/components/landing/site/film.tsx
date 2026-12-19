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

/**
 * A silent background film. `film` is a path prefix: the hook loads
 * `${film}-1080.webm` / `.mp4` (or `-720` under 900 px wide). The film only
 * loads for visitors who want motion and are not saving data; everyone else
 * keeps the poster. It pauses off screen and when the visitor pauses it.
 */
export function useBackgroundFilm(film: string | undefined) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pausedByVisitor = useRef(false);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !film) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduceMotion || saveData) return;

    const size = window.innerWidth < 900 ? "720" : "1080";
    const sources: Array<[string, string]> = [
      [`${film}-${size}.webm`, 'video/webm; codecs="av01.0.08M.08"'],
      [`${film}-${size}.mp4`, "video/mp4"],
    ];
    for (const [src, type] of sources) {
      const el = document.createElement("source");
      el.src = src;
      el.type = type;
      video.appendChild(el);
    }
    video.load();

    const onPlay = () => {
      setStarted(true);
      setPlaying(true);
    };
    const onPause = () => setPlaying(false);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !pausedByVisitor.current) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.05 },
    );
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.querySelectorAll("source").forEach((el) => el.remove());
    };
  }, [film]);

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      pausedByVisitor.current = false;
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
}: {
  playing: boolean;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={playing ? "Pause background film" : "Play background film"}
      className={`absolute grid place-items-center w-11 h-11 rounded-full border border-white/30 bg-[rgba(10,30,43,0.45)] text-white/85 backdrop-blur-md hover:bg-[rgba(10,30,43,0.7)] hover:text-white transition-colors cursor-pointer ${className}`}
    >
      {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
    </button>
  );
}
