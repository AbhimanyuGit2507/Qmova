import type { GetStaticProps } from 'next';
import { serialize } from 'next-mdx-remote/serialize';
import rehypeSlug from 'rehype-slug';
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
    const mdxSource = await serialize(doc.content, {
      mdxOptions: {
        rehypePlugins: [rehypeSlug],
      },
    });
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

