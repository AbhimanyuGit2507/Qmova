import { GetStaticProps, GetStaticPaths } from 'next';
import MarketingLayout from '@/components/MarketingLayout';
import Link from 'next/link';
import { CheckCircle2, Clock, Zap, DollarSign, ArrowRight, Sparkles } from 'lucide-react';
import { QMOVALANDING_INDUSTRY_ASSETS } from '@/config/qmova-landing-assets';

interface VerticalData {
  id: string;
  name: string;
  title: string;
  description: string;
  keywords: string[];
  features: string[];
  benefits: string[];
}

const verticals: Record<string, VerticalData> = {
  clinics: {
    id: 'clinics',
    name: 'Clinics & Healthcare',
    title: 'Patient Queue Management & Virtual Waiting Rooms for Clinics',
    description: 'Eliminate crowded waiting rooms, safeguard patient privacy, and streamline check-ins with WhatsApp queue tickets and zero hardware kiosks. Set up in 3 minutes.',
    keywords: [
      'patient queue management system',
      'clinic waiting room software',
      'hospital outpatient queue',
      'contactless patient check in',
      'whatsapp patient queue',
      'affordable clinic queue software',
      'zero hardware medical queue'
    ],
    features: [
      'Real-time WhatsApp ticket updates for patients',
      'Contactless QR code patient check-in',
      'Automated appointment reminders & ETA updates',
      'Doctor & specialty-specific multi-counter queues',
      'Smart TV lobby display with AI voice announcements'
    ],
    benefits: [
      'Reduce patient walk-outs and no-shows by 40%',
      'Eliminate physical waiting room congestion completely',
      'Free up front-desk nurses and receptionists from phone inquiries',
      'Save $3,000+ per location compared to legacy touchscreen kiosks'
    ],
  },
  salons: {
    id: 'salons',
    name: 'Salons & Barbershops',
    title: 'Smart Walk-In Queue & Appointment Booking for Salons & Barbershops',
    description: 'Keep styling chairs full and clients relaxed. Customers wait at nearby cafes with WhatsApp wait time tracking. Launch in 3 minutes on any tablet or phone.',
    keywords: [
      'salon queue management software',
      'barbershop waitlist app',
      'salon walk in queue system',
      'whatsapp salon booking',
      'virtual waiting room for barbershops',
      'affordable salon software'
    ],
    features: [
      'Live WhatsApp wait time estimates & position tracking',
      'Unified walk-ins and scheduled online appointments',
      'Stylist and chair workload balancing',
      'Automated 5-minute return reminders',
      'One-tap Google Review booster for 5-star ratings'
    ],
    benefits: [
      'Increase chair utilization and daily client turnover',
      'Delight clients by letting them wait anywhere instead of a crowded foyer',
      'Eliminate chaotic paper clipboards and manual sign-in sheets',
      'Zero expensive kiosk hardware needed—runs on your phone or iPad'
    ],
  },
  banks: {
    id: 'banks',
    name: 'Banks & Financial Branches',
    title: 'Enterprise Queue Management & Teller Routing for Banks & Financial Branches',
    description: 'High-security, multi-counter branch routing with zero hardware kiosks. Prioritize VIP clients, reduce lobby congestion, and get real-time branch analytics.',
    keywords: [
      'bank queue management system',
      'financial branch customer flow',
      'teller queue routing software',
      'branch lobby waiting system',
      'multi-teller queue system',
      'virtual banking queue'
    ],
    features: [
      'Multi-teller skill-based service desk routing',
      'VIP customer prioritization and tier SLA rules',
      'Real-time branch wait time analytics and executive reporting',
      'Turn standard smart TVs into branded lobby queue boards',
      'Enterprise role-based access control and security compliance'
    ],
    benefits: [
      'Optimize teller service times and reduce peak-hour lobby bottlenecks',
      'Deliver a modern, premium VIP visitor experience',
      'Eliminate bulky ticket printer dispensers and technician callouts',
      'Cut branch queue infrastructure costs by up to 80%'
    ],
  },
  education: {
    id: 'education',
    name: 'Schools & Universities',
    title: 'Student Queues & Advisor Appointments for Schools and Universities',
    description: 'Run registration days, admissions offices and advisor hours without lines in the corridor. Students join from a QR code, get WhatsApp updates and walk in when it is their turn.',
    keywords: [
      'student queue management',
      'university registration queue',
      'admissions office appointment booking',
      'student advisor scheduling',
      'campus virtual queue'
    ],
    features: [
      'QR code queue for registration, finance and admissions desks',
      'Bookable advisor and counsellor office hours',
      'WhatsApp and email updates when a student is up next',
      'Separate queues per office, each with its own counter',
      'Lobby TV screen that calls ticket numbers, not names'
    ],
    benefits: [
      'Students wait in class or the library, not in a corridor',
      'Registration-week peaks are spread across the day',
      'Staff see who is next and why they came before calling them',
      'Works on the laptops and screens the campus already has'
    ]
  },
  restaurants: {
    id: 'restaurants',
    name: 'Restaurants & Cafes',
    title: 'Restaurant Waitlist, Table Booking and Order-Ready Alerts',
    description: 'Replace the paper waitlist and buzzers. Guests join from a QR code at the door, get a WhatsApp message when their table or order is ready, and can browse the menu while they wait.',
    keywords: [
      'restaurant waitlist app',
      'digital restaurant waitlist',
      'table booking software',
      'order ready notification',
      'cafe queue system'
    ],
    features: [
      'Walk-in waitlist with party size and live wait estimate',
      'Online table booking with deposits for busy nights',
      'WhatsApp "table ready" and "order ready" messages',
      'Menu and add-ons on the booking page',
      'Kitchen and pickup stages in one visit flow'
    ],
    benefits: [
      'No buzzers to buy, charge or lose',
      'Guests can wander nearby instead of crowding the door',
      'Hosts quote waits from real data, not guesses',
      'Deposits cut no-shows on your busiest nights'
    ]
  },
  retail: {
    id: 'retail',
    name: 'Retail & Service Counters',
    title: 'Queue Management for Retail Stores, Phone Shops and Service Counters',
    description: 'Give customers a place in line for repairs, collections and service counters. They browse the store while they wait and get a WhatsApp message when a counter is free.',
    keywords: [
      'retail queue management',
      'store service counter queue',
      'click and collect queue',
      'phone repair shop queue',
      'customer service desk ticketing'
    ],
    features: [
      'QR code check-in at the door or service desk',
      'Separate queues for collections, repairs and sales',
      'Bookable appointments for consultations and fittings',
      'WhatsApp "your turn" alerts while customers shop',
      'Payments at the counter or online before arrival'
    ],
    benefits: [
      'Customers keep browsing instead of standing in line',
      'Fewer walk-outs at peak times',
      'Each counter sees the next customer and their reason for visiting',
      'Runs on any tablet; no ticket printer needed'
    ]
  },
  'repair-shops': {
    id: 'repair-shops',
    name: 'Auto & Repair Centers',
    title: 'Customer Queue & Job Status Tracking for Auto Centers & Repair Shops',
    description: 'Automate customer notifications when vehicles or devices are ready for pickup. Eliminate "is it ready yet?" phone calls with live WhatsApp status tracking.',
    keywords: [
      'repair shop queue software',
      'auto repair customer flow',
      'vehicle pickup tracking software',
      'whatsapp job status updates',
      'service bay queue management',
      'mechanic shop waiting system'
    ],
    features: [
      'Status-based WhatsApp alerts (In Progress, Ready for Pickup)',
      'Separate drop-off, diagnostic, and pick-up queues',
      'Technician service bay management and notes',
      'Contactless QR code drop-off check-in',
      'Automated customer reviews upon ticket completion'
    ],
    benefits: [
      'Eliminate constant "is my car ready?" phone interruptions',
      'Accelerate vehicle turnaround times and front-desk handovers',
      'Build customer trust with crystal-clear progress updates',
      'Full cloud setup with zero hardware purchase needed'
    ],
  }
};

