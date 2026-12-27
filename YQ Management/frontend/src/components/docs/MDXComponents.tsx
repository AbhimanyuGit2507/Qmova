import React from 'react';
import Callout from './Callout';
import ContactEmail, { SiteAddress } from './ContactEmail';
import RelatedDocs from './RelatedDocs';

export const MDXComponents = {
  Callout,
  RelatedDocs,
  ContactEmail,
  SiteAddress,
  a: ({ className, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a
      {...props}
      className={
        className ||
        'text-[#14245C] underline decoration-[#FFC629]/60 underline-offset-4 hover:text-[#0E1733] hover:decoration-[#0E1733] transition-colors'
      }
    />
  ),
};
