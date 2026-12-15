import React from 'react';
import type { GetServerSideProps } from 'next';
import SiteShell from '@/components/landing/SiteShell';
import HeroSection from '@/components/landing/HeroSection';
import TrustStrip from '@/components/landing/TrustStrip';
import ProblemContrast from '@/components/landing/ProblemContrast';
import TechBento from '@/components/landing/TechBento';
import IndustryHubGrid from '@/components/landing/IndustryHubGrid';
import ComparisonSection from '@/components/landing/ComparisonSection';
import PricingSection from '@/components/landing/PricingSection';
import StepsAndFaq, { LANDING_FAQS } from '@/components/landing/StepsAndFaq';
import FinalCtaBanner from '@/components/landing/FinalCtaBanner';
import { BackendPublicPlan, loadPublicPlansForPage } from '@/config/qmova-pricing';

interface LandingPageProps {
  initialPlans: BackendPublicPlan[];
}

export default function LandingPage({ initialPlans }: LandingPageProps) {
  return (
    <SiteShell
      title="Qmova | One Intelligent Flow for Every Online Booking & On-Site Walk-In"
      description="Qmova powers custom white-label booking flows for scheduled appointments and instant QR walk-in check-ins — automated with WhatsApp, Email, and 24/7 AI customer care. No apps. No hardware."
      keywords={[
        'queue management software',
        'white label appointment booking',
        'virtual queue system',
        'smart waiting room software',
        'whatsapp queue tickets',
        'qr code walk in check in',
        'waitwhile alternative',
        'qminder alternative',
        'clinic patient queue management',
      ]}
      faq={LANDING_FAQS}
      currency="USD"
    >
      <HeroSection />
      <TrustStrip />
      <ProblemContrast />
      <TechBento />
      <IndustryHubGrid />
      <ComparisonSection />
      <PricingSection initialPlans={initialPlans} />
      <StepsAndFaq />
      <FinalCtaBanner />
    </SiteShell>
  );
}

export const getServerSideProps: GetServerSideProps<LandingPageProps> = async () => ({
  props: { initialPlans: await loadPublicPlansForPage() },
});
