import type { GetStaticProps } from 'next';
import { serializeDoc } from '@/lib/mdx';
import { getDocBySlug } from '@/lib/docs';

export function makePolicyStaticProps(
  slug: string[],
  fallbackTitle: string,
  fallbackDescription: string,
): GetStaticProps {
  return async () => {
    const doc = getDocBySlug(slug);
    if (!doc) {
      return { notFound: true };
    }
    const mdxSource = await serializeDoc(doc.content);
    return {
      props: {
        title: doc.data.title || fallbackTitle,
        description: doc.data.description || fallbackDescription,
        lastUpdated: doc.data.lastUpdated || null,
        source: mdxSource,
      },
    };
  };
}

