import React from 'react';
import { SITE, contactLink, type ContactRole } from '@/config/site';

const LINK =
  'text-[#14245C] underline decoration-[#FFC629]/60 underline-offset-4 hover:text-[#0E1733] hover:decoration-[#0E1733] transition-colors';

/** The mailbox for a role, or a link to the contact form when none is set up. */
export default function ContactEmail({ role = 'support', className }: { role?: ContactRole; className?: string }) {
  const { href, label } = contactLink(role);
  return (
    <a href={href} className={className ?? LINK}>
      {label}
    </a>
  );
}

/** The public web address, so documents never hard-code a domain. */
export function SiteAddress({ path = '' }: { path?: string }) {
  return (
    <a href={path || '/'} className={LINK}>
      {`${SITE.host}${path}`}
    </a>
  );
}
