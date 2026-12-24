import { Barlow_Condensed } from "next/font/google";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { MOODS } from "@/components/landing/site/moods";
import RepairScene from "@/components/landing/site/scenes/RepairScene";
import { repairShops } from "@/content/industries";

// Drawn from Californian number plates and road signs. Loaded here, not in _app, so only this page downloads it.
const face = Barlow_Condensed({ subsets: ["latin"], weight: ["700"], display: "swap" });

export default function Page({ plans }: PlansProps) {
  return (
    <IndustryPage
      pack={repairShops}
      plans={plans}
      mood={MOODS.repairShops}
      face={{ family: face.style.fontFamily, weight: 700, tracking: "-0.015em", leading: 0.98, scale: 1.2 }}
      scene={<RepairScene />}
    />
  );
}

export const getStaticProps = industryStaticProps;
