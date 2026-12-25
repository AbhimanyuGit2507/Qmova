import React from "react";

/**
 * The Qmova wordmark as one vector shape. The letters take `ink`, and the V, A
 * and tail of the Q take `accent`, so the logo can follow the page it sits on.
 * The product itself keeps the brand blue.
 */
export const BRAND_BLUE = "#1571FF";

/** Q, M and O. */
export const LETTERS =
  "M112 117H58.5A56.5 56.5 0 0 1 58.5 4H102.5A56.5 56.5 0 0 1 146.4 96.1L131.6 84.1A37.5 37.5 0 0 0 102.5 23H58.5A37.5 37.5 0 0 0 58.5 98H95Z" +
  "M194 10H213L266 59L319 10H338V114H320V31L266 81L212 31V114H194Z" +
  "M419 10H472A52 52 0 0 1 472 114H419A52 52 0 0 1 419 10ZM419 27.5A34.5 34.5 0 0 0 419 96.5H472A34.5 34.5 0 0 0 472 27.5Z";

/** The tail of the Q, V and A. */
export const STROKES =
  "M87 75H111.5L163.5 121.5H139.5Z" +
  "M525.5 10H544.5L602.5 97L660.5 10H679.5L610.5 113H594.5Z" +
  "M719.5 10H736.5L800 113H781L728 30L675 113H656Z";

const WIDTH = 800;
const HEIGHT = 124;

export function Wordmark({
  height,
  ink = "currentColor",
  accent = BRAND_BLUE,
  className,
}: {
  height: number;
  ink?: string;
  accent?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={Math.round((height * WIDTH) / HEIGHT)}
      height={height}
      className={className}
      role="img"
      aria-label="Qmova"
      focusable="false"
    >
      <path fill={ink} fillRule="evenodd" d={LETTERS} />
      <path fill={accent} d={STROKES} />
    </svg>
  );
}
