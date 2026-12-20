import React, { useState } from 'react';
import { MonitorPlay, CheckCircle2, ArrowRight, Loader2, Sparkles, Shield } from 'lucide-react';
import { toast } from 'sonner';
import SiteShell from '@/components/landing/SiteShell';
import { fetchApi } from '@/lib/api';

export default function BookDemoPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    companyName: '',
    phone: '',
    industry: 'healthcare',
    locationsCount: '1-3',
    monthlyVisitors: '1,000 - 5,000',
    primaryGoal: 'reduce_wait_times',
    notes: '',
  });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.companyName) {
      toast.error('Please complete all required fields.');
      return;
    }

    setLoading(true);
    try {
      const formattedMessage = `[DEMO REQUEST]
Industry: ${formData.industry}
Locations: ${formData.locationsCount}
Monthly Visitors: ${formData.monthlyVisitors}
Primary Goal: ${formData.primaryGoal}
Notes: ${formData.notes || 'None provided'}`;

      await fetchApi('/billing/enterprise-inquiries', {
        method: 'POST',
        body: JSON.stringify({
          name: formData.name.trim(),
          email: formData.email.trim(),
          companyName: formData.companyName.trim(),
          phone: formData.phone.trim() || undefined,
          message: formattedMessage,
        }),
      });
      setSubmitted(true);
      toast.success('Demo request submitted! We will contact you shortly.');
    } catch (err: unknown) {
      console.error('Demo submission error:', err);
      toast.error((err instanceof Error && err.message) || 'Failed to request demo. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SiteShell
      title="Book a Live Demo | Qmova"
      description="Schedule a 1-on-1 walkthrough tailored to your industry, physical locations, and visitor workflow requirements."
      clearNav
    >
      {/* Night Header Band */}
      <section className="qi-ground-night qi-grain relative pt-36 pb-16 px-6 border-b border-white/10">
        <div className="qm-container max-w-6xl relative z-10">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--marigold-400)] mb-5">
              <Sparkles className="w-3.5 h-3.5" aria-hidden />
              Tailored Walkthrough
            </span>
            <h1
              className="text-4xl sm:text-5xl lg:text-[60px] leading-[1.06] tracking-[-0.02em] text-white"
              style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
            >
              See Qmova with your{' '}
              <span className="italic text-[var(--marigold-400)]">exact workflow.</span>
            </h1>
            <p className="mt-5 text-[17px] leading-[1.6] text-white/75 max-w-[58ch]">
              Join a 30-minute private walkthrough. We&apos;ll simulate your Service Desk, specialist Stations, live TV board, and WhatsApp AI flows in real time.
            </p>
          </div>
        </div>
      </section>

      <section className="qi-ground-moon py-14 sm:py-20 px-4 sm:px-6 flex-1">
        <div className="qm-container max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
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
                    Your demo is reserved
                  </h3>
                  <p className="text-[var(--ink-soft)] text-sm max-w-md leading-relaxed">
                    Thank you, <span className="text-[var(--ink)] font-semibold">{formData.name}</span>. Our team will reach out to{' '}
                    <span className="text-[var(--ink)] font-semibold">{formData.email}</span> with tailored timeslots.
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
                        industry: 'healthcare',
                        locationsCount: '1-3',
                        monthlyVisitors: '1,000 - 5,000',
                        primaryGoal: 'reduce_wait_times',
                        notes: '',
                      });
                    }}
                    className="qm-btn qm-btn-glass mt-2"
                  >
                    Book another session
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <h3 className="text-[20px] font-bold text-[var(--ink)] mb-1">Tell us about your organization</h3>
                    <p className="text-xs text-[var(--ink-mute)]">Fields marked * are required.</p>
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
                        placeholder="Dr. Amanda Vance"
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
                        placeholder="amanda@clinicgroup.com"
                        className="qa-input px-4"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                        Company / Network Name <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.companyName}
                        onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                        placeholder="Metro Health Network"
                        className="qa-input px-4"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                        Phone Number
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                        Industry Template
                      </label>
                      <select
                        value={formData.industry}
                        onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                        className="qa-input px-4"
                      >
                        <option value="healthcare">Healthcare, Hospitals &amp; Dental</option>
                        <option value="hospitality">Salons, Spas &amp; Wellness</option>
                        <option value="restaurants">Restaurants &amp; Cafes</option>
                        <option value="banking">Financial Branches &amp; Banking</option>
                        <option value="automotive">Auto Service &amp; Tech Repair</option>
                        <option value="events">Events &amp; Venues</option>
                        <option value="retail">Retail &amp; Professional Offices</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                        Physical Locations
                      </label>
                      <select
                        value={formData.locationsCount}
                        onChange={(e) => setFormData({ ...formData, locationsCount: e.target.value })}
                        className="qa-input px-4"
                      >
                        <option value="1-3">1 – 3 Locations</option>
                        <option value="4-10">4 – 10 Locations</option>
                        <option value="11-25">11 – 25 Locations</option>
                        <option value="26-100">26 – 100 Locations</option>
                        <option value="100+">100+ Enterprise Locations</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      Primary Goal
                    </label>
                    <select
                      value={formData.primaryGoal}
                      onChange={(e) => setFormData({ ...formData, primaryGoal: e.target.value })}
                      className="qa-input px-4"
                    >
                      <option value="reduce_wait_times">Reduce perceived wait times &amp; eliminate physical lines</option>
                      <option value="whatsapp_alerts">Launch WhatsApp AI booking &amp; arrival alerts</option>
                      <option value="multi_step_flow">Orchestrate multi-stage patient / customer journeys</option>
                      <option value="digital_signage">Deploy ticket-only AI TV displays &amp; tablet kiosks</option>
                      <option value="scheduling_sync">Replace fragmented tools with 2-way Calendar sync</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      Notes or Systems to Connect
                    </label>
                    <textarea
                      rows={3}
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      placeholder="Mention existing EHR/EMR, DMS, POS, or SSO requirements..."
                      className="qa-input h-auto px-4 py-3 resize-none"
                    />
                  </div>

                  <button type="submit" disabled={loading} className="qa-btn-primary">
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Scheduling demo...
                      </>
                    ) : (
                      <>
                        Schedule Live Demo
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* What to expect */}
          <div className="lg:col-span-5 space-y-5">
            <div className="qi-card p-7 sm:p-8 space-y-5">
              <div className="flex items-center gap-2.5">
                <MonitorPlay className="w-5 h-5 text-[#9A6000]" aria-hidden />
                <h3 className="text-[17px] font-bold text-[var(--ink)]">What to expect</h3>
              </div>

              <ol className="space-y-4 text-sm text-[var(--ink-soft)]">
                {[
                  ['Industry Blueprint Walkthrough', 'Live flow tailored to your vertical — triage, consultations, bays, tables, or counters.'],
                  ['Zero-Hardware Simulation', 'See phone QR check-in, tablet kiosk, smart TV neural voice, and Service Desk + Station side by side.'],
                  ['Integrations & Architecture', 'How Qmova connects with Google Calendar, Stripe/Paystack, WhatsApp, API keys, and SSO.'],
                  ['Transparent Local Pricing', 'Tailored quote in ZAR, INR, USD, or EUR based on branches and daily visits.'],
                ].map(([t, b], idx) => (
                  <li key={t} className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FFF8E8] border border-[#F5A623]/40 text-[#9A6000] flex items-center justify-center shrink-0 mt-0.5 font-bold text-xs">
                      {idx + 1}
                    </span>
                    <div>
                      <strong className="text-[var(--ink)] block font-semibold">{t}</strong>
                      {b}
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="qi-card p-6 space-y-3">
              <div className="flex items-center gap-2 text-[var(--ink)] font-semibold text-sm">
                <Shield className="w-4 h-4 text-emerald-700" aria-hidden />
                Enterprise-ready security
              </div>
              <div className="flex flex-wrap gap-2 text-[11.5px] font-medium text-[var(--ink-soft)]">
                <span className="px-2.5 py-1 rounded-full bg-[var(--moon-50)] border border-[var(--moon-200)]">AES-256-GCM Encryption</span>
                <span className="px-2.5 py-1 rounded-full bg-[var(--moon-50)] border border-[var(--moon-200)]">POPIA &amp; GDPR</span>
                <span className="px-2.5 py-1 rounded-full bg-[var(--moon-50)] border border-[var(--moon-200)]">SAML / OIDC SSO</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
