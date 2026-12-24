import { Besley } from "next/font/google";
import IndustryPage from "@/components/landing/site/IndustryPage";
import { industryStaticProps, type PlansProps } from "@/components/landing/site/industryStatic";
import { MOODS } from "@/components/landing/site/moods";
import BankScene from "@/components/landing/site/scenes/BankScene";
import { banks } from "@/content/industries";

// A Clarendon, the letter of ledgers and banknotes. Loaded here, not in _app, so only this page downloads it.
const face = Besley({ subsets: ["latin"], weight: ["600"], display: "swap" });

export default function Page({ plans }: PlansProps) {
  return (
    <IndustryPage
      pack={banks}
      plans={plans}
      mood={MOODS.banks}
      face={{ family: face.style.fontFamily, weight: 600, tracking: "-0.03em", scale: 0.88 }}
      scene={<BankScene />}
    />
  );
}

export const getStaticProps = industryStaticProps;
