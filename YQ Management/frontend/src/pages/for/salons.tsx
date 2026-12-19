import { Bodoni_Moda } from "next/font/google";
import type React from "react";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { salons } from "@/content/industries";

// Loaded here, not in _app, so only this page downloads it.
const face = Bodoni_Moda({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], display: "swap" });

const mood = {
  "--qi-display": face.style.fontFamily,
  "--qi-accent": "#F0B3A0",
  "--qi-accent-ink": "#A8563F",
  "--qi-tint": "#FBF4F1",
  "--qi-display-style": "italic",
  "--qi-display-tracking": "-0.03em",
} as React.CSSProperties;

export default function Page({ plans }: PlansProps) {
  return <IndustryPage pack={salons} plans={plans} mood={mood} />;
}

export const getStaticProps = industryStaticProps;
