import React from 'react';
import { MotionConfig } from 'framer-motion';
import SEO from '@/components/SEO';
import Navbar from './Navbar';
import LandingFooter from './LandingFooter';

type SeoProps = React.ComponentProps<typeof SEO>;

/** The public website frame: light porcelain theme, one header, one footer. */
export default function SiteShell({ children, ...seo }: SeoProps & { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="qmova-landing min-h-screen flex flex-col selection:bg-blue-600/15 selection:text-[#1D4ED8]">
        <SEO {...seo} />
        <Navbar />
        <main className="flex-1">{children}</main>
        <LandingFooter />
      </div>
    </MotionConfig>
  );
}
