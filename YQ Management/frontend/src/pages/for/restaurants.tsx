import { Young_Serif } from "next/font/google";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { MOODS } from "@/components/landing/site/moods";
import RestaurantScene from "@/components/landing/site/scenes/RestaurantScene";
import { restaurants } from "@/content/industries";

// Heavy and warm, like a painted menu board. Loaded here, not in _app, so only this page downloads it.
const face = Young_Serif({ subsets: ["latin"], weight: "400", display: "swap" });

export default function Page({ plans }: PlansProps) {
  return (
    <IndustryPage
      pack={restaurants}
      plans={plans}
      mood={MOODS.restaurants}
      face={{ family: face.style.fontFamily, tracking: "-0.015em", scale: 0.95 }}
      scene={<RestaurantScene />}
    />
  );
}

export const getStaticProps = industryStaticProps;
