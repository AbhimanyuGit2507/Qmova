import React from "react";
import {
  FilmToggle,
  useBackgroundFilm,
  type FilmCut,
} from "@/components/landing/site/film";

const FILM = "/media/landing/explainer";
/** The phone copy is a taller film. The CSS below changes shape at the same width (Tailwind `sm`). */
const CUT: FilmCut = { below: 640, small: "phone", large: "wide", visible: 0.35 };

/** The silent film that shows each problem and what Qmova does about it. */
export default function Explainer() {
  const { videoRef, started, playing, toggle } = useBackgroundFilm(FILM, CUT);

  return (
    <section
      id="see-how-it-works"
      className="qh-sheet qh-section scroll-mt-16"
      aria-labelledby="explainer-title"
    >
      <div className="qm-container">
        <h2 id="explainer-title" className="qh-display qh-h2 text-center">
          See how it works.
        </h2>

        <div className="relative mt-6 md:mt-8 mx-auto max-w-[1100px] aspect-[4/5] sm:aspect-video overflow-hidden rounded-[22px] sm:rounded-[32px] bg-[#C4CBE4] shadow-[0_40px_90px_-40px_rgba(14,23,51,0.45)]">
          <picture>
            <source media="(max-width: 639px)" srcSet={`${FILM}-phone.webp`} />
            <img
              src={`${FILM}-wide.webp`}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover"
            />
          </picture>
          <video
            ref={videoRef}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${started ? "opacity-100" : "opacity-0"}`}
            muted
            loop
            playsInline
            preload="none"
            aria-hidden="true"
            tabIndex={-1}
          ></video>
          <FilmToggle
            playing={playing}
            onToggle={toggle}
            name="film"
            className="right-3 bottom-3 sm:right-5 sm:bottom-5"
          />
        </div>

        {/* The film has no sound and its words are part of the picture. */}
        <div className="sr-only">
          <p>What the film shows:</p>
          <ul>
            <li>
              Customers wait in long lines, and some give up and leave. With
              Qmova, customers join by QR code and wait anywhere. Customers are
              notified on phone and TV, and check in with one scan.
            </li>
            <li>
              Customers book appointments but never show up. Qmova collects a
              deposit at the time of booking, paid directly into your Stripe or
              Paystack account.
            </li>
            <li>
              Customer messages go unanswered. Qmova&rsquo;s AI assistant
              replies and books appointments, day and night. Your team can step
              in at any time.
            </li>
            <li>
              Patients lose their way between departments. Qmova guides each
              patient from reception to pharmacy.
            </li>
            <li>
              Manage the entire day from one screen: bookings, walk-ins,
              payments and reports.
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
