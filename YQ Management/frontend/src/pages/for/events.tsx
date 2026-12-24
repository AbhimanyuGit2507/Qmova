import { Big_Shoulders } from "next/font/google";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { MOODS } from "@/components/landing/site/moods";
import EventsScene from "@/components/landing/site/scenes/EventsScene";
import { events } from "@/content/industries";

// A poster face. Loaded here, not in _app, so only this page downloads it.
const face = Big_Shoulders({ subsets: ["latin"], weight: ["800"], display: "swap" });

export default function Page({ plans }: PlansProps) {
  return (
    <IndustryPage
      pack={events}
      plans={plans}
      mood={MOODS.events}
      face={{ family: face.style.fontFamily, weight: 800, tracking: "-0.01em", leading: 0.96, scale: 1.3 }}
      scene={<EventsScene />}
      sceneAt="below"
    />
  );
}

export const getStaticProps = industryStaticProps;
