import type React from "react";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { retail } from "@/content/industries";

const mood = {
  "--qi-accent": "#A9D6D8",
  "--qi-accent-ink": "#256E73",
  "--qi-tint": "#F1F7F7",
  "--qi-accent-style": "italic",
} as React.CSSProperties;

export default function Page({ plans }: PlansProps) {
  return <IndustryPage pack={retail} plans={plans} mood={mood} />;
}

export const getStaticProps = industryStaticProps;
