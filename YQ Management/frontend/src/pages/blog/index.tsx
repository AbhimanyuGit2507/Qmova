import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { format } from 'date-fns';
import { FileText } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';

import { getApiBaseUrl } from '@/config/qmova-pricing';
import { BLOG_POSTS } from '@/content/blog';

interface Blog {
  id?: string;
  slug: string;
  title: string;
  coverImage?: string;
  publishedAt?: string;
  excerpt?: string;
}

export default function BlogListing({ blogs }: { blogs: Blog[] }) {
  return (
    <SiteShell
      title="Qmova blog | Running a calmer clinic front desk"
      description="Practical guides for South African clinics: choosing a queue system, less crowded waiting rooms, WhatsApp reminders under POPIA, and waiting-room TV set-up."
      clearNav
    >
      <section className="qi-ground-night qi-grain relative pt-36 pb-16 border-b border-white/10">
        <div className="qm-container relative z-10">
          <h1 className="qh-display qh-h2 max-w-[18ch] text-white">Running a calmer front desk.</h1>
          <p className="mt-5 max-w-[56ch] text-[17px] leading-[1.6] text-white/80">
            Practical guides for clinics and busy practices, with a link to the source of every figure.
          </p>
        </div>
      </section>

      <section className="qi-ground-moon py-14 sm:py-20 flex-1">
        <div className="qm-container">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {blogs.map((blog) => (
                <Link
                  key={blog.id || blog.slug}
                  href={`/blog/${blog.slug}`}
                  className="qi-card group flex flex-col h-full overflow-hidden hover:border-[#F5A623]/50 transition-all"
                >
                  <div className="relative w-full h-52 overflow-hidden bg-[var(--night-900)]">
                    {blog.coverImage ? (
                      <Image
                        src={blog.coverImage}
                        alt={blog.title}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[var(--night-900)]">
                        <FileText className="w-10 h-10 text-[var(--marigold-400)]/70" aria-hidden />
                      </div>
                    )}
                  </div>
                  <div className="p-6 flex-1 flex flex-col">
                    <p className="text-[13.5px] text-[var(--ink-soft)] mb-2">
                      {blog.publishedAt ? format(new Date(blog.publishedAt), 'd MMMM yyyy') : 'Recent'}
                    </p>
                    <h2
                      className="text-2xl leading-[1.2] text-[var(--ink)] mb-2.5 group-hover:text-[#9A6000] transition-colors"
                      style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
                    >
                      {blog.title}
                    </h2>
                    <p className="text-[var(--ink-soft)] line-clamp-4 text-[15px] leading-relaxed flex-1">
                      {blog.excerpt}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
        </div>
      </section>
    </SiteShell>
  );
}

export async function getServerSideProps() {
  const own: Blog[] = BLOG_POSTS.map(({ slug, title, excerpt, coverImage, publishedAt }) => ({ slug, title, excerpt, coverImage, publishedAt }));
  let published: Blog[] = [];
  try {
    const res = await fetch(`${getApiBaseUrl()}/public/blogs`, { signal: AbortSignal.timeout(2000) });
    const data: unknown = await res.json();
    if (Array.isArray(data)) published = data as Blog[];
  } catch {
    // The guides that ship with the site are still listed.
  }
  const taken = new Set(own.map((b) => b.slug));
  return { props: { blogs: [...published.filter((b) => !taken.has(b.slug)), ...own] } };
}
