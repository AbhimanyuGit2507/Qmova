import { Barlow_Semi_Condensed } from "next/font/google";
import type React from "react";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { repairShops } from "@/content/industries";

// Loaded here, not in _app, so only this page downloads it.
const face = Barlow_Semi_Condensed({ subsets: ["latin"], weight: "600", display: "swap" });

const mood = {
  "--qi-display": face.style.fontFamily,
  "--qi-accent": "#FFC046",
  "--qi-accent-ink": "#8A5A00",
  "--qi-tint": "#F5F4EF",
  "--qi-display-weight": "600",
  "--qi-display-tracking": "-0.015em",
} as React.CSSProperties;

export default function Page({ plans }: PlansProps) {
  return <IndustryPage pack={repairShops} plans={plans} mood={mood} />;
}

export const getStaticProps = industryStaticProps;
