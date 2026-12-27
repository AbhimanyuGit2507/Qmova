import { serialize } from 'next-mdx-remote/serialize';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';

/** Documents are written in Markdown with tables, so every page reads them the same way. */
export const serializeDoc = (content: string) =>
  serialize(content, { mdxOptions: { remarkPlugins: [remarkGfm], rehypePlugins: [rehypeSlug] } });
