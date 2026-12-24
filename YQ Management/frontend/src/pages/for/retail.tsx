import { Gabarito } from "next/font/google";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { MOODS } from "@/components/landing/site/moods";
import RetailScene from "@/components/landing/site/scenes/RetailScene";
import { retail } from "@/content/industries";

// Friendly shop-sign letters. Loaded here, not in _app, so only this page downloads it.
const face = Gabarito({ subsets: ["latin"], weight: ["700"], display: "swap" });

export default function Page({ plans }: PlansProps) {
  return (
    <IndustryPage
      pack={retail}
      plans={plans}
      mood={MOODS.retail}
      face={{ family: face.style.fontFamily, weight: 700, tracking: "-0.025em", scale: 1.02 }}
      scene={<RetailScene />}
    />
  );
}

export const getStaticProps = industryStaticProps;
