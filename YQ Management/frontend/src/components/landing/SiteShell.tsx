import React, { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import SEO from "@/components/SEO";
import Navbar, { type LogoColors } from "./Navbar";
import LandingFooter from "./LandingFooter";

type SeoProps = React.ComponentProps<typeof SEO>;

/**
 * The public website frame: night meadow theme, scroll rail, one header, one footer.
 * `clearNav` lets the header float over a dark hero at the top of the page.
 * `navGround` colours the header like a light hero until the page is scrolled.
 * `logo` gives the header logo the colours of the page.
 */
export default function SiteShell({
  children,
  clearNav = false,
  navGround,
  logo,
  ...seo
}: SeoProps & { children: React.ReactNode; clearNav?: boolean; navGround?: string; logo?: { hero: LogoColors; scrolled: LogoColors } }) {
  useEffect(() => {
    document.body.dataset.siteSurface = "marketing";
    return () => {
      delete document.body.dataset.siteSurface;
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="qmova-landing min-h-screen flex flex-col selection:bg-[#FFC629]/30 selection:text-[#090E20]">
        <a href="#main" className="qh-skip">
          Skip to the main content
        </a>
        <div className="qm-scroll-progress" aria-hidden="true" />
        <SEO {...seo} />
        <Navbar clear={clearNav} ground={navGround} logo={logo} />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">{children}</main>
        <LandingFooter />
      </div>
    </MotionConfig>
  );
}
