import { Gloock } from "next/font/google";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { MOODS } from "@/components/landing/site/moods";
import SalonScene from "@/components/landing/site/scenes/SalonScene";
import { salons } from "@/content/industries";

// High-contrast, like a barbershop window. Loaded here, not in _app, so only this page downloads it.
const face = Gloock({ subsets: ["latin"], weight: "400", display: "swap" });

export default function Page({ plans }: PlansProps) {
  return (
    <IndustryPage
      pack={salons}
      plans={plans}
      mood={MOODS.salons}
      face={{ family: face.style.fontFamily, tracking: "-0.01em" }}
      scene={<SalonScene />}
    />
  );
}

export const getStaticProps = industryStaticProps;
