import { Fraunces } from "next/font/google";
import type React from "react";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { restaurants } from "@/content/industries";

// Loaded here, not in _app, so only this page downloads it.
const face = Fraunces({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], display: "swap" });

const mood = {
  "--qi-display": face.style.fontFamily,
  "--qi-accent": "#FFD38A",
  "--qi-accent-ink": "#9A5B12",
  "--qi-tint": "#FBF6EC",
  "--qi-accent-style": "italic",
  "--qi-display-tracking": "-0.03em",
} as React.CSSProperties;

export default function Page({ plans }: PlansProps) {
  return <IndustryPage pack={restaurants} plans={plans} mood={mood} />;
}

export const getStaticProps = industryStaticProps;
