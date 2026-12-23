import React, { useState } from 'react';
import Link from 'next/link';
import { contactLink } from '@/config/site';
import SiteShell from '@/components/landing/SiteShell';
import {
  Mail,
  Search,
  BookOpen,
  Settings,
  CreditCard,
  HelpCircle,
  MessageSquare,
  ArrowUpRight,
} from 'lucide-react';

export default function SupportHelpCenterPage() {
  const categories = [
    {
      title: 'Getting Started',
      description: 'Learn how to set up your workspace, locations, and live queues.',
      icon: BookOpen,
      link: '/docs',
    },
    {
      title: 'Account & Settings',
      description: 'Manage your profile, team members, roles, and permissions.',
      icon: Settings,
      link: '/docs',
    },
    {
      title: 'Billing & Plans',
      description: 'Understand our pricing, invoices, regional rates, and plans.',
      icon: CreditCard,
      link: '/pricing',
    },
    {
      title: 'Troubleshooting',
      description: 'Find solutions to common setup questions and reach our team.',
      icon: HelpCircle,
      link: '/contact',
    },
  ];

  const faqs = [
    {
      question: 'How do I reset my password?',
      answer:
        "You can reset your password by clicking on the 'Forgot password' link on the login page. An email will be sent with instructions.",
    },
    {
      question: 'Can I upgrade my plan later?',
      answer:
        'Yes, you can upgrade or downgrade your plan at any time from your billing dashboard. Changes are prorated automatically.',
    },
    {
      question: 'How do I connect WhatsApp?',
      answer:
        'Open Settings in your dashboard, choose WhatsApp, and connect your business number. WhatsApp starts at the Growth plan.',
    },
    {
      question: 'Is there a limit to how many queues I can create?',
      answer:
        'Limits depend on your plan. The pricing page lists the locations, services, staff and daily visits each plan includes.',
    },
  ];

  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = (...text: string[]) => !q || text.some((t) => t.toLowerCase().includes(q));
  const shownCategories = categories.filter((c) => matches(c.title, c.description));
  const shownFaqs = faqs.filter((f) => matches(f.question, f.answer));

  return (
    <SiteShell
      title="Support & Help Center | Qmova"
      description="Get help with Qmova. Browse our knowledge base, read FAQs, or contact our support team."
      clearNav
    >
      {/* Night Hero */}
      <section className="qi-ground-night qi-grain relative pt-36 pb-20 px-6 border-b border-white/10">
        <div className="qm-container max-w-4xl text-center relative z-10">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--marigold-400)] mb-4">
            Help Center
          </p>
          <h1
            className="text-5xl sm:text-6xl lg:text-[64px] leading-[1.05] tracking-[-0.02em] text-white"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            How can we <span className="italic text-[var(--marigold-400)]">help you?</span>
          </h1>
          <p className="mt-5 text-[16.5px] leading-[1.65] text-white/75 max-w-2xl mx-auto">
            Search our knowledge base or browse categories below to find the answers you need.
          </p>

          <div className="mt-10 max-w-2xl mx-auto relative">
            <div className="absolute inset-y-0 left-4 z-10 flex items-center pointer-events-none">
              <Search className="w-5 h-5 text-white/65" aria-hidden />
            </div>
            <input
              type="search"
              aria-label="Search help articles"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for articles, guides, and FAQs..."
              className="w-full rounded-full border border-white/15 bg-white/10 py-4 pl-12 pr-6 text-[15px] text-white placeholder:text-white/50 backdrop-blur-md transition-all focus:outline-none focus:border-[var(--marigold-400)] focus:ring-2 focus:ring-[var(--marigold-500)]/30"
            />
          </div>
        </div>
      </section>

      {/* Categories & FAQ */}
      <section className="qi-ground-moon py-16 sm:py-20 px-4 sm:px-6 flex-1">
        <div className="qm-container max-w-6xl">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-20">
            {shownCategories.map((cat) => {
              const Icon = cat.icon;
              return (
                <Link
                  key={cat.title}
                  href={cat.link}
                  className="qi-card p-6 sm:p-7 group transition-all hover:border-[var(--marigold-500)]/55 flex flex-col"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#FFF8E8] border border-[#F5A623]/30 text-[#9A6000] flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <Icon className="w-5 h-5" aria-hidden />
                  </div>
                  <h2 className="text-[18px] font-bold text-[var(--ink)] mb-2 flex items-center justify-between gap-2">
                    {cat.title}
                    <ArrowUpRight className="w-4 h-4 text-[var(--ink-mute)] group-hover:text-[var(--marigold-600)] transition-colors" aria-hidden />
                  </h2>
                  <p className="text-[14.5px] text-[var(--ink-soft)] leading-[1.6]">{cat.description}</p>
                </Link>
              );
            })}
          </div>

          <div className="mb-20 max-w-3xl mx-auto">
            <h2
              className="text-3xl sm:text-4xl text-[var(--ink)] mb-8 text-center"
              style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
            >
              Frequently asked questions
            </h2>
            <div className="grid gap-3.5">
              {shownFaqs.length === 0 && (
                <p className="text-center text-[15px] text-[var(--ink-soft)] py-6">
                  No answers match &ldquo;{query}&rdquo;.{' '}
                  <Link href="/contact" className="font-semibold text-[var(--marigold-600)] hover:underline">
                    Ask our team
                  </Link>
                </p>
              )}
              {shownFaqs.map((faq) => (
                <div key={faq.question} className="qi-card p-6">
                  <h3 className="text-[16px] font-bold text-[var(--ink)] mb-2">{faq.question}</h3>
                  <p className="text-[14.5px] leading-[1.65] text-[var(--ink-soft)]">{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Support CTA */}
          <div className="max-w-4xl mx-auto rounded-3xl qi-ground-night qi-grain border border-white/10 p-10 md:p-14 text-center relative overflow-hidden">
            <div className="relative z-10">
              <div className="w-12 h-12 rounded-2xl bg-[var(--marigold-500)]/15 border border-[var(--marigold-400)]/30 text-[var(--marigold-400)] flex items-center justify-center mx-auto mb-6">
                <MessageSquare className="w-5 h-5" aria-hidden />
              </div>
              <h2
                className="text-3xl sm:text-4xl text-white mb-4"
                style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
              >
                Still need a hand?
              </h2>
              <p className="text-[16px] text-white/75 mb-8 max-w-lg mx-auto leading-[1.6]">
                Tell us what you were doing and what happened, and we will reply by email.
              </p>
              <a
                href={contactLink('support').href}
                className="qm-btn qm-btn-primary inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-[15px]"
              >
                <Mail className="w-4 h-4" aria-hidden />
                {contactLink('support').email ? 'Email support' : 'Send us a message'}
              </a>
              {contactLink('support').email && (
                <p className="text-[14px] text-white/75 mt-5">{contactLink('support').email}</p>
              )}
            </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
