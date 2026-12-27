import React, { useState } from 'react';
import Link from 'next/link';
import SiteShell from '@/components/landing/SiteShell';
import { Calendar, Check, GitCommit, ArrowUpRight } from 'lucide-react';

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
    version: 'v2.5.0',
    title: 'Easier to set up, safer to run',
    date: 'December 2026',
    category: 'Major',
    summary:
      'A guide for every feature, bookings by asking the assistant, and a front desk that keeps working when the internet drops.',
    highlights: [
      'A setup guide shows what is ready, what is not, and how to test it. The same guides are in the help centre.',
      'Customers who paid can cancel by themselves. The team decides whether the money goes back.',
      'A waitlist offers a cancelled time to the next person who fits. Walk-ins stop when the wait runs past closing.',
      'Ask Copilot to book, move or cancel. It shows the change first and waits for your yes.',
      'Your own web address and email domain are checked for you, with the steps for each domain seller.',
      'Staff screens keep the last list when the connection drops, and send what you pressed when it is back.',
      'Block time that repeats, such as a weekly team meeting.',
      'Download your customer list as a spreadsheet.',
      'Ready-made setups for device repair, optometrists, vets, food trucks and more.',
    ],
    tags: ['Setup', 'Bookings', 'Payments', 'Copilot', 'Staff Desk'],
  },
  {
    version: 'v2.4.0',
    title: 'My Desk and the kitchen display',
    date: 'October 2026',
    category: 'Major',
    summary:
      'A desk screen for each staff member, with the people waiting for them, a kitchen and counter display, clinical notes and visit history.',
    highlights: [
      'A desk screen you can arrange: current visit, customer history, today’s schedule and the queue.',
      'A kitchen and counter display that colours orders by how long they have waited and clears them with one tap.',
      'Look up a customer’s past visits, notes and ratings.',
      'Call the next person with one tap: the screen shows it and their phone is told.',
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
      'Appointment reminders 24 hours and 2 hours before.',
    ],
    tags: ['WhatsApp', 'Notifications', 'Automations'],
  },
  {
    version: 'v2.2.0',
    title: 'Journey builder and payments in the queue',
    date: 'August 2026',
    category: 'Feature',
    summary:
      'Draw visits with several steps, send people down different routes, and take deposits or payments along the way.',
    highlights: [
      'Drag steps into order: triage, consultation, tests and checkout.',
      'Take booking and in-queue payments online through your own payment account.',
      'Choose which staff can handle each step.',
      'Ask intake questions when someone checks in.',
    ],
    tags: ['Workflows', 'Payments', 'Forms', 'Billing'],
  },
  {
    version: 'v2.1.0',
    title: 'Google Calendar sync and room booking',
    date: 'July 2026',
    category: 'Improvement',
    summary:
      'Bookings and blocked time stay in step with your team’s calendars.',
    highlights: [
      'Appointments booked in Qmova appear in Google Calendar, and busy time in Google Calendar blocks the slot in Qmova.',
      'Assign rooms, equipment or chairs alongside staff.',
      'Add preparation time between bookings.',
      'Customers reschedule from their own link, within the limits you set.',
    ],
    tags: ['Google Calendar', 'Scheduling', 'Resources'],
  },
  {
    version: 'v2.0.0',
    title: 'Several branches and your own booking address',
    date: 'June 2026',
    category: 'Major',
    summary:
      'Run more than one branch from one workspace, each with its own staff, hours and queues.',
    highlights: [
      'Each organisation’s data is kept apart in the database, with an audit log.',
      'Every workspace gets its own booking address. Your logo and colours come with the Growth plan.',
      'Kiosk mode for self check-in on any tablet, and QR passes on the phone.',
      'Compare wait times and visits across branches.',
    ],
    tags: ['Enterprise', 'Multi-tenant', 'Analytics', 'Kiosk'],
  },
];

export default function ChangelogPage() {
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const allTags = ['All', 'Setup', 'Bookings', 'Staff Desk', 'Queue Engine', 'WhatsApp', 'Workflows', 'Payments', 'Google Calendar', 'Enterprise'];

  const filteredReleases =
    selectedTag === 'All' ? releases : releases.filter((r) => r.tags.includes(selectedTag));

  return (
    <SiteShell
      title="What’s new in Qmova: features and improvements"
      description="What changed in Qmova, month by month: setup guide, bookings by assistant, waitlist, WhatsApp on your own number, payments, branches and more."
      clearNav
    >
      {/* Night Hero */}
      <section className="qi-ground-night qi-grain relative pt-36 pb-16 px-6 border-b border-white/10">
        <div className="qm-container max-w-5xl relative z-10">
          <h1
            className="title-face text-[38px] sm:text-5xl leading-[1.12] text-white"
          >
            What’s new
          </h1>
          <p className="mt-5 text-[16.5px] text-white/75 max-w-2xl leading-[1.65]">
            New features and improvements, newest first.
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
                  className={`min-h-11 px-4 rounded-full text-[13.5px] font-semibold transition-all cursor-pointer border ${
                    active
                      ? 'bg-[var(--signal-500)] text-[var(--night-950)] border-[var(--signal-500)]'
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
                <div className="absolute left-0 top-1.5 w-7 h-7 rounded-full bg-white border-2 border-[var(--signal-500)] flex items-center justify-center text-[#14245C] shadow-xs">
                  <GitCommit className="w-3.5 h-3.5" aria-hidden />
                </div>

                <div className="qi-card p-7 sm:p-8 transition-all hover:border-[var(--signal-500)]/45">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[12px] font-bold px-2.5 py-1 rounded-full bg-[#FFF8DC] text-[#14245C] border border-[#FFC629]/35">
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
                    className="title-face text-xl sm:text-[22px] leading-[1.2] text-[var(--ink)] mb-2"
                  >
                    {release.title}
                  </h2>
                  <p className="text-[15px] text-[var(--ink-soft)] leading-[1.65] mb-6">{release.summary}</p>

                  <div className="space-y-2.5 pt-5 border-t border-[var(--moon-200)]">
                    <ul className="space-y-2 text-[14px] text-[var(--ink-soft)]">
                      {release.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#14245C] shrink-0 mt-1" aria-hidden />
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
                className="title-face text-xl sm:text-2xl text-white mb-1"
              >
                Missing something you need?
              </h2>
              <p className="text-[14.5px] text-white/70">
                Tell us how your front desk works and what gets in the way.
              </p>
            </div>
            <Link
              href="/contact"
              className="qm-btn qm-btn-primary relative z-10 px-6 py-3 text-[14px] shrink-0 inline-flex items-center gap-2"
            >
              Tell us
              <ArrowUpRight className="w-4 h-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
