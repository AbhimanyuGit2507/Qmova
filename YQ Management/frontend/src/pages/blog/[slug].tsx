import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { format } from 'date-fns';
import { ArrowLeft, User, Calendar, Loader2, Share2 } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';

interface BlogPost {
  slug: string;
  title: string;
  content: string;
  coverImage?: string;
  publishedAt?: string;
  authorName?: string;
  excerpt?: string;
  seoTitle?: string;
  seoDescription?: string;
}

export default function BlogPostPage({ blog }: { blog: BlogPost }) {
  const router = useRouter();

  if (router.isFallback || !blog) {
    return (
      <SiteShell title="Loading article | Qmova">
        <div className="min-h-[60vh] flex items-center justify-center qi-ground-paper">
          <Loader2 className="w-7 h-7 animate-spin text-[#C97F06]" />
        </div>
      </SiteShell>
    );
  }

  const currentUrl =
    typeof window !== 'undefined' ? window.location.href : `https://qmova.com/blog/${blog.slug}`;
  const shareLinks = {
    twitter: `https://twitter.com/intent/tweet?url=${encodeURIComponent(currentUrl)}&text=${encodeURIComponent(blog.title)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(currentUrl)}`,
  };

  return (
    <SiteShell
      title={blog.seoTitle || `${blog.title} | Qmova Blog`}
      description={blog.seoDescription || blog.excerpt || blog.title}
      clearNav
    >
      <section className="qi-ground-night qi-grain relative pt-32 pb-14 px-6 border-b border-white/10">
        <div className="qm-container max-w-4xl relative z-10">
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-sm text-white/70 hover:text-[var(--marigold-400)] transition-colors mb-8"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden />
            Back to Blog
          </Link>
          <h1
            className="text-4xl sm:text-5xl lg:text-[58px] leading-[1.08] tracking-[-0.02em] text-white"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            {blog.title}
          </h1>
          <div className="mt-7 flex flex-wrap items-center gap-5 text-sm text-white/70">
            <span className="inline-flex items-center gap-2">
              <User className="w-4 h-4 text-[var(--marigold-400)]" aria-hidden />
              {blog.authorName || 'Qmova Team'}
            </span>
            <span className="inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[var(--marigold-400)]" aria-hidden />
              {blog.publishedAt ? format(new Date(blog.publishedAt), 'MMMM d, yyyy') : 'Recent'}
            </span>
            <div className="sm:ml-auto flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1 text-white/55">
                <Share2 className="w-3.5 h-3.5" aria-hidden /> Share
              </span>
              <a href={shareLinks.twitter} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--marigold-400)]">
                X / Twitter
              </a>
              <a href={shareLinks.linkedin} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--marigold-400)]">
                LinkedIn
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="qi-ground-moon py-12 sm:py-16 px-4 sm:px-6 flex-1">
        <article className="qm-container max-w-4xl">
          {blog.coverImage && (
            <div className="mb-10 rounded-3xl overflow-hidden border border-[var(--moon-200)] relative aspect-video shadow-sm">
              <Image src={blog.coverImage} alt={blog.title} fill className="object-cover" />
            </div>
          )}
          <div className="rounded-3xl border border-[var(--moon-200)] bg-white p-6 sm:p-10 lg:p-14 shadow-[0_14px_40px_-28px_rgba(6,20,29,0.12)]">
            <div
              className="qi-legal-prose max-w-none"
              dangerouslySetInnerHTML={{ __html: blog.content }}
            />
          </div>

          <div className="mt-12 rounded-3xl qi-ground-night qi-grain p-8 sm:p-12 text-center relative overflow-hidden">
            <div className="relative z-10">
              <h2
                className="text-3xl sm:text-4xl text-white"
                style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
              >
                Upgrade your customer <span className="italic text-[var(--marigold-400)]">flow.</span>
              </h2>
              <p className="mt-3 text-white/70 max-w-lg mx-auto">
                Start your 14-day free trial with WhatsApp AI, neural TV screens, and Service Desk + Station built in.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href="/register" className="qm-btn qm-btn-primary">
                  Start free trial
                </Link>
                <Link href="/book-demo" className="qm-btn qm-btn-glass-dark">
                  Book a demo
                </Link>
              </div>
            </div>
          </div>
        </article>
      </section>
    </SiteShell>
  );
}

export async function getServerSideProps(context: { params: { slug: string } }) {
  const { slug } = context.params;
  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    const res = await fetch(`${apiUrl}/public/blogs/${slug}`);
    if (res.status === 404) return { notFound: true };
    const blog = await res.json();
    return { props: { blog } };
  } catch {
    return { notFound: true };
  }
}
