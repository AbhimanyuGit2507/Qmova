import { Atkinson_Hyperlegible } from "next/font/google";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { MOODS } from "@/components/landing/site/moods";
import ClinicScene from "@/components/landing/site/scenes/ClinicScene";
import { clinics } from "@/content/industries";

// Drawn by the Braille Institute to be read easily, which is what a waiting room needs. Loaded here, not in _app, so only this page downloads it.
const face = Atkinson_Hyperlegible({ subsets: ["latin"], weight: "700", display: "swap" });

export default function Page({ plans }: PlansProps) {
  return (
    <IndustryPage
      pack={clinics}
      plans={plans}
      mood={MOODS.clinics}
      face={{ family: face.style.fontFamily, weight: 700, tracking: "-0.025em", scale: 0.94 }}
      scene={<ClinicScene />}
    />
  );
}

export const getStaticProps = industryStaticProps;
