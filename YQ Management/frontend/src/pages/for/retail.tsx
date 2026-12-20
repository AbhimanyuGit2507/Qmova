import type React from "react";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { retail } from "@/content/industries";

const mood = {
  "--qi-accent": "#B9E8EA",
  "--qi-accent-ink": "#1D6066",
  "--qi-tint": "#F1F7F7",
  "--qi-accent-style": "italic",
} as React.CSSProperties;

export default function Page({ plans }: PlansProps) {
  return <IndustryPage pack={retail} plans={plans} mood={mood} />;
}

export const getStaticProps = industryStaticProps;
