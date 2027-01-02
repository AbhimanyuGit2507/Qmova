import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { GetStaticPaths, GetStaticProps } from 'next';
import { format } from 'date-fns';
import { ArrowLeft } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';
import { SITE } from '@/config/site';
import { getApiBaseUrl } from '@/config/qmova-pricing';
import { BLOG_POSTS, type BlogPost } from '@/content/blog';

type Post = Pick<BlogPost, 'slug' | 'title' | 'content'> & Partial<BlogPost>;

const SHARE_LINK = 'inline-flex min-h-11 items-center underline underline-offset-4 decoration-white/40 hover:decoration-[var(--signal-400)]';

export default function BlogPostPage({ blog }: { blog: Post }) {
  const url = `${SITE.url}/blog/${blog.slug}`;
  const share = encodeURIComponent(url);

  return (
    <SiteShell
      title={blog.seoTitle || `${blog.title} | Qmova`}
      description={blog.seoDescription || blog.excerpt || blog.title}
      image={blog.coverImage}
      faq={blog.faq}
      article={{ headline: blog.title, publishedAt: blog.publishedAt, updatedAt: blog.updatedAt, authorName: blog.authorName }}
      breadcrumbs={[
        { name: 'Home', url: '/' },
        { name: 'Blog', url: '/blog' },
        { name: blog.title, url: `/blog/${blog.slug}` },
      ]}
      clearNav
    >
      <section className="qi-ground-night qi-grain relative pt-28 pb-14 border-b border-white/10">
        <div className="qm-container relative z-10">
          <div className="mx-auto max-w-[46rem]">
            <Link href="/blog" className="inline-flex min-h-11 items-center gap-2 text-[15px] text-white/80 hover:text-white">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              All posts
            </Link>
            <h1 className="qh-display mt-4 text-[clamp(1.84rem,4vw,2.88rem)] leading-[1.12] text-white">{blog.title}</h1>
            {blog.excerpt && <p className="mt-5 text-[18px] leading-[1.6] text-white/80">{blog.excerpt}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-1 text-[14.5px] text-white/80">
              <span>
                {blog.authorName || 'Qmova team'}
                {blog.publishedAt && `, ${format(new Date(blog.publishedAt), 'd MMMM yyyy')}`}
              </span>
              <a className={SHARE_LINK} href={`https://wa.me/?text=${share}`} target="_blank" rel="noopener noreferrer">
                Share on WhatsApp
              </a>
              <a className={SHARE_LINK} href={`https://www.linkedin.com/sharing/share-offsite/?url=${share}`} target="_blank" rel="noopener noreferrer">
                Share on LinkedIn
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="qi-ground-paper py-12 sm:py-16 flex-1">
        <article className="qm-container">
          <div className="mx-auto max-w-[46rem]">
            {blog.coverImage && (
              <div className="mb-10 rounded-2xl overflow-hidden relative aspect-[16/8]">
                <Image src={blog.coverImage} alt="" fill sizes="(min-width: 768px) 736px, 100vw" className="object-cover" priority />
              </div>
            )}
            <div className="qi-legal-prose !text-[17px]" dangerouslySetInnerHTML={{ __html: blog.content }} />

            {!!blog.faq?.length && (
              <div className="qi-legal-prose !text-[17px]">
                <h2>Common questions</h2>
                {blog.faq.map((f) => (
                  <React.Fragment key={f.question}>
                    <h3>{f.question}</h3>
                    <p>{f.answer}</p>
                  </React.Fragment>
                ))}
              </div>
            )}

            {!!blog.sources?.length && (
              <div className="qi-legal-prose !text-[15px]">
                <h2>Sources</h2>
                <ul>
                  {blog.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer">
                        {s.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-14 border-t border-[var(--moon-200)] pt-8">
              <h2 className="qh-display qh-h3">See a queue run from start to finish.</h2>
              <p className="mt-3 text-[16px] leading-[1.6] text-[var(--ink-soft)]">
                The demo puts a patient&apos;s phone, a front desk and a waiting-room TV on one page. No sign-up.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/demo" className="qm-btn qm-btn-primary">
                  Try the demo
                </Link>
                <Link href="/register" className="qm-btn qm-btn-glass">
                  Start free trial
                </Link>
              </div>
            </div>
          </div>
        </article>
      </section>
    </SiteShell>
  );
}

export const getStaticPaths: GetStaticPaths = () => ({
  paths: BLOG_POSTS.map(({ slug }) => ({ params: { slug } })),
  fallback: 'blocking',
});

export const getStaticProps: GetStaticProps<{ blog: Post }> = async ({ params }) => {
  const slug = String(params?.slug ?? '');
  const own = BLOG_POSTS.find((p) => p.slug === slug);
  if (own) return { props: { blog: own } };
  // When the server does not answer this throws, and visitors keep the copy from before.
  const res = await fetch(`${getApiBaseUrl()}/public/blogs/${encodeURIComponent(slug)}`, { signal: AbortSignal.timeout(4000) });
  if (res.status === 404) return { notFound: true, revalidate: 60 };
  if (!res.ok) throw new Error(`The blog answered ${res.status}`);
  return { props: { blog: (await res.json()) as Post }, revalidate: 300 };
};
