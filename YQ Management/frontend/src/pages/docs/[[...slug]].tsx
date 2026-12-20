import React from 'react';
import { GetStaticProps, GetStaticPaths } from 'next';
import { MDXRemote, MDXRemoteSerializeResult } from 'next-mdx-remote';
import { serialize } from 'next-mdx-remote/serialize';
import rehypeSlug from 'rehype-slug';

import DocsLayout from '../../components/docs/DocsLayout';
import { MDXComponents } from '../../components/docs/MDXComponents';
import Breadcrumbs from '../../components/docs/Breadcrumbs';
import PrevNext from '../../components/docs/PrevNext';
import { 
  docPaths, getAllDocs, 
  getDocBySlug, 
  getSidebar, 
  getPrevNext,
  DocData,
  SidebarSection,
  SidebarItem
} from '../../lib/docs';

interface DocPageProps {
  doc: DocData;
  source: MDXRemoteSerializeResult;
  sections: SidebarSection[];
  prevNext: {
    prev: SidebarItem | null;
    next: SidebarItem | null;
  };
}

export default function DocPage({ doc, source, sections, prevNext }: DocPageProps) {
  return (
    <DocsLayout 
      sections={sections} 
      title={doc.title} 
      description={doc.description}
    >
      <Breadcrumbs slugs={doc.slugAsParams} />
      
      <div className="mb-8 pb-6 border-b border-[var(--moon-200)]">
        <h1
          className="text-4xl sm:text-5xl tracking-[-0.02em] text-[var(--ink)] mb-3 leading-[1.08]"
          style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
        >
          {doc.title}
        </h1>
        {doc.description && (
          <p className="text-[17px] text-[var(--ink-soft)] leading-[1.6]">
            {doc.description}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3 mt-5">
          {doc.version && (
            <span className="inline-flex items-center rounded-full bg-[var(--moon-50)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)] border border-[var(--moon-200)]">
              Version {doc.version}
            </span>
          )}
          {doc.status && (
            <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold border
              ${doc.status === 'Published' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 
                doc.status === 'Draft' ? 'bg-[#FFF8E8] text-[#9A6000] border-[#F5A623]/40' : 
                'bg-red-50 text-red-700 border-red-200'}`}>
              {doc.status}
            </span>
          )}
          {doc.lastUpdated && (
            <span className="text-xs text-[var(--ink-mute)]">
              Updated: {doc.lastUpdated}
            </span>
          )}
        </div>
      </div>

      <div className="qi-legal-prose max-w-none">
        <MDXRemote {...source} components={MDXComponents} />
      </div>

      <PrevNext prev={prevNext.prev} next={prevNext.next} />
    </DocsLayout>
  );
}

export const getStaticPaths: GetStaticPaths = async () => {
  return {
    paths: [
      { params: { slug: [] } }, // Add root /docs path so the redirect in getStaticProps can run
      ...docPaths().map((slug) => ({ params: { slug } })),
    ],
    fallback: false, // Return 404 for missing docs
  };
};

export const getStaticProps: GetStaticProps = async ({ params }) => {
  let slugArray = (params?.slug as string[]) || [];
  
  if (slugArray.length === 0) {
    const allDocs = getAllDocs();
    if (allDocs.length > 0) {
      slugArray = allDocs[0].slugAsParams;
    }
  }

  const doc = getDocBySlug(slugArray);
  if (!doc) {
    return { notFound: true };
  }

  const mdxSource = await serialize(doc.content, {
    mdxOptions: {
      rehypePlugins: [rehypeSlug],
    },
  });

  const slugString = slugArray.join('/');
  
  return {
    props: {
      doc: {
        ...doc.data,
        slug: slugString,
        slugAsParams: slugArray,
      },
      source: mdxSource,
      sections: getSidebar(),
      prevNext: getPrevNext(slugString),
    },
  };
};
