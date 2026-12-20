import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { format } from 'date-fns';
import { FileText, ArrowRight } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';

interface Blog {
  id?: string;
  slug: string;
  title: string;
  coverImage?: string;
  publishedAt?: string;
  excerpt?: string;
  authorName?: string;
}

export default function BlogListing({ blogs }: { blogs: Blog[] }) {
  return (
    <SiteShell
      title="Qmova Blog | Insights on Queue Flow & Customer Experience"
      description="Guides, updates, and best practices for managing queues, reducing no-shows, and improving customer flow."
      clearNav
    >
      {/* Night Hero */}
      <section className="qi-ground-night qi-grain relative pt-36 pb-16 px-6 border-b border-white/10">
        <div className="qm-container max-w-5xl text-center relative z-10">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--marigold-400)] mb-4">
            Journal &amp; Guides
          </p>
          <h1
            className="text-5xl sm:text-6xl leading-[1.06] tracking-[-0.02em] text-white"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            The Qmova <span className="italic text-[var(--marigold-400)]">Blog.</span>
          </h1>
          <p className="mt-5 text-[17px] leading-[1.6] text-white/75 max-w-2xl mx-auto">
            Field notes, playbooks, and product updates for calm waiting rooms and faster operations.
          </p>
        </div>
      </section>

      <section className="qi-ground-moon py-14 sm:py-20 px-4 sm:px-6 flex-1">
        <div className="qm-container max-w-6xl">
          {blogs.length === 0 ? (
            <div className="qi-card text-center py-20 px-6">
              <FileText className="w-12 h-12 text-[var(--ink-mute)] mx-auto mb-4" aria-hidden />
              <h2
                className="text-3xl text-[var(--ink)] mb-2"
                style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
              >
                No posts published yet
              </h2>
              <p className="text-[var(--ink-soft)] text-sm">Check back soon for new guides and stories.</p>
            </div>
          ) : (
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
                    <p className="text-[11px] font-semibold text-[#9A6000] uppercase tracking-wider mb-2.5">
                      {blog.publishedAt ? format(new Date(blog.publishedAt), 'MMM d, yyyy') : 'Recent'}
                    </p>
                    <h2
                      className="text-2xl leading-[1.2] text-[var(--ink)] mb-2.5 line-clamp-2 group-hover:text-[#9A6000] transition-colors"
                      style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
                    >
                      {blog.title}
                    </h2>
                    <p className="text-[var(--ink-soft)] mb-5 line-clamp-3 text-sm leading-relaxed flex-1">
                      {blog.excerpt || 'Read more about improving customer flow and reducing wait times.'}
                    </p>
                    <div className="flex items-center justify-between pt-4 border-t border-[var(--moon-200)]">
                      <span className="text-xs font-semibold text-[var(--ink-soft)]">
                        {blog.authorName || 'Qmova Team'}
                      </span>
                      <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#FFF8E8] text-[#9A6000] group-hover:translate-x-0.5 transition-transform">
                        <ArrowRight className="w-4 h-4" aria-hidden />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </SiteShell>
  );
}

export async function getServerSideProps() {
  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    const res = await fetch(`${apiUrl}/public/blogs`);
    const blogs = await res.json();
    return { props: { blogs: Array.isArray(blogs) ? blogs : [] } };
  } catch {
    return { props: { blogs: [] } };
  }
}
