import React, { useState } from 'react';
import Link from 'next/link';
import SiteShell from '@/components/landing/SiteShell';
import { Sparkles, Calendar, Check, GitCommit, ArrowUpRight } from 'lucide-react';

interface ReleaseNote {
  version: string;
  title: string;
  date: string;
  category: 'Major' | 'Feature' | 'Improvement';
  summary: string;
  highlights: string[];
  tags: string[];
}

const releases: ReleaseNote[] = [
  {
    version: 'v2.4.0',
    title: 'Station (My Desk) Workspace & Real-time KDS Queue Display',
    date: 'October 2026',
    category: 'Major',
    summary:
      'Introducing a high-productivity staff workspace ("Station") with modular widgets, live Kitchen Display System (KDS) bump bar, patient clinical notes, and instant customer visit history.',
    highlights: [
      'Modular Staff Desk: dynamic widget grid with Current Task counter, Customer History timeline, Today Schedule view, and KDS queue.',
      'Kitchen Display & Counter KDS: color-coded wait times with one-click "Bump" completion and auto-refresh telemetry.',
      'Instant Patient & Customer Lookup: drill down into past visit history, customer notes, VIP flags, and satisfaction ratings.',
      'One-click Call & Announce: direct audio-visual counter announcement triggering customer notifications.',
    ],
    tags: ['Staff Desk', 'KDS', 'Queue Engine', 'UI'],
  },
  {
    version: 'v2.3.0',
    title: 'WhatsApp on your own number',
    date: 'September 2026',
    category: 'Feature',
    summary:
      'Send arrival confirmations, turn alerts and wait times on WhatsApp from your own business number.',
    highlights: [
      'Connect your business number by scanning a code.',
      'Send arrival notices, live ticket links and feedback requests on WhatsApp.',
      'Appointment reminders 24 hours and 1 hour before.',
    ],
    tags: ['WhatsApp', 'Notifications', 'Automations'],
  },
  {
    version: 'v2.2.0',
    title: 'Visual Journey Stage Builder & In-Queue Payments',
    date: 'August 2026',
    category: 'Feature',
    summary:
      'Design multi-step customer journeys with conditional branch routing and collect booking deposits or in-queue service payments.',
    highlights: [
      'Drag-and-Drop Flow Canvas: sequence triage, consultation, diagnostics, lab procedures, and checkout steps.',
      'Integrated Online Checkout: collect booking and in-queue service payments via Stripe, Paystack, Razorpay, or Ozow.',
      'Role-based Step Permissions: route visitors between specialized staff members as they complete each stage.',
      'Dynamic Form Questions: collect medical questionnaires or intake answers directly during queue check-in.',
    ],
    tags: ['Workflows', 'Payments', 'Forms', 'Billing'],
  },
  {
    version: 'v2.1.0',
    title: 'Two-Way Google Calendar Synchronization & Resource Booking',
    date: 'July 2026',
    category: 'Improvement',
    summary:
      'Keep practitioner calendars and specialized clinic equipment perfectly synchronized without manual double-entry.',
    highlights: [
      'Two-Way Calendar Sync: appointments booked in Qmova instantly appear in Google Calendar and external blocks update Qmova availability.',
      'Equipment & Room Allocations: assign examination rooms, ultrasound machines, or stylist chairs alongside staff members.',
      'Smart Buffer Times: automatically inject preparation and sanitization intervals between consecutive bookings.',
      'Client Self-Reschedule: secure one-click link for visitors to reschedule within authorized policy limits.',
    ],
    tags: ['Google Calendar', 'Scheduling', 'Resources'],
  },
  {
    version: 'v2.0.0',
    title: 'Enterprise Multi-Location Isolation & Custom Subdomains',
    date: 'June 2026',
    category: 'Major',
    summary:
      'Complete multi-tenant platform architecture supporting global hospital chains, retail networks, and franchise operations.',
    highlights: [
      'Strict Tenant Data Isolation: enterprise database partitioning with dedicated audit logging and compliance boundaries.',
      'Custom Subdomains & Custom SSL: launch company.qmova.app with your organization branding and localized color palette.',
      'Kiosk & Mobile QR Station: touch-screen self-checkin interface with branded ticket printing and QR digital passes.',
      'Global Location Analytics: cross-branch executive dashboards comparing wait times, throughput, and staff utilization.',
    ],
    tags: ['Enterprise', 'Multi-tenant', 'Analytics', 'Kiosk'],
  },
];

