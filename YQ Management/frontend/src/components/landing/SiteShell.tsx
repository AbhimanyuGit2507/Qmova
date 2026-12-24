import React, { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import SEO from "@/components/SEO";
import Navbar from "./Navbar";
import LandingFooter from "./LandingFooter";

type SeoProps = React.ComponentProps<typeof SEO>;

/**
 * The public website frame: night meadow theme, scroll rail, one header, one footer.
 * `clearNav` lets the header float over a dark hero at the top of the page.
 */
export default function SiteShell({
  children,
  clearNav = false,
  ...seo
}: SeoProps & { children: React.ReactNode; clearNav?: boolean }) {
  useEffect(() => {
    document.body.dataset.siteSurface = "marketing";
    return () => {
      delete document.body.dataset.siteSurface;
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="qmova-landing min-h-screen flex flex-col selection:bg-[#F5A623]/30 selection:text-[#06141D]">
        <a href="#main" className="qh-skip">
          Skip to the main content
        </a>
        <div className="qm-scroll-progress" aria-hidden="true" />
        <SEO {...seo} />
        <Navbar clear={clearNav} />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">{children}</main>
        <LandingFooter />
      </div>
    </MotionConfig>
  );
}
