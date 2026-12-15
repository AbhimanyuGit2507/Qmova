import React, { useState } from 'react';
import Link from 'next/link';
import MarketingLayout from '../../components/MarketingLayout';
import { Mail, Search, BookOpen, Settings, CreditCard, HelpCircle, MessageSquare } from 'lucide-react';

export default function SupportHelpCenterPage() {
  const categories = [
    {
      title: "Getting Started",
      description: "Learn how to set up your workspace and queues.",
      icon: <BookOpen className="w-6 h-6 text-sky-700" />,
      link: "/docs",
    },
    {
      title: "Account & Settings",
      description: "Manage your profile, team members, and permissions.",
      icon: <Settings className="w-6 h-6 text-emerald-700" />,
      link: "/docs",
    },
    {
      title: "Billing & Plans",
      description: "Understand our pricing, invoices, and subscription plans.",
      icon: <CreditCard className="w-6 h-6 text-purple-700" />,
      link: "/pricing",
    },
    {
      title: "Troubleshooting",
      description: "Find solutions to common issues and errors.",
      icon: <HelpCircle className="w-6 h-6 text-amber-700" />,
      link: "/contact",
    }
  ];

  const faqs = [
    {
      question: "How do I reset my password?",
      answer: "You can reset your password by clicking on the 'Forgot Password' link on the login page. An email will be sent with instructions."
    },
    {
      question: "Can I upgrade my plan later?",
      answer: "Yes, you can upgrade or downgrade your plan at any time from your billing dashboard. Changes will be prorated automatically."
    },
    {
      question: "How do I connect WhatsApp?",
      answer: "Navigate to the Settings tab in your dashboard, select WhatsApp Integration, and scan the QR code using your WhatsApp mobile app."
    },
    {
      question: "Is there a limit to how many queues I can create?",
      answer: "Limits depend on your plan. The pricing page lists how many locations, staff and daily bookings each plan includes."
    }
  ];

  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = (...text: string[]) => !q || text.some((t) => t.toLowerCase().includes(q));
  const shownCategories = categories.filter((c) => matches(c.title, c.description));
  const shownFaqs = faqs.filter((f) => matches(f.question, f.answer));

  return (
    <MarketingLayout 
      title="Support & Help Center | Qmova" 
      description="Get help with Qmova. Browse our knowledge base, read FAQs, or contact our support team."
    >
      <div className="pt-32 pb-20 px-6 min-h-screen relative overflow-hidden">
        
        {/* Background Glow */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
          <div className="absolute -top-[20%] left-[20%] w-[50%] h-[50%] rounded-full bg-sky-50 blur-[120px]" />
        </div>

        <div className="max-w-6xl mx-auto relative z-10">
          {/* Hero Section */}
          <div className="text-center mb-20">
            <h1 className="text-4xl md:text-6xl font-bold mb-6 text-[#0B1221] tracking-tight">How can we help you?</h1>
            <p className="text-xl text-[#475569] mb-10 max-w-2xl mx-auto">
              Search our knowledge base or browse categories below to find the answers you need.
            </p>
            
            {/* Search Bar */}
            <div className="max-w-2xl mx-auto relative">
              <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                <Search className="w-5 h-5 text-[#475569]" />
              </div>
              <input
                type="search"
                aria-label="Search help articles"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search for articles, guides, and FAQs..." 
                className="w-full bg-white/80 border border-slate-200 rounded-2xl py-4 pl-12 pr-6 text-base text-[#0B1221] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500 transition-all backdrop-blur-sm"
              />
            </div>
          </div>

          {/* Categories Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-20">
            {shownCategories.map((cat) => (
              <Link key={cat.title} href={cat.link} className="block bg-white/80 border border-slate-200 hover:border-blue-300 hover:bg-white transition-all rounded-2xl p-6 group backdrop-blur-sm">
                <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  {cat.icon}
                </div>
                <h3 className="text-xl font-semibold text-[#0B1221] mb-3">{cat.title}</h3>
                <p className="text-[#475569] text-sm leading-relaxed">{cat.description}</p>
              </Link>
            ))}
          </div>

          {/* FAQ Section */}
          <div className="mb-20">
            <h2 className="text-3xl font-bold text-[#0B1221] mb-8 text-center">Frequently Asked Questions</h2>
            <div className="max-w-3xl mx-auto grid gap-4">
              {shownFaqs.length === 0 && (
                <p className="text-center text-[#475569]">
                  No answers match &ldquo;{query}&rdquo;.{' '}
                  <Link href="/contact" className="text-[#1D4ED8] font-semibold hover:underline">
                    Ask our team
                  </Link>
                </p>
              )}
              {shownFaqs.map((faq) => (
                <div key={faq.question} className="bg-white border border-slate-200 rounded-2xl p-6">
                  <h3 className="text-lg font-semibold text-[#0B1221] mb-2">{faq.question}</h3>
                  <p className="text-[#475569]">{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Contact Support CTA */}
          <div className="max-w-4xl mx-auto bg-gradient-to-br from-sky-100 to-indigo-50 border border-sky-200 rounded-[2.5rem] p-10 md:p-16 text-center backdrop-blur-md relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-full bg-[url('/noise.png')] opacity-[0.03] mix-blend-overlay pointer-events-none"></div>
            <MessageSquare className="w-12 h-12 text-sky-700 mx-auto mb-6" />
            <h2 className="text-3xl md:text-4xl font-bold text-[#0B1221] mb-4">Still need help?</h2>
            <p className="text-lg text-[#334155] mb-8 max-w-lg mx-auto">
              Our support team is always ready to help you with any technical questions or account issues.
            </p>
            <a 
              href="mailto:support@qmova.com" 
              className="inline-flex items-center justify-center gap-3 bg-[#0B1221] text-white hover:bg-[#1E293B] font-semibold py-4 px-8 rounded-full transition-colors text-lg"
            >
              <Mail className="w-5 h-5" />
              Email Support
            </a>
            <p className="text-sm text-[#64748B] mt-6">support@qmova.com</p>
          </div>

        </div>
      </div>
    </MarketingLayout>
  );
}
