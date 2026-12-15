import React from 'react';
import SiteShell from './landing/SiteShell';

interface MarketingLayoutProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
  keywords?: string[] | string;
  breadcrumbs?: Array<{ name: string; url: string }>;
  faq?: Array<{ question: string; answer: string }>;
}

/** Public marketing and legal pages share the landing page's header, footer and light theme. */
export default function MarketingLayout({ children, ...seo }: MarketingLayoutProps) {
  return <SiteShell {...seo}>{children}</SiteShell>;
}
