import type React from "react";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { banks } from "@/content/industries";

const mood = {
  "--qi-accent": "#9CC3EA",
  "--qi-accent-ink": "#1F5C99",
  "--qi-tint": "#F1F5FA",
} as React.CSSProperties;

export default function Page({ plans }: PlansProps) {
  return <IndustryPage pack={banks} plans={plans} mood={mood} />;
}

export const getStaticProps = industryStaticProps;
