import { Newsreader } from "next/font/google";
import type React from "react";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { clinics } from "@/content/industries";

// Loaded here, not in _app, so only this page downloads it.
const face = Newsreader({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], display: "swap" });

const mood = {
  "--qi-display": face.style.fontFamily,
  "--qi-accent": "#A8DCC8",
  "--qi-accent-ink": "#2F7D66",
  "--qi-tint": "#F1F7F4",
  "--qi-accent-style": "italic",
  "--qi-display-tracking": "-0.025em",
} as React.CSSProperties;

export default function Page({ plans }: PlansProps) {
  return <IndustryPage pack={clinics} plans={plans} mood={mood} />;
}

export const getStaticProps = industryStaticProps;
