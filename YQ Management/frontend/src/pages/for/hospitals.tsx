import { Overpass } from "next/font/google";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { MOODS } from "@/components/landing/site/moods";
import HospitalScene from "@/components/landing/site/scenes/HospitalScene";
import { hospitals } from "@/content/industries";

// A road-sign face, for a page about finding the way. Loaded here, not in _app, so only this page downloads it.
const face = Overpass({ subsets: ["latin"], weight: ["800"], display: "swap" });

export default function Page({ plans }: PlansProps) {
  return (
    <IndustryPage
      pack={hospitals}
      plans={plans}
      mood={MOODS.hospitals}
      face={{ family: face.style.fontFamily, weight: 800, tracking: "-0.03em", scale: 0.92 }}
      scene={<HospitalScene />}
      sceneAt="below"
    />
  );
}

export const getStaticProps = industryStaticProps;
