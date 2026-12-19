import type { GetStaticProps } from "next";
import { loadPublicPlansForPage, type BackendPublicPlan } from "@/config/qmova-pricing";

export interface PlansProps {
  plans: BackendPublicPlan[];
}

/** Industry pages are static; the plan card refreshes from live plans every hour. */
export const industryStaticProps: GetStaticProps<PlansProps> = async () => ({
  props: { plans: await loadPublicPlansForPage() },
  revalidate: 3600,
});
