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

export default function TermsPage({ title, description, lastUpdated, source }: PolicyPageProps) {
  return (
    <LegalDocumentShell title={title} description={description} lastUpdated={lastUpdated ?? undefined} eyebrow="Terms & Agreements">
      <MDXRemote {...source} components={MDXComponents} />
    </LegalDocumentShell>
  );
}

export const getStaticProps = makePolicyStaticProps(
  ['legal', 'terms-of-service'],
  'Terms of Service',
  'Terms governing access to and use of the Qmova Visit Operations platform.',
);
