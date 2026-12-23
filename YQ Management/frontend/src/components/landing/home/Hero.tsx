import React from "react";
import Head from "next/head";
import Link from "next/link";
import {
  FilmToggle,
  starField,
  useBackgroundFilm,
} from "@/components/landing/site/film";

const MEDIA = "/media/landing";
const POSTER = `${MEDIA}/reception-poster.webp`;

const STARS = starField(90);

export default function Hero() {
  const { videoRef, started, playing, toggle } = useBackgroundFilm(
    `${MEDIA}/reception`,
  );

  return (
    <section className="qh-hero" aria-labelledby="hero-title">
      <Head>
        <link
          rel="preload"
          as="image"
          href={POSTER}
          type="image/webp"
          fetchPriority="high"
        />
      </Head>

      <div
        className="qh-hero-stars"
        style={{ backgroundImage: STARS }}
        aria-hidden="true"
      />
      <video
        ref={videoRef}
        className="qh-hero-film"
        muted
        loop
        playsInline
        preload="none"
        poster={POSTER}
        aria-hidden="true"
        tabIndex={-1}
      ></video>

      <div className="qm-container qh-hero-copy">
        <h1 id="hero-title" className="qh-display qh-hero-title">
          <span className="qh-rise" style={{ "--i": 0 } as React.CSSProperties}>
            Patient queues
          </span>{" "}
          <span className="qh-rise" style={{ "--i": 1 } as React.CSSProperties}>
            and bookings,
          </span>{" "}
          <span
            className="qh-rise qh-lamp"
            style={{ "--i": 2 } as React.CSSProperties}
          >
            without the crowded room.
          </span>
        </h1>

        <p
          className="qh-hero-sub qh-rise"
          style={{ "--i": 4 } as React.CSSProperties}
        >
          Queue and appointment software for clinics, and for any front desk
          with a line. People join by QR code or at the desk, see their place
          on their phone, and get called when it is their turn.
        </p>

        <div
          className="qh-rise mt-6 md:mt-8 flex flex-col sm:flex-row items-center justify-center gap-3"
          style={{ "--i": 5 } as React.CSSProperties}
        >
          <Link
            href="/register"
            className="qm-btn qm-btn-primary qh-btn-lg w-full sm:w-auto"
          >
            Start free trial
          </Link>
          <Link
            href="/demo"
            className="qm-btn qh-btn-ghost qh-btn-lg w-full sm:w-auto"
          >
            Try the demo
          </Link>
        </div>

        <p
          className="qh-rise mt-3.5 mx-auto w-fit rounded-full px-4 py-1.5 text-[13.5px] text-white/90 max-sm:bg-[rgba(6,20,29,0.72)]"
          style={
            {
              "--i": 6,
              textShadow: "0 1px 12px rgba(6,20,29,0.7)",
            } as React.CSSProperties
          }
        >
          14 days free. No card needed. Nothing to install.
        </p>
      </div>

      {started && (
        <FilmToggle
          playing={playing}
          onToggle={toggle}
          className="left-4 md:left-6 bottom-12 md:bottom-14"
        />
      )}
    </section>
  );
}
