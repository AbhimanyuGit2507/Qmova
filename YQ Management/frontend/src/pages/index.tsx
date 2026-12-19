import React from "react";
import type { GetServerSideProps } from "next";
import SiteShell from "@/components/landing/SiteShell";
import Hero from "@/components/landing/home/Hero";
import ProductTabs from "@/components/landing/home/ProductTabs";
import {
  Faq,
  FinalCta,
  GettingStarted,
  Industries,
  Integrations,
  LANDING_FAQS,
  Roles,
  Why,
} from "@/components/landing/home/Sections";
import PricingSection from "@/components/landing/PricingSection";
import {
  BackendPublicPlan,
  loadPublicPlansForPage,
} from "@/config/qmova-pricing";

interface LandingPageProps {
  initialPlans: BackendPublicPlan[];
}

export default function LandingPage({ initialPlans }: LandingPageProps) {
  return (
    <SiteShell
      clearNav
      title="Qmova | AI-Powered Customer Flow OS for Bookings, Walk-Ins & Journeys"
      description="Unite white-label online bookings, geofenced QR walk-ins, multi-stage service journeys, bilingual AI voice lobby TVs, and WhatsApp care in one calm platform. No hardware to buy."
      keywords={[
        "queue management software",
        "customer flow orchestration",
        "white label appointment booking",
        "virtual queue system",
        "ai operations copilot",
        "whatsapp queue tickets",
        "qr code walk in check in",
        "lobby tv voice announcements",
        "waitwhile alternative",
        "qminder alternative",
      ]}
      faq={LANDING_FAQS}
      currency="USD"
    >
      <Hero />
      <ProductTabs />
      <Industries />
      <Why />
      <Roles />
      <Integrations />
      <GettingStarted />
      <PricingSection initialPlans={initialPlans} />
      <Faq />
      <FinalCta />
    </SiteShell>
  );
}

export const getServerSideProps: GetServerSideProps<
  LandingPageProps
> = async () => ({
  props: { initialPlans: await loadPublicPlansForPage() },
});
