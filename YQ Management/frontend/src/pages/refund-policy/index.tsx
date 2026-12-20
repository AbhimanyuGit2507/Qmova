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

export default function RefundPolicyPage({ title, description, lastUpdated, source }: PolicyPageProps) {
  return (
    <LegalDocumentShell title={title} description={description} lastUpdated={lastUpdated ?? undefined} eyebrow="Billing & Refunds">
      <MDXRemote {...source} components={MDXComponents} />
    </LegalDocumentShell>
  );
}

export const getStaticProps = makePolicyStaticProps(
  ['legal', 'refund-policy'],
  'Refund Policy',
  'Subscription cancellations, billing adjustments, and refund guidelines for Qmova plans.',
);
