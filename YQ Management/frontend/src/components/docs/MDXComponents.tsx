import React from 'react';
import Callout from './Callout';
import Mermaid from './Mermaid';
import VersionHistory from './VersionHistory';
import ContactEmail, { SiteAddress } from './ContactEmail';
import RelatedDocs from './RelatedDocs';

export const MDXComponents = {
  Callout,
  Mermaid,
  VersionHistory,
  RelatedDocs,
  ContactEmail,
  SiteAddress,
  a: ({ className, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a
      {...props}
      className={
        className ||
        'text-[#9A6000] underline decoration-[#F5A623]/60 underline-offset-4 hover:text-[#0A1E2B] hover:decoration-[#0A1E2B] transition-colors'
      }
    />
  ),
};
