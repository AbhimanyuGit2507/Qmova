import React from 'react';
import type { GetServerSideProps } from 'next';
import { MotionConfig } from 'framer-motion';
import SEO from '@/components/SEO';
import Navbar from '@/components/landing/Navbar';
import HeroSection from '@/components/landing/HeroSection';
import TrustStrip from '@/components/landing/TrustStrip';
import ProblemContrast from '@/components/landing/ProblemContrast';
import TechBento from '@/components/landing/TechBento';
import IndustryHubGrid from '@/components/landing/IndustryHubGrid';
import ComparisonSection from '@/components/landing/ComparisonSection';
import PricingSection from '@/components/landing/PricingSection';
import StepsAndFaq, { LANDING_FAQS } from '@/components/landing/StepsAndFaq';
import FinalCtaBanner from '@/components/landing/FinalCtaBanner';
import LandingFooter from '@/components/landing/LandingFooter';
import {
  BackendPublicPlan,
  FALLBACK_PLANS_BY_CURRENCY,
  getApiBaseUrl,
} from '@/config/qmova-pricing';

interface LandingPageProps {
  initialPlans: BackendPublicPlan[];
}

export default function LandingPage({ initialPlans }: LandingPageProps) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="qmova-landing min-h-screen flex flex-col scroll-smooth selection:bg-blue-600/15 selection:text-[#1D4ED8]">
        <SEO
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
        />

        <Navbar />

        <main className="flex-1">
          <HeroSection />
          <TrustStrip />
          <ProblemContrast />
          <TechBento />
          <IndustryHubGrid />
          <ComparisonSection />
          <PricingSection initialPlans={initialPlans} />
          <StepsAndFaq />
          <FinalCtaBanner />
        </main>

        <LandingFooter />
      </div>
    </MotionConfig>
  );
}

export const getServerSideProps: GetServerSideProps<LandingPageProps> = async () => {
  const baseUrl = getApiBaseUrl();
  let initialPlans: BackendPublicPlan[] = FALLBACK_PLANS_BY_CURRENCY.USD;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`${baseUrl}/public/plans?currency=USD`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as BackendPublicPlan[];
      if (Array.isArray(data) && data.length > 0) {
        initialPlans = data.slice().sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
      }
    }
  } catch {
    // Fallback to static USD plans if backend is unreachable during SSR
  }

  return {
    props: {
      initialPlans,
    },
  };
};
