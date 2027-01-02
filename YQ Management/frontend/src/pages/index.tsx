import React from "react";
import type { GetStaticProps } from "next";
import SiteShell from "@/components/landing/SiteShell";
import Hero from "@/components/landing/home/Hero";
import Explainer from "@/components/landing/home/Explainer";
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
      title="Qmova | Patient queue and appointment system for clinics"
      description="Queue and appointment software for clinics and busy front desks. Patients join by QR code, see their place on their phone and are called on your waiting-room TV."
      keywords={[
        "queue management software",
        "clinic queue management system",
        "patient queue system",
        "virtual queue system",
        "whatsapp queue tickets",
        "qr code walk in check in",
        "lobby tv voice announcements",
        "doctor waiting room tv display",
      ]}
      faq={LANDING_FAQS}
      offers={initialPlans}
    >
      <Hero />
      <Explainer />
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

/** Kept ready and renewed every five minutes, so the page opens at once. */
export const getStaticProps: GetStaticProps<LandingPageProps> = async () => ({
  props: { initialPlans: await loadPublicPlansForPage() },
  revalidate: 300,
});
