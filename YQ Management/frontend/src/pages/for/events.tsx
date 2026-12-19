import { Bricolage_Grotesque } from "next/font/google";
import type React from "react";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { events } from "@/content/industries";

// Loaded here, not in _app, so only this page downloads it.
const face = Bricolage_Grotesque({ subsets: ["latin"], axes: ["wdth"], display: "swap" });

const mood = {
  "--qi-display": face.style.fontFamily,
  "--qi-accent": "#FF7A52",
  "--qi-accent-ink": "#C2411D",
  "--qi-tint": "#FBF2EE",
  "--qi-display-weight": "650",
  "--qi-display-stretch": "78%",
  "--qi-display-tracking": "-0.035em",
} as React.CSSProperties;

export default function Page({ plans }: PlansProps) {
  return <IndustryPage pack={events} plans={plans} mood={mood} />;
}

export const getStaticProps = industryStaticProps;