export default function ChangelogPage() {
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const allTags = ['All', 'Staff Desk', 'Queue Engine', 'WhatsApp', 'Workflows', 'Payments', 'Google Calendar', 'Enterprise'];

  const filteredReleases =
    selectedTag === 'All' ? releases : releases.filter((r) => r.tags.includes(selectedTag));

  return (
    <SiteShell
      title="Changelog & Product Updates | Qmova"
      description="Stay up to date with new features, enterprise enhancements, and improvements to the Qmova customer flow management platform."
      clearNav
    >
      {/* Night Hero */}
      <section className="qi-ground-night qi-grain relative pt-36 pb-16 px-6 border-b border-white/10">
        <div className="qm-container max-w-5xl relative z-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold uppercase tracking-[0.12em] bg-[var(--marigold-500)]/15 text-[var(--marigold-400)] border border-[var(--marigold-400)]/30 mb-5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden />
            Continuous Delivery
          </span>
          <h1
            className="text-5xl sm:text-6xl leading-[1.05] tracking-[-0.02em] text-white"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            Product <span className="italic text-[var(--marigold-400)]">changelog.</span>
          </h1>
          <p className="mt-5 text-[16.5px] text-white/75 max-w-2xl leading-[1.65]">
            We ship weekly updates across queues, Station, WhatsApp AI, customer journeys, and billing.
          </p>

          {/* Filter Pills */}
          <div className="mt-10 flex flex-wrap gap-2">
            {allTags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(tag)}
                  className={`px-4 py-1.5 rounded-full text-[12.5px] font-semibold transition-all cursor-pointer border ${
                    active
                      ? 'bg-[var(--marigold-500)] text-[var(--night-950)] border-[var(--marigold-500)]'
                      : 'bg-white/5 text-white/75 border-white/15 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="qi-ground-moon py-16 sm:py-20 px-4 sm:px-6 flex-1">
        <div className="qm-container max-w-5xl">
          <div className="space-y-8 relative before:absolute before:inset-0 before:left-3.5 before:w-px before:bg-[var(--moon-200)]">
            {filteredReleases.map((release) => (
              <article key={release.version} className="relative pl-11 group">
                <div className="absolute left-0 top-1.5 w-7 h-7 rounded-full bg-white border-2 border-[var(--marigold-500)] flex items-center justify-center text-[#9A6000] shadow-xs">
                  <GitCommit className="w-3.5 h-3.5" aria-hidden />
                </div>

                <div className="qi-card p-7 sm:p-8 transition-all hover:border-[var(--marigold-500)]/45">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[12px] font-bold px-2.5 py-1 rounded-full bg-[#FFF8E8] text-[#9A6000] border border-[#F5A623]/35">
                        {release.version}
                      </span>
                      <span className="text-[13px] text-[var(--ink-mute)] flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" aria-hidden />
                        {release.date}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {release.tags.map((t) => (
                        <span
                          key={t}
                          className="px-2.5 py-0.5 rounded-full text-[11.5px] font-medium bg-[var(--moon-50)] border border-[var(--moon-200)] text-[var(--ink-soft)]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>

                  <h2
                    className="text-2xl sm:text-[28px] leading-[1.2] text-[var(--ink)] mb-2"
                    style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
                  >
                    {release.title}
                  </h2>
                  <p className="text-[15px] text-[var(--ink-soft)] leading-[1.65] mb-6">{release.summary}</p>

                  <div className="space-y-2.5 pt-5 border-t border-[var(--moon-200)]">
                    <h3 className="text-[11.5px] uppercase tracking-[0.12em] font-semibold text-[var(--ink-mute)]">
                      Key Highlights
                    </h3>
                    <ul className="space-y-2 text-[14px] text-[var(--ink-soft)]">
                      {release.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[var(--marigold-600)] shrink-0 mt-1" aria-hidden />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Bottom CTA */}
          <div className="mt-16 p-8 sm:p-10 rounded-3xl qi-ground-night qi-grain border border-white/10 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
            <div className="relative z-10">
              <h2
                className="text-2xl sm:text-3xl text-white mb-1"
                style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
              >
                Need a custom integration or workflow?
              </h2>
              <p className="text-[14.5px] text-white/70">
                Our engineering roadmap is shaped by frontline operational teams.
              </p>
            </div>
            <Link
              href="/contact"
              className="qm-btn qm-btn-primary relative z-10 px-6 py-3 text-[14px] shrink-0 inline-flex items-center gap-2"
            >
              Contact Engineering
              <ArrowUpRight className="w-4 h-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
