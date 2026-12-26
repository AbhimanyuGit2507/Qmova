import React from "react";

/** Signal yellow: "it is your turn". Also `--call` in globals.css. */
export const SIGNAL = "#FFC629";

/** The ring of the Q and the letters, drawn at nearly the same thickness. */
const LETTERS =
  "M75.4 -24A18.5 18.5 0 0 0 53 -1.6A39 39 0 1 1 75.4 -24ZM39 -61A23 23 0 1 0 39 -15A23 23 0 1 0 39 -61ZM90.46 -1.3V-28.2C90.46 -40.24 100.42 -50 112.71 -50C125 -50 134.96 -40.24 134.96 -28.2V-1.3Q134.96 0 133.66 0H121.26Q119.96 0 119.96 -1.3V-27.16C119.96 -31.32 116.72 -34.7 112.71 -34.7C108.71 -34.7 105.46 -31.32 105.46 -27.16V-1.3Q105.46 0 104.16 0H91.76Q90.46 0 90.46 -1.3ZM119.96 -1.3V-28.2C119.96 -40.24 129.92 -50 142.21 -50C154.5 -50 164.46 -40.24 164.46 -28.2V-1.3Q164.46 0 163.16 0H150.76Q149.46 0 149.46 -1.3V-27.16C149.46 -31.32 146.22 -34.7 142.21 -34.7C138.21 -34.7 134.96 -31.32 134.96 -27.16V-1.3Q134.96 0 133.66 0H121.26Q119.96 0 119.96 -1.3ZM90.46 -26.2V-48.7Q90.46 -50 91.76 -50H112.71V-36.5H105.46V-26.2ZM195.96 -51C210.04 -51 221.46 -39.36 221.46 -25C221.46 -10.64 210.04 1 195.96 1C181.88 1 170.46 -10.64 170.46 -25C170.46 -39.36 181.88 -51 195.96 -51ZM195.96 -35.7C190.16 -35.7 185.46 -30.91 185.46 -25C185.46 -19.09 190.16 -14.3 195.96 -14.3C201.76 -14.3 206.46 -19.09 206.46 -25C206.46 -30.91 201.76 -35.7 195.96 -35.7ZM223.08 -48.66Q222.66 -50 224.06 -50L237.76 -50Q239.16 -50 239.43 -48.63L245.66 -17.25L251.89 -48.63Q252.16 -50 253.56 -50L267.26 -50Q268.66 -50 268.25 -48.66L253.58 -1.34Q253.16 0 251.76 0L239.56 0Q238.16 0 237.75 -1.34ZM295.11 -51C309.06 -51 320.36 -39.58 320.36 -25.5V-1.3Q320.36 0 319.06 0H295.11C281.17 0 269.86 -11.42 269.86 -25.5C269.86 -39.58 281.17 -51 295.11 -51ZM295.11 -35.7C289.45 -35.7 284.86 -31.13 284.86 -25.5C284.86 -19.87 289.45 -15.3 295.11 -15.3C300.77 -15.3 305.36 -19.87 305.36 -25.5C305.36 -31.13 300.77 -35.7 295.11 -35.7Z";

/** The person whose turn it is. */
const DOT =
  "M70.96 -21.04A15 15 0 1 1 70.96 8.96A15 15 0 1 1 70.96 -21.04Z";

const [X, Y, WIDTH, HEIGHT] = [0, -77, 320.4, 86.0];

/**
 * The Qmova logo as one vector shape: a ring of people waiting, and the one
 * being called. The letters take `ink` and the dot takes `accent`, so the logo
 * can follow the page it sits on. scripts/og-images.mjs and the files in
 * public/ use the same shape.
 */
export function Wordmark({
  height,
  ink = "currentColor",
  accent = SIGNAL,
  className,
}: {
  height: number;
  ink?: string;
  accent?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox={`${X} ${Y} ${WIDTH} ${HEIGHT}`}
      width={Math.round((height * WIDTH) / HEIGHT)}
      height={height}
      className={className}
      role="img"
      aria-label="Qmova"
      focusable="false"
    >
      <path fill={ink} d={LETTERS} />
      <path fill={accent} d={DOT} />
    </svg>
  );
}
