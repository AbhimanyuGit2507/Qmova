import { Newsreader } from "next/font/google";
import type React from "react";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { hospitals } from "@/content/industries";

// Loaded here, not in _app, so only this page downloads it.
const face = Newsreader({ subsets: ["latin"], weight: "400", style: ["normal"], display: "swap" });

const mood = {
  "--qi-display": face.style.fontFamily,
  "--qi-accent": "#A9D3E8",
  "--qi-accent-ink": "#2C6A86",
  "--qi-tint": "#F0F5F8",
  "--qi-accent-style": "normal",
  "--qi-display-tracking": "-0.025em",
} as React.CSSProperties;

export default function Page({ plans }: PlansProps) {
  return <IndustryPage pack={hospitals} plans={plans} mood={mood} />;
}

export const getStaticProps = industryStaticProps;
