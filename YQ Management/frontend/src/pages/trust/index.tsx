import React from 'react';
import { MDXRemote, MDXRemoteSerializeResult } from 'next-mdx-remote';
import LegalDocumentShell from '@/components/legal/LegalDocumentShell';
import { MDXComponents } from '@/components/docs/MDXComponents';
import { makePolicyStaticProps } from '@/lib/policy-props';

interface PolicyPageProps {
  title: string;
  description?: string;
  lastUpdated?: string | null;
  source: MDXRemoteSerializeResult;
}

const IN_SHORT = [
  'Your customer data stays yours. You decide what is collected and why.',
  'Messages go out from your own WhatsApp number, not from a shared one.',
  'We work by the rules of POPIA and GDPR, and there is a data agreement you can read before you sign up.',
  'We publish a list of the outside companies that help us run the service.',
  'You can check at any moment whether the service is working, on the status page.',
  'We hold no certificates such as SOC 2, ISO 27001 or HIPAA, and we do not pretend to.',
];

export default function TrustCenterPage({ title, description, lastUpdated, source }: PolicyPageProps) {
  return (
    <LegalDocumentShell title={title} description={description} lastUpdated={lastUpdated ?? undefined} eyebrow="Trust Center" seoTitle="Trust centre: privacy, security and uptime at Qmova" inShort={IN_SHORT}>
      <MDXRemote {...source} components={MDXComponents} />
    </LegalDocumentShell>
  );
}

export const getStaticProps = makePolicyStaticProps(
  ['trust', 'index'],
  'Trust Center',
  'Transparency across Qmova reliability, privacy standards, encryption, and compliance.',
);
