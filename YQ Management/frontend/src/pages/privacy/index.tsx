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

export default function PrivacyPolicyPage({ title, description, lastUpdated, source }: PolicyPageProps) {
  return (
    <LegalDocumentShell title={title} description={description} lastUpdated={lastUpdated ?? undefined} eyebrow="Privacy & Data Protection">
      <MDXRemote {...source} components={MDXComponents} />
    </LegalDocumentShell>
  );
}

export const getStaticProps = makePolicyStaticProps(
  ['legal', 'privacy-policy'],
  'Privacy Policy',
  'How Qmova collects, protects, and processes personal information across workspaces and customer visits.',
);
