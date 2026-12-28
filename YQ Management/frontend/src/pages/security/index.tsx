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
  'Each business sees only its own data. The database itself keeps businesses apart.',
  'Sensitive fields are stored encrypted, passwords are never readable, and every connection uses HTTPS.',
  'You decide what each person on your team can open, down to the page and the branch.',
  'Sign-in can ask for a code by email. Larger teams can use their own company sign-in (SSO).',
  'Card details go straight to the payment provider. They never reach Qmova.',
  'You can export or erase the data of any customer. Important changes are written to a log.',
  'We hold no security certificates such as SOC 2 or ISO 27001, and we say so.',
];

export default function SecurityPolicyPage({ title, description, lastUpdated, source }: PolicyPageProps) {
  return (
    <LegalDocumentShell title={title} description={description} lastUpdated={lastUpdated ?? undefined} eyebrow="Security Architecture" seoTitle="Security: how Qmova protects your customers’ data" inShort={IN_SHORT}>
      <MDXRemote {...source} components={MDXComponents} />
    </LegalDocumentShell>
  );
}

export const getStaticProps = makePolicyStaticProps(
  ['legal', 'security-policy'],
  'Security Policy',
  'Encryption, access control, tenant isolation, and operational security practices protecting Qmova.',
);