export default function VerticalPage({ data }: { data: VerticalData }) {
  if (!data) return null;

  return (
    <MarketingLayout
      title={`${data.title} | Qmova`}
      description={data.description}
      keywords={data.keywords}
      breadcrumbs={[
        { name: 'Home', url: '/' },
        { name: 'Industries', url: '/#industries' },
        { name: data.name, url: `/for/${data.id}` }
      ]}
    >
      <div className="bg-[#F4F7FC] text-[#0B1221]">
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-16 pb-24 px-6 md:px-12 border-b border-slate-200">
          <div aria-hidden className="absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-blue-200/30 blur-[110px] pointer-events-none" />
          
          <div className="relative z-10 max-w-5xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                <Clock className="w-3.5 h-3.5" /> 3-Minute Cloud Setup
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Zap className="w-3.5 h-3.5" /> Zero Hardware Required
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                <DollarSign className="w-3.5 h-3.5" /> 80% Lower Cost vs Kiosks
              </span>
            </div>

            <p className="qm-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1D4ED8]">Qmova for {data.name}</p>
            <h1
              className="text-3xl sm:text-5xl md:text-[56px] font-extrabold tracking-[-0.035em] leading-[1.05] text-[#0B1221] max-w-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {data.title}
            </h1>
            
            <p className="text-lg md:text-xl text-[#334155] max-w-3xl leading-relaxed">
              {data.description}
            </p>

            <div className="flex flex-col sm:flex-row gap-4 pt-4">
              <Link 
                href="/register" 
                className="qm-btn qm-btn-primary"
              >
                Start 14-day free trial <ArrowRight className="w-4 h-4" />
              </Link>
              <Link 
                href="/book-demo" 
                className="qm-btn qm-btn-glass"
              >
                Book a demo
              </Link>
            </div>
          </div>
        </section>

        {/* Features & Benefits */}
        <section className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid md:grid-cols-2 gap-12 lg:gap-16">
            <div className="space-y-6">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-700">Business Benefits</span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1221]">
                Why {data.name.toLowerCase()} choose Qmova
              </h2>
              <div className="space-y-4 pt-2">
                {data.benefits.map((benefit, i) => (
                  <div key={i} className="flex items-start gap-3.5 p-4 rounded-2xl bg-white border border-slate-200">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <p className="text-[#334155] text-sm sm:text-base leading-relaxed">{benefit}</p>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="bg-white p-7 sm:p-8 rounded-3xl border border-slate-200 shadow-[0_24px_48px_-28px_rgba(15,23,42,0.25)] space-y-6">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-purple-700">Core Capabilities</span>
                <h3 className="text-xl sm:text-2xl font-bold text-[#0B1221]">Turnkey Features Included</h3>
              </div>
              <ul className="space-y-3.5">
                {data.features.map((feature, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm text-[#334155]">
                    <span className="w-2 h-2 rounded-full bg-[#1E40AF] shrink-0 mt-2"></span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-4 border-t border-slate-200">
                <Link
                  href="/register"
                  className="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B1221] font-semibold transition-colors flex items-center justify-center gap-2 text-sm"
                >
                  <Sparkles className="w-4 h-4 text-sky-700" /> Test In Your Venue Free
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Other industries */}
        <nav aria-label="Other industries" className="max-w-6xl mx-auto px-6 pb-16">
          <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-3">Other industries</p>
          <div className="flex flex-wrap gap-2">
            {QMOVALANDING_INDUSTRY_ASSETS.filter((ind) => ind.href !== `/for/${data.id}`).map((ind) => (
              <Link
                key={ind.id}
                href={ind.href}
                className="inline-flex items-center min-h-10 px-4 rounded-full bg-white border border-slate-200 text-[13.5px] font-semibold text-[#334155] hover:border-blue-300 hover:text-[#1D4ED8] transition-colors"
              >
                {ind.title}
              </Link>
            ))}
          </div>
        </nav>

        {/* Bottom CTA */}
        <section className="py-20 px-6 border-t border-slate-200 bg-gradient-to-b from-transparent to-[#EEF3FA] text-center">
          <div className="max-w-3xl mx-auto space-y-6">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1221]">
              Launch in under 3 minutes
            </h2>
            <p className="text-[#475569] text-base max-w-xl mx-auto">
              No hardware to order. No technicians to wait for. Start your 14-day free trial right now.
            </p>
            <div className="flex justify-center">
              <Link
                href="/register"
                className="qm-btn qm-btn-primary"
              >
                Get Started Free <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </MarketingLayout>
  );
}

export const getStaticPaths: GetStaticPaths = async () => {
  const paths = Object.keys(verticals).map((vertical) => ({
    params: { vertical },
  }));

  return { paths, fallback: false };
};

export const getStaticProps: GetStaticProps = async ({ params }) => {
  const vertical = params?.vertical as string;
  const data = verticals[vertical];

  if (!data) {
    return { notFound: true };
  }

  return {
    props: { data },
  };
};