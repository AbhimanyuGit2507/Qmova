import React, { useState } from 'react';
import { Mail, Building2, ShieldCheck, CheckCircle2, ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import SiteShell from '@/components/landing/SiteShell';
import { fetchApi } from '@/lib/api';

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    companyName: '',
    phone: '',
    inquiryType: 'sales',
    message: '',
  });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.companyName || !formData.message) {
      toast.error('Please fill in all required fields.');
      return;
    }

    setLoading(true);
    try {
      await fetchApi('/billing/enterprise-inquiries', {
        method: 'POST',
        body: JSON.stringify({
          name: formData.name.trim(),
          email: formData.email.trim(),
          companyName: formData.companyName.trim(),
          phone: formData.phone.trim() || undefined,
          message: `[Topic: ${formData.inquiryType.toUpperCase()}] ${formData.message.trim()}`,
        }),
      });
      setSubmitted(true);
      toast.success('Your message has been sent successfully!');
    } catch (err: unknown) {
      console.error('Contact form submission failed:', err);
      toast.error((err instanceof Error && err.message) || 'Failed to submit inquiry. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SiteShell
      title="Contact Us | Qmova"
      description="Connect with Qmova's solution architects, enterprise support, and partnerships teams."
      clearNav
    >
      {/* Night Header Band */}
      <section className="qi-ground-night qi-grain relative pt-36 pb-16 px-6 border-b border-white/10">
        <div className="qm-container max-w-6xl relative z-10">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--marigold-400)] mb-5">
              <Sparkles className="w-3.5 h-3.5" aria-hidden />
              We&apos;re here to help
            </span>
            <h1
              className="text-4xl sm:text-5xl lg:text-[60px] leading-[1.06] tracking-[-0.02em] text-white"
              style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
            >
              Let&apos;s talk about your{' '}
              <span className="italic text-[var(--marigold-400)]">customer flow.</span>
            </h1>
            <p className="mt-5 text-[17px] leading-[1.6] text-white/75 max-w-[58ch]">
              Whether you&apos;re rolling out across multiple branches, building a custom visit journey, or need help with an active workspace, our team is ready.
            </p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="qi-ground-moon py-14 sm:py-20 px-4 sm:px-6 flex-1">
        <div className="qm-container max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Direct Channels */}
          <div className="lg:col-span-5">
            <div className="qi-card p-7 sm:p-8 space-y-5">
              <h2 className="text-[18px] font-bold text-[var(--ink)] flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#9A6000]" aria-hidden />
                Direct channels
              </h2>

              <div className="space-y-3.5 text-sm">
                {[
                  {
                    tag: 'Enterprise & Sales',
                    email: 'sales@qmova.com',
                    note: 'Plans, multi-branch rollout, and custom quotes.',
                    icon: Mail,
                  },
                  {
                    tag: 'Customer Support',
                    email: 'support@qmova.com',
                    note: 'Help with an active workspace or setup.',
                    icon: Mail,
                  },
                  {
                    tag: 'Security & Compliance',
                    email: 'security@qmova.com',
                    note: 'Encryption, SSO, audit logs, and GDPR/POPIA requests.',
                    icon: ShieldCheck,
                  },
                ].map(({ tag, email, note, icon: Icon }) => (
                  <div
                    key={email}
                    className="p-4 rounded-2xl bg-[var(--moon-50)] border border-[var(--moon-200)]"
                  >
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-[#9A6000] mb-1">
                      {tag}
                    </p>
                    <a
                      href={`mailto:${email}`}
                      className="text-[var(--ink)] font-semibold hover:text-[#9A6000] transition-colors inline-flex items-center gap-2"
                    >
                      <Icon className="w-4 h-4 text-[var(--ink-soft)]" aria-hidden />
                      {email}
                    </a>
                    <p className="text-xs text-[var(--ink-mute)] mt-1">{note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Form */}
          <div className="lg:col-span-7">
            <div className="qi-card p-7 sm:p-10 shadow-[0_14px_40px_-28px_rgba(6,20,29,0.14)]">
              {submitted ? (
                <div className="py-10 flex flex-col items-center text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3
                    className="text-3xl text-[var(--ink)]"
                    style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
                  >
                    Thank you for reaching out
                  </h3>
                  <p className="text-[var(--ink-soft)] text-sm max-w-md leading-relaxed">
                    We&apos;ve received your message and will follow up at{' '}
                    <span className="text-[var(--ink)] font-semibold">{formData.email}</span> shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setFormData({
                        name: '',
                        email: '',
                        companyName: '',
                        phone: '',
                        inquiryType: 'sales',
                        message: '',
                      });
                    }}
                    className="qm-btn qm-btn-glass mt-2"
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <h3 className="text-[20px] font-bold text-[var(--ink)] mb-1">Send us a message</h3>
                    <p className="text-xs text-[var(--ink-mute)]">We&apos;ll route your inquiry to the right specialist.</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                        Full Name <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="Sarah Jenkins"
                        className="qa-input px-4"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                        Work Email <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="sarah@company.com"
                        className="qa-input px-4"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                        Company / Organization <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.companyName}
                        onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                        placeholder="Acme Health Inc."
                        className="qa-input px-4"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                        Phone Number (Optional)
                      </label>
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+1 (555) 000-0000"
                        className="qa-input px-4"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      Inquiry Topic
                    </label>
                    <select
                      value={formData.inquiryType}
                      onChange={(e) => setFormData({ ...formData, inquiryType: e.target.value })}
                      className="qa-input px-4"
                    >
                      <option value="sales">Enterprise Pricing &amp; Multi-Location Rollout</option>
                      <option value="demo">Product Architecture &amp; Custom Flows</option>
                      <option value="support">Technical Support &amp; Platform Assistance</option>
                      <option value="partnership">API Integrations &amp; Partnerships</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      How can we help? <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      placeholder="Tell us about your locations, expected foot traffic, or integrations..."
                      className="qa-input h-auto px-4 py-3 resize-none"
                    />
                  </div>

                  <button type="submit" disabled={loading} className="qa-btn-primary">
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Sending inquiry...
                      </>
                    ) : (
                      <>
                        Send Message
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
